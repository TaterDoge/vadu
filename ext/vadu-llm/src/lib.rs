use futures::StreamExt;
use nsh_core::prelude::*;
use rig_core::{
    Model,
    completion::{CompletionRequest, CompletionResponse, FinishReason, OnUnsupported},
    driver::DynModel,
    error::{ErrorKind, ProviderError},
    http_client::DynHttpClient,
    operation::Completion,
    providers::{
        anthropic::{AnthropicConfig, MaxTokens},
        openai::{OpenAIConfig, wire::BodyRewrite},
    },
    streaming::{Item, StreamEvent},
};
use serde_json::{Value, json};

mod transport;

#[derive(JsObject)]
pub struct Connection {
    pub protocol: String,
    pub base_url: String,
    pub key: String,
}

impl Connection {
    fn openai(&self) -> OpenAIConfig {
        OpenAIConfig::new(self.key.clone()).with_base_url(self.base_url.trim_end_matches('/'))
    }

    fn anthropic(&self) -> AnthropicConfig {
        let mut config = AnthropicConfig::new(self.key.clone()).with_base_url(&self.base_url);
        // 网关模型 ID 可能未收录在 Rig 的模型目录中。
        config.dialect.quirks.max_tokens = MaxTokens::Fixed(8192);
        config
    }

    fn model(&self, id: &str, http: DynHttpClient) -> Result<DynModel<Completion>, JsError> {
        Ok(match self.protocol.as_str() {
            "chat-completions" => {
                let mut config = self.openai();
                // 保留旧网关的文本消息格式，兼容只用 [DONE] 结束的流。
                let quirks = &mut config.dialect.quirks;
                quirks.rewrite = BodyRewrite::Perplexity;
                quirks.stream_include_usage = false;
                quirks.done_without_finish_reason = true;
                config.connect(http).chat(id).erase()
            }
            "responses" => Model::new(
                rig_core::providers::openai::responses_api::wire::Responses::new(self.openai(), id)
                    .with_store(false),
                http,
            )
            .erase(),
            "anthropic-messages" => self.anthropic().connect(http).completion(id).erase(),
            _ => return Err(invalid_config()),
        })
    }
}

#[derive(JsObject)]
pub struct Prompt {
    pub model: String,
    pub text: String,
    pub preamble: Option<String>,
    pub temperature: Option<f64>,
    pub provider_options: String,
    pub automatic_options: String,
    pub output_schema: Option<String>,
}

impl Prompt {
    fn request(self, protocol: &str) -> Result<CompletionRequest, JsError> {
        // 原始 JSON 直接交给 serde_json，避免 JS 重新序列化时丢失整数精度。
        let mut params = serde_json::Map::new();
        for raw in [&self.automatic_options, &self.provider_options] {
            if !raw.is_empty() {
                let fields = serde_json::from_str(raw).map_err(|_| invalid_config())?;
                rig_core::json_utils::deep_merge(&mut params, fields);
            }
        }
        let options = (!params.is_empty()).then_some(Value::Object(params));
        let managed: &[&str] = match protocol {
            "responses" => &[
                "input",
                "instructions",
                "previous_response_id",
                "conversation",
            ],
            "anthropic-messages" => &["system"],
            _ => &[],
        };
        if let Some(params) = &options
            && managed.iter().any(|key| params.get(*key).is_some())
        {
            return Err(invalid_config());
        }
        if self.output_schema.is_some()
            && let Some(params) = &options
        {
            // Rig 会合并高级选项，避免自定义格式悄悄改写词典的字段约束。
            let path = match protocol {
                "responses" => "/text/format",
                "anthropic-messages" => "/output_config/format",
                _ => "/response_format",
            };
            if params.pointer(path).is_some() {
                return Err(JsError::Error(
                    "服务商高级选项已指定输出格式，请移除该选项后重新查词。".into(),
                )
                .with_code("INVALID_CONFIG"));
            }
        }
        let mut request = CompletionRequest::new(self.text)
            .temperature(self.temperature)
            .on_unsupported(OnUnsupported::Ignore)
            .additional_params(options);
        if let Some(raw) = self.output_schema {
            let schema = serde_json::from_str::<rig_core::schemars::Schema>(&raw)
                .map_err(|_| invalid_config())?;
            request = request.output_schema(schema);
        }
        if let Some(preamble) = self.preamble {
            request = request.preamble(preamble);
        }
        Ok(request)
    }
}

/// 通过 Rig 调用已配置的翻译服务商。
#[module]
pub struct Llm;

#[module]
impl Llm {
    /// 从配置的地址获取可用模型 ID。
    pub async fn list_models(
        connection: Connection,
        open: transport::Open,
        read: transport::Read,
    ) -> Result<Vec<String>, JsError> {
        transport::run(open, read, async move |http| {
            let models = match connection.protocol.as_str() {
                "chat-completions" | "responses" => {
                    connection.openai().connect(http).list_models().await
                }
                "anthropic-messages" => connection.anthropic().connect(http).list_models().await,
                _ => return Err(invalid_config()),
            }
            .map_err(provider_error)?;
            Ok(models.into_iter().map(|model| model.id).collect())
        })
        .await
    }

    /// 有增量回调时流式翻译，否则检测模型能否返回文本。
    pub async fn complete(
        connection: Connection,
        prompt: Prompt,
        open: transport::Open,
        read: transport::Read,
        on_delta: Option<Callback<String>>,
    ) -> Result<(), JsError> {
        transport::run(open, read, async move |http| {
            let model = connection.model(&prompt.model, http)?;
            let mut request = prompt.request(&connection.protocol)?;
            if on_delta.is_none() && connection.protocol == "chat-completions" {
                request = request.additional_params(json!({"stream": false}));
            }
            if let Some(on_delta) = on_delta {
                let mut stream = model.stream(request).map_err(provider_error)?;
                while let Some(item) = stream.next().await {
                    if let Item::Event(StreamEvent::Text { text, .. }) =
                        item.map_err(provider_error)?
                    {
                        // 逐段交付，取消时由 NSH fetch 结束这轮读取。
                        on_delta
                            .call_async(text)
                            .await
                            .map_err(|_| invalid_response())?;
                    }
                }
                check_reply(stream.finish().await.map_err(provider_error)?)
            } else {
                check_reply(model.call(request).await.map_err(provider_error)?)
            }
        })
        .await
    }
}

fn check_reply(reply: CompletionResponse) -> Result<(), JsError> {
    if !matches!(reply.finish_reason(), Some(FinishReason::Stop) | None) {
        return Err(
            JsError::Error("服务商未能完成译文，请检查模型限制或缩短原文。".into())
                .with_code("NETWORK"),
        );
    }
    if reply.text().trim().is_empty() {
        return Err(invalid_response());
    }
    Ok(())
}

fn invalid_config() -> JsError {
    JsError::Error("无法构建服务商请求，请检查协议和高级选项。".into()).with_code("INVALID_CONFIG")
}

fn invalid_response() -> JsError {
    JsError::Error("服务商返回的响应格式无效或不完整。".into()).with_code("NETWORK")
}

fn provider_error(error: ProviderError) -> JsError {
    // 上游错误可能带有请求参数或正文，跨语言只传固定文案。
    match error.kind() {
        ErrorKind::Request | ErrorKind::Url => invalid_config(),
        _ => invalid_response(),
    }
}

#[native_module("vadu-llm")]
fn native(registry: &mut Registry) {
    registry.module::<Llm>();
}
