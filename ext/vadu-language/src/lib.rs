use std::sync::OnceLock;

use lingua::Language::{Chinese, English, French, German, Japanese, Korean, Spanish};
use lingua::{Language, LanguageDetector, LanguageDetectorBuilder};
use nsh_core::prelude::*;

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

// 短词常只靠几个字母组合区分（"hello" 西语 0.49 / 英语 0.31），低于此值不当作可靠结果。
const MIN_CONFIDENCE: f64 = 0.5;

fn detector() -> &'static LanguageDetector {
    static DETECTOR: OnceLock<LanguageDetector> = OnceLock::new();
    DETECTOR.get_or_init(|| {
        let languages: Vec<_> = LANGUAGES.iter().map(|&(language, _)| language).collect();
        LanguageDetectorBuilder::from_languages(&languages).build()
    })
}

fn detect_text(text: &str) -> Option<&'static str> {
    let (language, confidence) = detector()
        .compute_language_confidence_values(text)
        .into_iter()
        .next()?;
    if confidence < MIN_CONFIDENCE {
        // 短词无法可靠判定时，拉丁字母按英语处理：朗读依赖语种，不能返回空。
        return text
            .chars()
            .any(|c| c.is_ascii_alphabetic())
            .then_some("en");
    }
    LANGUAGES
        .iter()
        .find_map(|&(candidate, code)| (candidate == language).then_some(code))
}

/// 用 lingua 识别原文语种。
#[module]
pub struct LanguageDetection;

#[module]
impl LanguageDetection {
    /// 返回识别出的语言代码；空文本或无法识别时返回 null。
    pub fn detect(text: String) -> Option<String> {
        detect_text(&text).map(str::to_owned)
    }

    /// 可自动识别的语言代码，供依赖自动识别的筛选项使用。
    pub fn supported_languages() -> Vec<String> {
        LANGUAGES.iter().map(|&(_, code)| code.to_owned()).collect()
    }
}

#[native_module("vadu-language")]
fn native(registry: &mut Registry) {
    registry.module::<LanguageDetection>();
}

#[cfg(test)]
mod tests {
    use super::detect_text;

    #[test]
    fn detects_supported_languages() {
        assert_eq!(detect_text("Hello, world!"), Some("en"));
        assert_eq!(detect_text("こんにちは"), Some("ja"));
        assert_eq!(detect_text("안녕하세요"), Some("ko"));
        assert_eq!(detect_text("你好，世界！"), Some("zh-Hans"));
    }

    #[test]
    fn chinese_is_simplified_until_lingua_splits_it() {
        // 上游未支持简繁区分，自动模式先统一按简体处理。
        assert_eq!(detect_text("繁體中文測試內容"), Some("zh-Hans"));
    }

    #[test]
    fn detects_french_german_and_spanish() {
        assert_eq!(
            detect_text("Bonjour, je voudrais réserver une table pour deux personnes."),
            Some("fr")
        );
        assert_eq!(
            detect_text("Guten Morgen, ich hätte gerne einen Kaffee."),
            Some("de")
        );
        assert_eq!(
            detect_text("Hola, me gustaría reservar una mesa para dos personas."),
            Some("es")
        );
    }

    #[test]
    fn no_text_is_none() {
        assert_eq!(detect_text("123 !!!"), None);
    }

    #[test]
    fn low_confidence_latin_falls_back_to_english() {
        // "hello" 的西语特征压过英语，置信度不足时按英语处理，保证朗读可用。
        assert_eq!(detect_text("hello"), Some("en"));
        assert_eq!(detect_text("123 !!!"), None);
    }
}
