use crate::text::{array, len, prefix, regex, string, trim};
use regex::Regex;
use serde_json::{Value, json};
use std::{collections::HashSet, sync::LazyLock};

static SYSTEM_TAG: LazyLock<Regex> = LazyLock::new(|| {
    regex(
        r"(?i)</?(?:system|instruction|developer|assistant|tool_call|verified_business_profile)[^>]*>",
    )
});
static SYSTEM_LABEL: LazyLock<Regex> = LazyLock::new(|| {
    regex(r"(?i)\[(?:LAYER \d|VERIFIED BUSINESS PROFILE|OPERATIONAL & SAFETY RULES|SYSTEM)[^\]]*\]")
});
const CONFLICT: &str = "POLICY GUARD: Conflicting workspace facts exist below. Do NOT guess prices/hours/policies in conflict; politely ask clarification or escalate to staff.";

fn sanitize(value: &Value, max: usize) -> Result<String, &'static str> {
    let clean = SYSTEM_TAG.replace_all(string(value), "");
    let clean = SYSTEM_LABEL.replace_all(&clean, "[reference]");
    Ok(prefix(&clean, max)?.to_owned())
}

pub fn build(input: &Value) -> Result<Value, &'static str> {
    let retrieval = &input["hybridRetrieval"];
    if !retrieval.is_object() || !input["trustedRules"].is_array() {
        return Err("Invalid context bundle");
    }
    let max_tokens = input["maxTokens"].as_f64().unwrap_or(1500.0).max(450.0);
    if max_tokens > 1_000_000.0 {
        return Err("Context budget exceeds native bounds");
    }
    let max_chars = (max_tokens * 4.0) as usize;
    let trusted_budget = ((max_tokens * 4.0 * 0.45).floor() as usize).max(240);
    let mut truncated = Vec::new();

    let rules = array(&input["trustedRules"])
        .iter()
        .map(|r| format!("- {}", trim(string(r))))
        .collect::<Vec<_>>()
        .join("\n");
    let tool_names = array(&input["availableToolNames"]);
    let tools = if tool_names.is_empty() {
        "Authorized tools: read-only response".to_owned()
    } else {
        format!(
            "Authorized tools: {}",
            tool_names.iter().map(string).collect::<Vec<_>>().join(", ")
        )
    };
    let conflicts = array(&retrieval["openConflicts"]);
    let header = if conflicts.is_empty() {
        tools
    } else {
        format!("{CONFLICT}\n\n{tools}")
    };
    let body = [
        rules.as_str(),
        trim(string(&input["verifiedBusinessFacts"])),
        trim(string(&input["operationalSummary"])),
    ]
    .into_iter()
    .filter(|s| !s.is_empty())
    .collect::<Vec<_>>()
    .join("\n\n");
    let mut trusted = if body.is_empty() {
        header.clone()
    } else {
        format!("{header}\n\n{body}")
    };
    if len(&trusted) > trusted_budget {
        truncated.push("trustedFacts");
        trusted = if len(&header) + 16 < trusted_budget && !body.is_empty() {
            format!(
                "{header}\n\n{}...",
                prefix(&body, trusted_budget - len(&header) - 5)?
            )
        } else {
            format!("{}...", prefix(&trusted, trusted_budget - 3)?)
        };
    }

    let memories = array(&input["memories"])
        .iter()
        .take(5)
        .map(|m| {
            Ok(format!(
                "[{}:{}] {}",
                string(&m["tier"]),
                string(&m["memoryKey"]),
                sanitize(&m["content"], 240)?
            ))
        })
        .collect::<Result<Vec<String>, &'static str>>()?
        .join("\n");
    let rag = array(&retrieval["matches"])
        .iter()
        .take(4)
        .enumerate()
        .map(|(n, m)| {
            Ok(format!(
                "[Doc {}: {}] {}",
                n + 1,
                string(&m["documentTitle"]),
                sanitize(&m["content"], 520)?
            ))
        })
        .collect::<Result<Vec<String>, &'static str>>()?
        .join("\n");
    let mut seen = HashSet::new();
    let rag = rag
        .split('\n')
        .map(trim)
        .filter(|s| !s.is_empty() && seen.insert(s.to_lowercase()))
        .collect::<Vec<_>>()
        .join("\n");
    let recent = array(&input["recentMessages"]);
    let history = recent[recent.len().saturating_sub(4)..]
        .iter()
        .map(|m| {
            Ok(format!(
                "{}: {}",
                string(&m["role"]),
                sanitize(&m["content"], 240)?
            ))
        })
        .collect::<Result<Vec<String>, &'static str>>()?
        .join("\n");

    let segments = [
        (
            "OPEN_CONFLICTS",
            conflicts
                .iter()
                .map(|c| string(&c["summary"]))
                .collect::<Vec<_>>()
                .join("\n"),
        ),
        ("VERIFIED_FACTS_MATCHES", rag),
        (
            "GRAPH_RELATIONS",
            array(&retrieval["graphFacts"])
                .iter()
                .take(6)
                .map(string)
                .collect::<Vec<_>>()
                .join("\n"),
        ),
        ("CUSTOMER_MEMORY", memories),
        ("RECENT_HISTORY", history),
    ];
    let remaining = max_chars.saturating_sub(len(&trusted)).max(300);
    let mut used = 0;
    let mut blocks = Vec::new();
    for (label, body) in segments
        .into_iter()
        .filter(|(_, body)| !trim(body).is_empty())
    {
        let formatted = format!("<untrusted_data type=\"{label}\">\n{body}\n</untrusted_data>");
        let size = len(&formatted);
        if used + size <= remaining {
            blocks.push(formatted);
            used += size;
        } else {
            truncated.push(label);
            if remaining - used > 120 {
                let clipped = prefix(&body, (remaining - used - 45).max(40))?;
                blocks.push(format!(
                    "<untrusted_data type=\"{label}\">\n{clipped}...\n</untrusted_data>"
                ));
                break;
            }
        }
    }
    let untrusted = blocks.join("\n");
    Ok(json!({
        "approxTokens": (len(&trusted)+len(&untrusted)).div_ceil(4),
        "trustedSystemBlock": trusted, "untrustedContextBlock": untrusted,
        "truncatedSections": truncated, "sourceAttributions": retrieval["sourcesCited"],
        "conflictBlocked": retrieval["shouldAbstain"],
    }))
}
