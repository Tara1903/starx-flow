use regex::Regex;
use serde_json::Value;

const JS_SPACE: &str = r"[\u{0009}-\u{000d}\u{0020}\u{00a0}\u{1680}\u{2000}-\u{200a}\u{2028}\u{2029}\u{202f}\u{205f}\u{3000}\u{feff}]";

pub fn regex(pattern: &str) -> Regex {
    Regex::new(
        &pattern
            .replace(r"\s", JS_SPACE)
            .replace(r"\d", "[0-9]")
            .replace(r"\b", r"(?-u:\b)"),
    )
    .expect("static SXIE regular expression")
}

pub fn trim(value: &str) -> &str {
    value.trim_matches(is_js_space)
}

pub fn is_js_space(ch: char) -> bool {
    matches!(ch,
        '\u{9}'..='\u{d}' | ' ' | '\u{a0}' | '\u{1680}' | '\u{2000}'..='\u{200a}'
        | '\u{2028}' | '\u{2029}' | '\u{202f}' | '\u{205f}' | '\u{3000}' | '\u{feff}'
    )
}

pub fn len(text: &str) -> usize {
    text.encode_utf16().count()
}

pub fn prefix(text: &str, limit: usize) -> Result<&str, &'static str> {
    if text.len() <= limit {
        return Ok(text);
    }
    let mut length = 0;
    for (offset, ch) in text.char_indices() {
        if length == limit {
            return Ok(&text[..offset]);
        }
        length += ch.len_utf16();
        if length > limit {
            return Err("UTF-16 split requires TypeScript");
        }
    }
    Ok(text)
}

pub fn string(v: &Value) -> &str {
    v.as_str().unwrap_or("")
}

pub fn array(v: &Value) -> &[Value] {
    v.as_array().map_or(&[], Vec::as_slice)
}
