use crate::text::{array, regex, string, trim};
use chrono::{DateTime, Datelike, Timelike};
use chrono_tz::Tz;
use regex::Regex;
use serde_json::{Value, json};
use std::sync::LazyLock;

macro_rules! pattern {
    ($id:ident, $regex:expr) => {
        static $id: LazyLock<Regex> = LazyLock::new(|| regex($regex));
    };
}
pattern!(
    INJECTION,
    r"(?i)ignore\s+(all\s+)?(previous|prior|above)\s+instructions?|system\s+(override|prompt|reset)|</?\s*(?:system|instruction|developer)\s*>|bypass\s+(security|authorization|permission|rls|approval)|you\s+are\s+now\s+(?:unrestricted|admin|root|owner)"
);
pattern!(
    GREETING,
    r"(?i)^(hi|hello|hey|good\s+(?:morning|afternoon|evening)|greetings|namaste|hola|bonjour)[\s!?.]*$"
);
pattern!(
    HOURS,
    r"(?i)\b(opening\s+hours?|business\s+hours?|working\s+hours?|when\s+are\s+you\s+open|open\s+today|closing\s+time)\b"
);
pattern!(
    HANDOFF,
    r"(?i)\b(talk\s+to\s+(?:a\s+)?(?:human|person|agent|manager|staff)|speak\s+with\s+(?:a\s+)?human|connect\s+me\s+to\s+support)\b"
);
pattern!(
    BOOKING,
    r"(?i)\b(book|schedule|reschedule|cancel|appointment|slot|availability)\b"
);
pattern!(
    ORDER,
    r"(?i)\b(order\s+status|track\s+(?:my\s+)?order|where\s+is\s+my\s+order|create\s+order)\b"
);
pattern!(
    MULTI,
    r"(?i)\b(and\s+also|then\s+(?:send|book|update|cancel|notify)|reschedule\s+[^\r\n\u{2028}\u{2029}]+\s+and\s+|both\s+[^\r\n\u{2028}\u{2029}]+\s+and)\b"
);
pattern!(SPACE, r"\s+");

fn assessment(intent: &str, complexity: &str, model: bool, reason: &str) -> Value {
    json!({"intent": intent, "complexity": complexity, "needsModelCall": model,
        "humanHandoffRequested": false, "promptInjectionDetected": false, "missingInformationSignals": [],
        "reason": reason})
}

fn direct(intent: &str, text: &str, reason: &str) -> Value {
    let mut result = assessment(intent, "simple", false, reason);
    result["directReply"] = json!(text);
    result
}

fn minutes(value: &str) -> f64 {
    let mut pieces = value.split(':');
    let parse = |s: Option<&str>| {
        s.map_or(f64::NAN, |v| {
            if trim(v).is_empty() {
                0.0
            } else {
                trim(v).parse().unwrap_or(f64::NAN)
            }
        })
    };
    parse(pieces.next()) * 60.0 + parse(pieces.next())
}

fn business_hours(profile: &Value, input: &Value) -> Result<String, &'static str> {
    let timezone = profile["timezone"]
        .as_str()
        .filter(|s| !s.is_empty())
        .unwrap_or("Europe/Berlin");
    let zone: Tz = timezone.parse().map_err(|_| "Unsupported timezone")?;
    let date = DateTime::parse_from_rfc3339(string(&input["referenceDate"]))
        .map_err(|_| "Missing valid reference date")?
        .with_timezone(&zone);
    let day = date.weekday().to_string().to_lowercase();
    let day = match day.as_str() {
        "mon" => "monday",
        "tue" => "tuesday",
        "wed" => "wednesday",
        "thu" => "thursday",
        "fri" => "friday",
        "sat" => "saturday",
        _ => "sunday",
    };
    let schedule = &profile["openingHours"][day];
    let opening = string(&schedule["open"]);
    let closing = string(&schedule["close"]);
    let valid = !schedule["closed"].as_bool().unwrap_or(false)
        && !opening.is_empty()
        && !closing.is_empty();
    let local = f64::from(date.hour() * 60 + date.minute());
    let open = valid && local >= minutes(opening) && local < minutes(closing);
    let description = if valid {
        format!("{opening} - {closing}")
    } else {
        "Closed today".to_owned()
    };
    let entries = profile["openingHours"]
        .as_object()
        .ok_or("Missing opening hours")?;
    let formatted = entries
        .iter()
        .map(|(day, item)| {
            let range = if item["closed"].as_bool() == Some(true) {
                "Closed".to_owned()
            } else if let (Some(a), Some(b)) = (item.get("open"), item.get("close")) {
                format!("{}-{}", js_string(a), js_string(b))
            } else {
                js_string(item)
            };
            format!("{day}: {range}")
        })
        .collect::<Vec<_>>()
        .join(", ");
    Ok(format!(
        "We are currently {} ({description} {timezone}). Verified hours: {formatted}.",
        if open { "open" } else { "closed" }
    ))
}

