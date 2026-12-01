use std::sync::OnceLock;

use lingua::{Language, LanguageDetector, LanguageDetectorBuilder};
use lingua::Language::{Chinese, English, French, German, Japanese, Korean, Spanish};
use nsh_core::prelude::*;

static LANGUAGES: &[Language] = &[Chinese, English, French, German, Japanese, Korean, Spanish];

fn detector() -> &'static LanguageDetector {
    static DETECTOR: OnceLock<LanguageDetector> = OnceLock::new();
    DETECTOR.get_or_init(|| {
        LanguageDetectorBuilder::from_languages(LANGUAGES).build()
    })
}

fn detect_text(text: &str) -> Option<&'static str> {
    match detector().detect_language_of(text)? {
        // lingua 暂不区分简繁，等上游支持后再拆成 zh-Hant。
        Language::Chinese => Some("zh-Hans"),
        Language::English => Some("en"),
        Language::French => Some("fr"),
        Language::German => Some("de"),
        Language::Japanese => Some("ja"),
        Language::Korean => Some("ko"),
        Language::Spanish => Some("es"),
    }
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
}
