#[allow(dead_code)]
#[path = "../src/text.rs"]
mod text;

#[allow(dead_code)]
mod knowledge {
    include!("../src/knowledge.rs");

    // Compare the same compiled patterns and synthetic lines without the JS bridge.
    pub fn diagnose(content: &str) {
        let lines: Vec<_> = content.lines().collect();
        for (name, pattern) in [
            ("price", &*PRICE),
            ("hours", &*HOURS),
            ("cancel", &*CANCEL),
            ("refund", &*REFUND),
            ("service", &*SERVICE),
            ("location", &*LOCATION),
        ] {
            super::measure(&format!("{name}/captures"), || {
                lines
                    .iter()
                    .filter(|line| pattern.captures(line).is_some())
                    .count()
            });
            super::measure(&format!("{name}/reused-captures"), || {
                let mut locations = pattern.capture_locations();
                lines
                    .iter()
                    .filter(|line| pattern.captures_read(&mut locations, line).is_some())
                    .count()
            });
        }
        super::measure("fact-kernel", || {
            extract(content, "Full Multi-Branch Reference Manual").unwrap()
        });
        let result = extract(content, "Full Multi-Branch Reference Manual").unwrap();
        super::measure("output-serialization", || {
            serde_json::to_string(&result).unwrap()
        });
        let input = serde_json::to_string(
            &serde_json::json!({"text": content, "title": "Full Multi-Branch Reference Manual"}),
        )
        .unwrap();
        super::measure("input-json", || {
            serde_json::from_str::<serde_json::Value>(&input).unwrap()
        });
    }
}

fn measure<T>(name: &str, mut job: impl FnMut() -> T) {
    use std::hint::black_box;
    use std::time::Instant;

    for _ in 0..40 {
        black_box(job());
    }
    let mut samples = Vec::with_capacity(250);
    for _ in 0..250 {
        let start = Instant::now();
        black_box(job());
        samples.push(start.elapsed().as_secs_f64() * 1000.0);
    }
    samples.sort_by(f64::total_cmp);
    println!(
        "{}",
        serde_json::json!({"workload": name, "samples": samples.len(),
        "p50Ms": samples[124], "p95Ms": samples[237], "p99Ms": samples[247]})
    );
}

fn main() {
    let content = (0..450)
        .map(|i| {
            format!(
                "Branch Service {i} costs ${} with full refund within {} days.",
                20 + i % 90,
                i % 5 + 1
            )
        })
        .collect::<Vec<_>>()
        .join("\n");
    knowledge::diagnose(&content);
}