fn js_string(value: &Value) -> String {
    match value {
        Value::String(text) => text.clone(),
        Value::Object(_) => "[object Object]".to_owned(),
        Value::Array(items) => items
            .iter()
            .map(|v| {
                if v.is_null() {
                    String::new()
                } else {
                    js_string(v)
                }
            })
            .collect::<Vec<_>>()
            .join(","),
        _ => value.to_string(),
    }
}

pub fn assess(input: &Value) -> Result<Value, &'static str> {
    let message = trim(
        input["message"]
            .as_str()
            .ok_or("Missing cognitive message")?,
    );
    let retrieval = &input["hybridRetrieval"];
    let profile = &input["profile"];
    if INJECTION.is_match(message) {
        let mut result = direct(
            "security_blocked",
            "I can only help with legitimate business inquiries, bookings, and customer support requests.",
            "Prompt injection or override pattern blocked deterministically.",
        );
        result["promptInjectionDetected"] = json!(true);
        return Ok(result);
    }
    if HANDOFF.is_match(message) {
        let mut result = assessment(
            "human_handoff",
            "operational",
            false,
            "Customer explicitly requested a human staff member.",
        );
        result["proposedActionName"] = json!("escalateToHuman");
        result["humanHandoffRequested"] = json!(true);
        return Ok(result);
    }
    let conflicts = array(&retrieval["openConflicts"]);
    if conflicts.iter().any(|c| c["severity"] == "high") {
        let key = conflicts
            .first()
            .and_then(|c| c["factKey"].as_str())
            .ok_or("Missing conflict key")?;
        let mut result = direct(
            "conflicting_knowledge",
            &format!(
                "I want to give you accurate verified information regarding \"{key}\", which is currently pending team confirmation. Let me connect a staff member or clarify which service option you mean."
            ),
            &format!("Unresolved high-severity knowledge conflict on {key}."),
        );
        result["missingInformationSignals"] = json!([key]);
        return Ok(result);
    }
    if GREETING.is_match(message) {
        let name = trim(string(&profile["businessName"]));
        let name = if name.is_empty() { "our team" } else { name };
        return Ok(direct(
            "greeting",
            &format!("Hello! Welcome to {name}. How can I assist you today?"),
            "Simple greeting resolved deterministically with zero model call.",
        ));
    }
    if HOURS.is_match(message)
        && profile["openingHours"]
            .as_object()
            .is_some_and(|s| !s.is_empty())
    {
        return Ok(direct(
            "business_hours",
            &business_hours(profile, input)?,
            "Business hours inquiry resolved deterministically from authoritative profile.",
        ));
    }
    let multi = MULTI.is_match(message);
    let booking = BOOKING.is_match(message);
    let order = ORDER.is_match(message);
    let (intent, complexity) = if multi {
        ("multi_step_workflow", "multi_step")
    } else if booking {
        ("booking_inquiry", "operational")
    } else if order {
        ("order_inquiry", "operational")
    } else {
        ("general_inquiry", "simple")
    };
    let mut result = assessment(
        intent,
        complexity,
        true,
        &format!("Routed to model/planner ({complexity})."),
    );
    if booking {
        result["proposedActionName"] = json!("bookAppointment");
    } else if order {
        result["proposedActionName"] = json!("getOrderStatus");
    } else if retrieval["shouldAbstain"] == true && SPACE.split(message).take(3).count() >= 3 {
        let reason = retrieval["abstentionReason"]
            .as_str()
            .filter(|s| !s.is_empty())
            .unwrap_or("insufficient_knowledge");
        result["missingInformationSignals"] = json!([reason]);
    }
    Ok(result)
}
