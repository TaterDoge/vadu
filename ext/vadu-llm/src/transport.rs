use futures::{
    SinkExt, StreamExt, TryStreamExt,
    channel::{mpsc, oneshot},
    future::{Either, select},
};
use nsh_core::element::{CallbackRet, JsIn, JsValue, PropError, TsTypes};
use nsh_core::prelude::*;
use rig_core::http_client::{
    self, Bytes, DynHttpClient, Error, HttpClientExt, LazyBody, MultipartForm, Request, Response,
    StreamingResponse,
};
use tracing::instrument::WithSubscriber;

#[derive(JsObject)]
pub struct FetchHeader {
    pub name: String,
    pub value: String,
}

#[derive(JsObject)]
pub struct FetchRequest {
    pub url: String,
    pub method: String,
    pub headers: Vec<FetchHeader>,
    pub body: Option<String>,
}

#[derive(JsObject)]
pub struct FetchHead {
    pub status: u16,
    pub content_type: Option<String>,
}

// NSH 的 call_async 会等待回调返回的 Promise，声明也使用相同的契约。
pub struct Promise<T>(T);

impl<T: JsValue> CallbackRet for Promise<T> {
    fn ts_type(types: &mut TsTypes) -> String {
        format!("Promise<{}>", T::ts_type(types))
    }

    fn from_js(value: JsIn<'_>) -> Result<Self, PropError> {
        T::from_js(value).map(Self)
    }
}

pub type Open = Callback<FetchRequest, Promise<FetchHead>>;
pub type Read = Callback<(), Promise<Option<Vec<u8>>>>;

type Reply = oneshot::Sender<StreamingResponse>;
struct FetchClient(mpsc::Sender<(FetchRequest, Reply)>);

fn transport_error() -> Error {
    Error::permanent("NSH fetch failed")
}

impl FetchClient {
    async fn open(
        mut sender: mpsc::Sender<(FetchRequest, Reply)>,
        req: Request<Bytes>,
    ) -> http_client::Result<StreamingResponse> {
        let (parts, body) = req.into_parts();
        let headers = parts
            .headers
            .iter()
            .map(|(name, value)| {
                Ok(FetchHeader {
                    name: name.to_string(),
                    value: value.to_str().map_err(|_| transport_error())?.to_owned(),
                })
            })
            .collect::<http_client::Result<_>>()?;
        let request = FetchRequest {
            url: parts.uri.to_string(),
            method: parts.method.to_string(),
            headers,
            body: if body.is_empty() {
                None
            } else {
                Some(String::from_utf8(body.to_vec()).map_err(|_| transport_error())?)
            },
        };
        let (reply, response) = oneshot::channel();
        sender
            .send((request, reply))
            .await
            .map_err(|_| transport_error())?;
        response.await.map_err(|_| transport_error())
    }
}

impl HttpClientExt for FetchClient {
    fn send(
        &self,
        req: Request<Bytes>,
    ) -> impl Future<Output = http_client::Result<Response<LazyBody>>> + Send + 'static {
        let sender = self.0.clone();
        async move {
            let response = Self::open(sender, req).await?;
            Ok(response.map(|chunks| {
                Box::pin(async move {
                    let bytes = chunks
                        .try_fold(Vec::new(), |mut bytes, chunk| async move {
                            bytes.extend_from_slice(&chunk);
                            Ok(bytes)
                        })
                        .await?;
                    Ok(Bytes::from(bytes))
                }) as LazyBody
            }))
        }
    }

    fn send_multipart(
        &self,
        _: Request<MultipartForm>,
    ) -> impl Future<Output = http_client::Result<Response<LazyBody>>> + Send + 'static {
        std::future::ready(Err(Error::permanent("Only JSON requests are supported")))
    }

    async fn send_streaming(&self, req: Request<Bytes>) -> http_client::Result<StreamingResponse> {
        Self::open(self.0.clone(), req).await
    }
}

pub async fn run<T>(
    open: Open,
    read: Read,
    operation: impl AsyncFnOnce(DynHttpClient) -> Result<T, JsError>,
) -> Result<T, JsError> {
    // Rig 的 HTTP 接口要求 Send，NSH 回调只能在引擎线程执行。队列只传请求和字节。
    let (sender, mut requests) = mpsc::channel::<(FetchRequest, Reply)>(0);
    let forward = async move {
        while let Some((request, reply)) = requests.next().await {
            let Promise(head) = open.call_async(request).await.map_err(|_| failed())?;
            let (mut body, chunks) = mpsc::channel(0);
            let mut response = Response::builder().status(head.status);
            if let Some(content_type) = head.content_type {
                response = response.header("content-type", content_type);
            }
            let chunks: http_client::BoxedStream = Box::pin(chunks);
            let response = response.body(chunks).map_err(|_| failed())?;
            if reply.send(response).is_err() {
                break;
            }
            while let Promise(Some(chunk)) = read.call_async(()).await.map_err(|_| failed())? {
                if body.send(Ok(Bytes::from(chunk))).await.is_err() {
                    break;
                }
            }
        }
        Err(failed())
    };
    // Rig 可记录上游的未知事件与错误正文，翻译请求禁止这些追踪。
    let operation = operation(DynHttpClient::new(FetchClient(sender)))
        .with_subscriber(tracing::subscriber::NoSubscriber::default());
    match select(Box::pin(operation), Box::pin(forward)).await {
        Either::Left((result, _)) | Either::Right((result, _)) => result,
    }
}

fn failed() -> JsError {
    JsError::Error("无法完成服务商请求，请检查地址和网络。".into()).with_code("NETWORK")
}
