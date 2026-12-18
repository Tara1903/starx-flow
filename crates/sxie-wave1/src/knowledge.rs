use crate::text::{is_js_space, prefix, regex, trim};
use regex::{CaptureLocations, Regex};
use serde::Serialize;
use sha2::{Digest, Sha256};
use std::{borrow::Cow, collections::HashSet, sync::LazyLock};

macro_rules! pattern {
    ($id:ident, $regex:expr) => {
        static $id: LazyLock<Regex> = LazyLock::new(|| regex($regex));
    };
}
pattern!(SPACE, r"\s+");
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
static ASCII_PRICE: LazyLock<Regex> = LazyLock::new(|| {
    Regex::new(concat!(
        r"(?i-u:([a-z][a-z0-9 \t\r\n\x0b\x0c/&+-]{2,48}?)[ \t\r\n\x0b\x0c]*",
        r"(?:costs?|price|pricing|fee|fees|starting[ \t\r\n\x0b\x0c]+at|:|-|is)[ \t\r\n\x0b\x0c]*",
        r"(\$[ \t\r\n\x0b\x0c]?[0-9]+(?:,[0-9]{3})*(?:\.[0-9]{1,2})?))",
    ))
    .expect("static ASCII price expression")
});
pattern!(
    PROMO,
    r"(?i)\b(?:promotional|promo|legacy|old|special|discount|seasonal)\s+(?:price|pricing|rate|offer|fee|tariff)\b"
);
pattern!(
    LEADING_ARTICLE,
    r"(?i)^(?:(?:a|an|the|our)\s+)+"
);
pattern!(
    TRAILING_PRICE_NOUN,
    r"(?i)(?:\s+(?:fee|fees|price|pricing|rate|rates|cost|costs|charge|charges|tariff))+$"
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
    let folded = if value.is_ascii() {
        Cow::Borrowed(value)
    } else {
        Cow::Owned(value.to_lowercase())
    };
    let mut slug = String::with_capacity(folded.len().min(80));
    let mut separator = false;
    for byte in folded.bytes() {
        if byte.is_ascii_alphanumeric() {
            if separator && !slug.is_empty() {
                slug.push('-');
            }
            if slug.len() < 80 {
                slug.push(byte.to_ascii_lowercase() as char);
            }
            if slug.len() == 80 {
                break;
            }
            separator = false;
        } else {
            separator = true;
        }
    }
    slug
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
struct Entity<'a> {
    entity_type: &'static str,
    name: String,
    slug: String,
    attributes: Attributes<'a>,
}

#[derive(Serialize)]
#[serde(untagged)]
enum Attributes<'a> {
    Price {
        price: Cow<'a, str>,
    },
    Cancellation {
        window: &'a str,
    },
    Refund {
        summary: &'a str,
    },
    Address {
        address: &'a str,
    },
    Document {
        #[serde(rename = "factCount")]
        fact_count: usize,
    },
    Empty {},
}

