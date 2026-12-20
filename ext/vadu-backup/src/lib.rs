use std::{
    io::{self, Write},
    path::Path,
};

use nsh_core::{
    file_dialog::{FileFilter, SaveDialog},
    prelude::*,
};
use tempfile::NamedTempFile;

fn save_dialog() -> SaveDialog {
    let dialog = SaveDialog::new()
        .title("导出备份")
        .file_name("vadu-backup.json")
        .filter(FileFilter::new("JSON", ["json"]));
    match dirs::document_dir().filter(|dir| dir.is_dir()) {
        Some(dir) => dialog.directory(dir),
        None => dialog,
    }
}

fn write_backup(path: &Path, json: &str) -> io::Result<String> {
    if !path.is_absolute()
        || !path
            .extension()
            .is_some_and(|ext| ext.eq_ignore_ascii_case("json"))
    {
        return Err(io::ErrorKind::InvalidInput.into());
    }
    let dir = path.parent().ok_or(io::ErrorKind::InvalidInput)?;
    let mut file = NamedTempFile::new_in(dir)?;
    file.write_all(json.as_bytes())?;
    file.as_file().sync_all()?;
    file.persist(path)?;
    Ok(path.display().to_string())
}

/// JS 的 pickSavePath 不授予写权限。让 NSH 在这里选择路径，避免向 JS 开放任意路径写入。
#[module]
pub struct BackupFile;

#[module]
impl BackupFile {
    /// 仅向用户在系统对话框确认的 JSON 文件写入备份。取消时返回空值。
    pub async fn save(json: String) -> Result<Option<String>, JsError> {
        let failed = || JsError::Error("无法保存备份".to_owned());
        let Some(path) = pick_save_path(save_dialog()).await.map_err(|_| failed())? else {
            return Ok(None);
        };
        blocking(move || write_backup(&path, &json))
            .await
            .map_err(|_| failed())?
            .map(Some)
            .map_err(|_| failed())
    }
}

#[native_module("vadu-backup")]
fn native(registry: &mut Registry) {
    registry.module::<BackupFile>();
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::fs;

    #[test]
    fn writes_only_to_the_selected_json_path() -> io::Result<()> {
        let root = tempfile::tempdir()?;
        let path = root.path().join("我的备份.JSON");
        fs::write(&path, "old")?;
        write_backup(&path, "{}")?;
        assert_eq!(fs::read_to_string(&path)?, "{}");
        assert!(write_backup(&root.path().join("other.txt"), "{}").is_err());
        assert_eq!(fs::read_dir(root.path())?.count(), 1);
        Ok(())
    }
}
