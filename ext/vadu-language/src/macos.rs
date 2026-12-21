use objc2::rc::autoreleasepool;
use objc2_foundation::{NSArray, NSString};
use objc2_natural_language::NLLanguageRecognizer;
use unicode_script::{Script, UnicodeScript};

const LATIN: [&str; 4] = ["en", "fr", "de", "es"];

pub(super) fn supported_languages() -> Vec<String> {
    ["zh-Hans", "en", "fr", "de", "ja", "ko", "es"]
        .map(str::to_owned)
        .into()
}

pub(super) fn detect(text: &str) -> Option<(&'static str, f64)> {
    // 系统容易把「Hello 你好」整句判成英语。中日韩按字、拉丁字母按连续词计数，
    // 让短混排保留原有语种，同时不让英文长句里孤立的汉字盖过主语言。
    let (mut han, mut kana, mut hangul, mut latin_words) = (0, 0, 0, 0);
    let mut in_word = false;
    for c in text.chars() {
        let script = c.script();
        match script {
            Script::Han => han += 1,
            Script::Hiragana | Script::Katakana => kana += 1,
            Script::Hangul => hangul += 1,
            Script::Latin if !in_word => latin_words += 1,
            _ => {}
        }
        in_word = script == Script::Latin;
    }
    if han + kana + hangul > latin_words {
        let code = if hangul > han + kana {
            "ko"
        } else if kana > 0 {
            "ja"
        } else {
            // 筛选和朗读依赖跨平台一致的语言列表，纯汉字统一按简体中文处理。
            "zh-Hans"
        };
        return Some((code, 1.0));
    }
    if latin_words == 0 {
        return None;
    }

    autoreleasepool(|_| {
        let languages = LATIN.map(NSString::from_str);
        let constraints = NSArray::from_retained_slice(&languages);
        let input = NSString::from_str(text);
        // SAFETY: 每次调用独占一个识别器，参数在调用期间有效，不跨线程共享累积的文本。
        let guesses = unsafe {
            let recognizer = NLLanguageRecognizer::new();
            recognizer.setLanguageConstraints(&constraints);
            recognizer.processString(&input);
            recognizer.languageHypothesesWithMaximum(1)
        };
        LATIN
            .into_iter()
            .zip(languages)
            .find_map(|(code, language)| {
                guesses
                    .objectForKey(&language)
                    .map(|score| (code, score.doubleValue()))
            })
    })
}
