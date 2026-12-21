use std::sync::OnceLock;

use lingua::Language::{Chinese, English, French, German, Japanese, Korean, Spanish};
use lingua::{Language, LanguageDetector, LanguageDetectorBuilder};

const LANGUAGES: &[(Language, &str)] = &[
    // lingua 暂不区分简繁，中文统一用 zh-Hans。
    (Chinese, "zh-Hans"),
    (English, "en"),
    (French, "fr"),
    (German, "de"),
    (Japanese, "ja"),
    (Korean, "ko"),
    (Spanish, "es"),
];

fn detector() -> &'static LanguageDetector {
    static DETECTOR: OnceLock<LanguageDetector> = OnceLock::new();
    DETECTOR.get_or_init(|| {
        let languages: Vec<_> = LANGUAGES.iter().map(|&(language, _)| language).collect();
        LanguageDetectorBuilder::from_languages(&languages).build()
    })
}

pub(super) fn supported_languages() -> Vec<String> {
    LANGUAGES.iter().map(|&(_, code)| code.to_owned()).collect()
}

pub(super) fn detect(text: &str) -> Option<(&'static str, f64)> {
    let (language, confidence) = detector()
        .compute_language_confidence_values(text)
        .into_iter()
        .next()?;
    LANGUAGES
        .iter()
        .find_map(|&(candidate, code)| (candidate == language).then_some((code, confidence)))
}
