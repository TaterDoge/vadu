use nsh_core::prelude::*;

#[cfg_attr(target_os = "macos", path = "macos.rs")]
#[cfg_attr(not(target_os = "macos"), path = "other.rs")]
mod detector;

const MIN_CONFIDENCE: f64 = 0.5;

fn detect_text(text: &str) -> Option<&'static str> {
    let (code, confidence) = detector::detect(text)?;
    if confidence < MIN_CONFIDENCE {
        // 短词无法可靠判定时，拉丁字母按英语处理，保证朗读有语种可用。
        return text
            .chars()
            .any(|c| c.is_ascii_alphabetic())
            .then_some("en");
    }
    Some(code)
}

/// 在本机识别原文语种。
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
        detector::supported_languages()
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
    fn chinese_uses_one_code_across_platforms() {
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
        assert_eq!(detect_text("hello"), Some("en"));
        assert_eq!(detect_text("123 !!!"), None);
    }
}
