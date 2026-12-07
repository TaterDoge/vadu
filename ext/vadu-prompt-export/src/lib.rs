use std::{
    fs,
    io::{self, Write},
    path::Path,
};

use nsh_core::prelude::*;
use tempfile::NamedTempFile;

fn write_prompts(dir: &Path, json: &str) -> io::Result<String> {
    fs::create_dir_all(dir)?;
    // 先写完临时文件，再发布到目标路径，避免留下只写了一部分的 JSON。
    let mut file = NamedTempFile::new_in(dir)?;
    file.write_all(json.as_bytes())?;
    let mut index = 1;
    loop {
        let name = if index == 1 {
            "vadu-prompts.json".to_owned()
        } else {
            format!("vadu-prompts-{index}.json")
        };
        match file.persist_noclobber(dir.join(&name)) {
            Ok(_) => return Ok(name),
            Err(error) if error.error.kind() == io::ErrorKind::AlreadyExists => {
                file = error.file;
                index += 1;
            }
            Err(error) => return Err(error.error),
        }
    }
}

/// 将提示词 JSON 写到操作系统的下载目录。
#[module]
pub struct PromptExport;

#[module]
impl PromptExport {
    /// 创建新文件，返回文件名。调用方不能指定路径。
    pub async fn write(json: String) -> Result<String, JsError> {
        let saved = blocking(move || {
            let dir = dirs::download_dir()?;
            write_prompts(&dir, &json).ok()
        })
        .await;
        match saved {
            Ok(Some(name)) => Ok(name),
            _ => Err(JsError::Error("无法保存提示词 JSON".to_owned())),
        }
    }
}

#[native_module("vadu-prompt-export")]
fn native(registry: &mut Registry) {
    registry.module::<PromptExport>();
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn writes_new_json_files_without_replacing_existing_exports() -> io::Result<()> {
        let root = tempfile::tempdir()?;
        let downloads = root.path().join("自定义下载目录");
        let first = write_prompts(&downloads, r#"["提示词"]"#)?;
        let second = write_prompts(&downloads, "[]")?;
        assert_eq!(first, "vadu-prompts.json");
        assert_eq!(second, "vadu-prompts-2.json");
        assert_eq!(fs::read_to_string(downloads.join(first))?, r#"["提示词"]"#);
        assert_eq!(fs::read_to_string(downloads.join(second))?, "[]");
        Ok(())
    }
}
