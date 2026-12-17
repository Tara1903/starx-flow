mod cognitive;
mod context;
mod decision;
mod knowledge;
mod predictive;
mod text;

use serde_json::{Value, json};

pub fn dispatch(engine: &str, input: &Value) -> Result<Value, &'static str> {
    match engine {
        "facts" => serde_json::to_value(knowledge::extract(
            text::string(&input["text"]),
            text::string(&input["title"]),
        )?)
        .map_err(|_| "Cannot serialize knowledge facts"),
        "knowledge-guards" => {
            let content = text::string(&input["text"]);
            let title = text::string(&input["title"]);
            Ok(json!({
                "slug": knowledge::slug(title),
                "contentHash": knowledge::content_hash(content),
                "sensitive": knowledge::is_sensitive(content, title),
            }))
        }
        "context" => context::build(input),
        "cognitive" => cognitive::assess(input),
        "decision" => decision::decide(input),
        "forecast" => predictive::forecast(input),
        "utilization" => predictive::utilization(input),
        _ => Err("Unknown SXIE engine"),
    }
}

#[cfg(feature = "node")]
#[napi_derive::napi]
pub fn evaluate(engine: String, payload: String) -> napi::Result<String> {
    if payload.len() > 4 * 1024 * 1024 {
        return Err(napi::Error::from_reason(
            "Native payload limit exceeded".to_owned(),
        ));
    }
    let input: Value = serde_json::from_str(&payload)
        .map_err(|_| napi::Error::from_reason("Invalid native JSON input".to_owned()))?;
    if engine == "facts" {
        let response =
            knowledge::extract(text::string(&input["text"]), text::string(&input["title"]))
                .map_err(|error| napi::Error::from_reason(error.to_owned()))?;
        return serde_json::to_string(&response)
            .map_err(|_| napi::Error::from_reason("Native fact serialization failed".to_owned()));
    }
    let response =
        dispatch(&engine, &input).map_err(|error| napi::Error::from_reason(error.to_owned()))?;
    serde_json::to_string(&response)
        .map_err(|_| napi::Error::from_reason("Native JSON output failed".to_owned()))
}

#[cfg(feature = "node")]
#[napi_derive::napi]
pub fn echo(payload: String) -> String {
    payload
}