#[derive(Default, Serialize)]
pub struct Extraction<'a> {
    facts: Vec<Fact<'a>>,
    entities: Vec<Entity<'a>>,
    #[serde(skip)]
    fact_keys: HashSet<(String, String)>,
    #[serde(skip)]
    entity_keys: HashSet<(&'static str, String)>,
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
    fn entity(&mut self, kind: &'static str, name: &str, slug: &str, attributes: Attributes<'a>) {
        if !slug.is_empty() && self.entity_keys.insert((kind, slug.to_owned())) {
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
    collapse_space(&text.to_lowercase()).into_owned()
}

fn collapse_space(text: &str) -> Cow<'_, str> {
    let text = trim(text);
    if !text.contains("  ") && !text.chars().any(|ch| ch != ' ' && is_js_space(ch)) {
        return Cow::Borrowed(text);
    }
    let mut output = String::with_capacity(text.len());
    for word in text.split(is_js_space).filter(|word| !word.is_empty()) {
        if !output.is_empty() {
            output.push(' ');
        }
        output.push_str(word);
    }
    Cow::Owned(output)
}

pub fn extract<'a>(content: &'a str, title: &str) -> Result<Extraction<'a>, &'static str> {
    let mut out = Extraction::default();
    let mut hours = HOURS.capture_locations();
    let mut price = PRICE.capture_locations();
    let mut ascii_price = ASCII_PRICE.capture_locations();
    let mut cancel = CANCEL.capture_locations();
    let mut refund = REFUND.capture_locations();
    let mut service = SERVICE.capture_locations();
    let mut location = LOCATION.capture_locations();
    for line in content
        .split('\n')
        .map(trim)
        .filter(|line| !line.is_empty())
    {
        let lower = line.is_ascii().then(|| line.to_ascii_lowercase());
        let contains = |markers: &[&str]| {
            lower
                .as_ref()
                .is_none_or(|line| markers.iter().any(|marker| line.contains(marker)))
        };
        if contains(&["open", "hours", "timing", "schedule", "mon"])
            && HOURS.captures_read(&mut hours, line).is_some()
        {
            out.fact(
                "business.hours",
                &normalized(capture(line, &hours, 1)),
                line,
                "hours",
                0.92,
            )?;
        }
        let (price_pattern, locations) = if lower.is_some() {
            (&*ASCII_PRICE, &mut ascii_price)
        } else {
            (&*PRICE, &mut price)
        };
        if (!line.is_ascii() || line.contains('$'))
            && price_pattern.captures_read(locations, line).is_some()
        {
            let label = capture(line, locations, 1);
            let stripped = PROMO.replace_all(label, "");
            let service = collapse_space(&stripped);
            let article_stripped = LEADING_ARTICLE.replace(&service, "");
            let suffix_stripped = TRAILING_PRICE_NOUN.replace(trim(&article_stripped), "");
            let without_affixes = trim(&suffix_stripped);
            let name = if !without_affixes.is_empty() {
                without_affixes
            } else if !trim(&service).is_empty() {
                trim(&service)
            } else {
                trim(label)
            };
            let id = slug(name);
            let raw = capture(line, locations, 2);
            let amount = if raw.chars().any(is_js_space) {
                Cow::Owned(raw.chars().filter(|ch| !is_js_space(*ch)).collect())
            } else {
                Cow::Borrowed(raw)
            };
            if !id.is_empty() {
                out.fact(&format!("pricing.{id}"), &amount, line, "pricing", 0.9)?;
                out.entity("service", name, &id, Attributes::Price { price: amount });
            }
        }
        if contains(&["cancel", "reschedul"]) && CANCEL.captures_read(&mut cancel, line).is_some() {
            let window = capture(line, &cancel, 1);
            out.fact(
                "policy.cancellation_window",
                &normalized(window),
                line,
                "policy",
                0.91,
            )?;
            out.entity(
                "policy",
                "Cancellation Policy",
                "cancellation-policy",
                Attributes::Cancellation {
                    window: trim(window),
                },
            );
        }
        if contains(&["refund"]) && REFUND.captures_read(&mut refund, line).is_some() {
            let summary = capture(line, &refund, 1);
            out.fact("policy.refund", &normalized(summary), line, "policy", 0.88)?;
            out.entity(
                "policy",
                "Refund Policy",
                "refund-policy",
                Attributes::Refund {
                    summary: trim(summary),
                },
            );
        }
        if contains(&["service", "treatment", "package", "plan"])
            && SERVICE.captures_read(&mut service, line).is_some()
        {
            let name = trim(capture(line, &service, 1));
            out.entity("service", name, &slug(name), Attributes::Empty {});
        }
        if contains(&["location", "address", "branch"])
            && LOCATION.captures_read(&mut location, line).is_some()
        {
            let name = trim(capture(line, &location, 1));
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
                Attributes::Address { address: name },
            );
        }
    }
    if !trim(title).is_empty() {
        let fact_count = out.facts.len();
        out.entity(
            "document",
            trim(title),
            &slug(title),
            Attributes::Document { fact_count },
        );
    }
    Ok(out)
}

fn capture<'a>(line: &'a str, locations: &CaptureLocations, index: usize) -> &'a str {
    let (start, end) = locations.get(index).expect("required fact capture");
    &line[start..end]
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn ascii_price_pattern_has_the_same_capture_offsets() {
        for line in [
            "Apex Facial costs $99 with full refund",
            "Laser package starting\tat $ 99.50",
            "Catalog: $3,100.50",
            "Order $12 is followed by Winter Care - $8",
            "No prices listed",
        ] {
            let groups = |pattern: &Regex| {
                pattern.captures(line).map(|captures| {
                    (1..=2)
                        .map(|index| captures.get(index).map(|group| group.range()))
                        .collect::<Vec<_>>()
                })
            };
            assert_eq!(groups(&ASCII_PRICE), groups(&PRICE), "{line}");
        }
    }

    #[test]
    fn slug_preserves_unicode_folding_and_truncation() {
        assert_eq!(&slug("  K-SKIN / Treatment  "), "k-skin-treatment");
        let value = format!("{} — B", "a".repeat(79));
        assert_eq!(slug(&value), format!("{}-", "a".repeat(79)));
    }
}
