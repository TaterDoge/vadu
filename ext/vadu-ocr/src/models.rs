use rusto_core::models::resolve_hf_asset_path;
use sha2::{Digest, Sha256};
use std::{
    fs::{self, File},
    io::{self, Read, Write},
    path::Path,
    time::Duration,
};
use tempfile::NamedTempFile;

// 与 RustO 0.4.1 的文件名和缓存布局一致。固定上游版本，避免远端更新改变模型内容。
const SOURCE: &str =
    "https://huggingface.co/byrizki/rusto-models/resolve/7cde0edc638527d8c1b716ed5bfea73c7233830b";
type Asset = (&'static str, u64, &'static str);
const BASE: &[Asset] = &[
    (
        "ppocrv6_tiny_det.rten",
        1874240,
        "ca1f0196d2a2da2b485e2cda6aaf5ba02258ac71127d577c8a77a75e89b67605",
    ),
    (
        "ppocrv6_tiny_rec.rten",
        4485096,
        "6c94c6b42c43a39d11cf3dd1267199ba04a11afe9de43632daa6f3983b365a9b",
    ),
    (
        "ppocrv6_dict.txt",
        27156,
        "c5cbe34ef40c29c4df07ed012bf96569cb69a2d2a01a07027e9f13cb832bd9cd",
    ),
];
const EXTRA: &[Asset] = &[
    (
        "ppocrv5_rec_korean.rten",
        13495532,
        "eda89e1a09182bf2b5824099c229ab17bfda75ceb550684ee52e070d7f068eeb",
    ),
    (
        "ppocrv5_dict_korean.txt",
        47451,
        "a88071c68c01707489baa79ebe0405b7beb5cca229f4fc94cc3ef992328802d7",
    ),
    (
        "ppocrv4_rec_japan.rten",
        9783136,
        "e183ffc44bf8cb945b929bc3e6e8453323d6e3e00f161d3b096ed53d12826baf",
    ),
    (
        "ppocrv4_dict_japan.txt",
        17332,
        "1dcfcb41eec90576a945b3084f22ade11ced506e24f14879245b071698f308e8",
    ),
];

fn valid(path: &Path, size: u64, expected: &str) -> io::Result<bool> {
    let mut file = match File::open(path) {
        Err(e) if e.kind() == io::ErrorKind::NotFound => return Ok(false),
        other => other?,
    };
    if file.metadata()?.len() != size {
        return Ok(false);
    }
    let mut hash = Sha256::new();
    let mut buffer = [0; 32768];
    loop {
        let count = file.read(&mut buffer)?;
        if count == 0 {
            break;
        }
        hash.update(&buffer[..count]);
    }
    Ok(hash
        .finalize()
        .iter()
        .map(|b| format!("{b:02x}"))
        .collect::<String>()
        == expected)
}

fn install(
    dir: &Path,
    (name, size, hash): Asset,
    mut source: impl Read,
    mut report: impl FnMut(u64),
) -> io::Result<()> {
    let mut temp = NamedTempFile::new_in(dir)?;
    let mut buffer = [0; 32768];
    let mut received = 0;
    loop {
        let n = source.read(&mut buffer)?;
        if n == 0 {
            break;
        }
        received += n as u64;
        if received > size {
            return Err(io::ErrorKind::InvalidData.into());
        }
        temp.write_all(&buffer[..n])?;
        report(received);
    }
    if received != size || !valid(temp.path(), size, hash)? {
        return Err(io::Error::from(io::ErrorKind::InvalidData));
    }
    temp.persist(dir.join(name))?;
    Ok(())
}

pub(super) fn ensure(
    dir: &Path,
    supplementary: bool,
    mut report: impl FnMut(u32),
) -> io::Result<()> {
    fs::create_dir_all(dir)?;
    let agent = ureq::Agent::config_builder()
        .https_only(true)
        .timeout_connect(Some(Duration::from_secs(10)))
        .timeout_global(Some(Duration::from_secs(120)))
        .build()
        .new_agent();
    let total: u64 = BASE.iter().chain(EXTRA).map(|a| a.1).sum();
    let mut completed: u64 = if supplementary {
        BASE.iter().map(|a| a.1).sum()
    } else {
        0
    };
    let mut last = None;
    let mut progress = |bytes: u64| {
        // 最后一个文件通过校验后由应用关闭进度条。
        let percent = (bytes * 100 / total).min(99) as u32;
        if last != Some(percent) {
            report(percent);
            last = Some(percent);
        }
    };
    for &asset @ (name, size, hash) in if supplementary { EXTRA } else { BASE } {
        if valid(&dir.join(name), size, hash)? {
            completed += size;
            continue;
        }
        progress(completed);
        let url = format!("{SOURCE}/{}", resolve_hf_asset_path(name));
        let mut response = agent.get(url).call().map_err(io::Error::other)?;
        install(dir, asset, response.body_mut().as_reader(), |bytes| {
            progress(completed + bytes)
        })?;
        completed += size;
    }
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn installs_verified_files_only() {
        let dir = tempfile::tempdir().unwrap();
        let asset = (
            "test",
            3,
            "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad",
        );
        let path = dir.path().join(asset.0);
        fs::write(&path, b"old").unwrap();
        for invalid in ["ab", "abcx", "bad"] {
            assert!(install(dir.path(), asset, invalid.as_bytes(), |_| {}).is_err());
            assert_eq!(fs::read(&path).unwrap(), b"old");
            assert_eq!(fs::read_dir(dir.path()).unwrap().count(), 1);
        }
        install(dir.path(), asset, &b"abc"[..], |_| {}).unwrap();
        assert!(valid(&path, asset.1, asset.2).unwrap());
    }

    #[test]
    #[ignore = "联网下载约 30 MB 的模型并验证本地加载"]
    fn download_and_load() {
        let dir = tempfile::tempdir().unwrap();
        let mut updates = Vec::new();
        for extra in [false, true] {
            ensure(dir.path(), extra, |p| updates.push(p)).unwrap();
            ensure(dir.path(), extra, |_| panic!("缓存完整时不应开始下载")).unwrap();
        }
        assert_eq!(updates.first(), Some(&0));
        assert_eq!(updates.last(), Some(&99));
        assert!(updates.windows(2).all(|pair| pair[0] <= pair[1]));
        crate::recognize::prepare(dir.path(), &std::sync::atomic::AtomicBool::new(false)).unwrap();
    }
}
