use crate::text::{prefix, regex, trim};
use regex::Regex;
use serde::Serialize;
use serde_json::{Value, json};
use sha2::{Digest, Sha256};
use std::{collections::HashSet, sync::LazyLock};

macro_rules! pattern {
    ($id:ident, $regex:expr) => {
        static $id: LazyLock<Regex> = LazyLock::new(|| regex($regex));
    };
}
pattern!(SPACE, r"\s+");
pattern!(SLUG, r"[^a-z0-9]+");
pattern!(
    SENSITIVE,
    r"(?i)\[internal\s+only\]|\[staff\s+only\]|\[confidential\]|internal\s+note\s*:|do\s+not\s+share\s+with\s+customer|private_waiver_secret"
);
pattern!(
    HOURS,
    r"(?i)(?:open|hours|timing|timings|schedule|mon(?:day)?\s*[-–to]+\s*(?:fri|sat|sun)[a-z]*)\s*[:\-]?\s*([0-9]{1,2}(?::[0-9]{2})?\s*(?:am|pm)?\s*[-–to]+\s*[0-9]{1,2}(?::[0-9]{2})?\s*(?:am|pm)?)"
);
pattern!(
    PRICE,
    r"(?i)([A-Za-z][A-Za-z0-9\s/&+-]{2,48}?)\s*(?:costs?|price|pricing|fee|fees|starting\s+at|:|-|is)\s*([$₹€£]\s?[0-9]+(?:,[0-9]{3})*(?:\.[0-9]{1,2})?)"
);
pattern!(
    PROMO,
    r"(?i)\b(?:promotional|promo|legacy|old|special|discount|seasonal)\s+(?:price|pricing|rate|offer|fee|tariff)\b"
);
pattern!(
    CANCEL,
    r"(?i)(?:cancell?ation|reschedul(?:e|ing))\s+(?:policy|window|notice)?\s*(?:is|requires|:|-)?\s*([0-9]+\s*(?:hours?|hrs?|days?|minutes?|mins?))"
);
pattern!(
    REFUND,
    r"(?i)(no\s+refunds?|full\s+refund(?:\s+within\s+[0-9]+\s*(?:days?|hours?))?|partial\s+refund|refundable\s+deposit)"
);
pattern!(
    SERVICE,
    r"(?i)^(?:[-*•]\s*)?(?:Service|Treatment|Package|Plan)\s*[:\-]\s*([A-Za-z0-9\s/&+-]{3,60})"
);
pattern!(
    LOCATION,
    r"(?i)^(?:Location|Address|Branch)\s*[:\-]\s*([^\r\n\u{2028}\u{2029}]{5,120})"
);

pub fn slug(value: &str) -> String {
    SLUG.replace_all(&value.to_lowercase(), "-")
        .trim_matches('-')
        .chars()
        .take(80)
        .collect()
}

pub fn content_hash(value: &str) -> String {
    let normalized = SPACE.replace_all(value, " ");
    format!("{:x}", Sha256::digest(trim(&normalized)))
}

pub fn is_sensitive(value: &str, title: &str) -> bool {
    SENSITIVE.is_match(title)
        || SENSITIVE.is_match(value)
        || SENSITIVE.is_match(&format!("{title}\n{value}"))
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
struct Fact<'a> {
    fact_key: String,
    normalized_value: String,
    raw_snippet: &'a str,
    category: &'static str,
    confidence: f64,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
struct Entity {
    entity_type: &'static str,
    name: String,
    slug: String,
    attributes: Value,
}

#[derive(Default, Serialize)]
pub struct Extraction<'a> {
    facts: Vec<Fact<'a>>,
    entities: Vec<Entity>,
    #[serde(skip)]
    fact_keys: HashSet<(String, String)>,
    #[serde(skip)]
    entity_keys: HashSet<(String, String)>,
}

impl<'a> Extraction<'a> {
    fn fact(
        &mut self,
        key: &str,
        value: &str,
        line: &'a str,
        category: &'static str,
        confidence: f64,
    ) -> Result<(), &'static str> {
        if !value.is_empty() && self.fact_keys.insert((key.to_owned(), value.to_owned())) {
            self.facts.push(Fact {
                fact_key: key.to_owned(),
                normalized_value: value.to_owned(),
                raw_snippet: prefix(line, 200)?,
                category,
                confidence,
            });
        }
        Ok(())
    }
    fn entity(&mut self, kind: &'static str, name: &str, slug: &str, attributes: Value) {
        if !slug.is_empty() && self.entity_keys.insert((kind.to_owned(), slug.to_owned())) {
            self.entities.push(Entity {
                entity_type: kind,
                name: name.to_owned(),
                slug: slug.to_owned(),
                attributes,
            });
        }
    }
}

fn normalized(text: &str) -> String {
    trim(&SPACE.replace_all(&text.to_lowercase(), " ")).to_owned()
}

pub fn extract<'a>(content: &'a str, title: &str) -> Result<Extraction<'a>, &'static str> {
    let mut out = Extraction::default();
    for line in content
        .split('\n')
        .map(trim)
        .filter(|line| !line.is_empty())
    {
        if let Some(c) = HOURS.captures(line) {
            out.fact("business.hours", &normalized(&c[1]), line, "hours", 0.92)?;
        }
        if let Some(c) = PRICE.captures(line) {
            let stripped = PROMO.replace_all(&c[1], "");
            let service = SPACE.replace_all(&stripped, " ");
            let name = if trim(&service).is_empty() {
                trim(&c[1])
            } else {
                trim(&service)
            };
            let id = slug(name);
            let amount = SPACE.replace_all(&c[2], "");
            if !id.is_empty() {
                out.fact(&format!("pricing.{id}"), &amount, line, "pricing", 0.9)?;
                out.entity("service", name, &id, json!({"price": amount}));
            }
        }
        if let Some(c) = CANCEL.captures(line) {
            out.fact(
                "policy.cancellation_window",
                &normalized(&c[1]),
                line,
                "policy",
                0.91,
            )?;
            out.entity(
                "policy",
                "Cancellation Policy",
                "cancellation-policy",
                json!({"window": trim(&c[1])}),
            );
        }
        if let Some(c) = REFUND.captures(line) {
            out.fact("policy.refund", &normalized(&c[1]), line, "policy", 0.88)?;
            out.entity(
                "policy",
                "Refund Policy",
                "refund-policy",
                json!({"summary": trim(&c[1])}),
            );
        }
        if let Some(c) = SERVICE.captures(line) {
            let name = trim(&c[1]);
            out.entity("service", name, &slug(name), json!({}));
        }
        if let Some(c) = LOCATION.captures(line) {
            let name = trim(&c[1]);
            out.fact(
                "location.address",
                &name.to_lowercase(),
                line,
                "location",
                0.87,
            )?;
            out.entity(
                "location",
                prefix(name, 60)?,
                &slug(prefix(name, 48)?),
                json!({"address": name}),
            );
        }
    }
    if !trim(title).is_empty() {
        out.entity(
            "document",
            trim(title),
            &slug(title),
            json!({"factCount": out.facts.len()}),
        );
    }
    Ok(out)
}
