use crate::text::{array, string};
use serde_json::{Value, json};

fn stats(values: &[f64]) -> (f64, f64) {
    if values.is_empty() {
        return (0.0, 0.0);
    }
    let count = values.len() as f64;
    let mean = values.iter().copied().sum::<f64>() / count;
    let variance = values.iter().map(|n| (n - mean).powi(2)).sum::<f64>() / count;
    (mean, variance.sqrt())
}

fn round(n: f64) -> f64 {
    let floor = n.floor();
    if n - floor < 0.5 { floor } else { floor + 1.0 }
}

fn one_decimal(n: f64) -> f64 {
    round(n * 10.0) / 10.0
}

fn count_text(n: f64) -> String {
    if n.fract() == 0.0 {
        format!("{n:.0}")
    } else {
        n.to_string()
    }
}

fn fixed_two(value: f64) -> String {
    // ECMAScript toFixed rounds ties upward for the non-negative values in this contract.
    if value == 0.0 {
        return "0.00".to_owned();
    }
    let bits = value.to_bits();
    let exponent = ((bits >> 52) & 0x7ff) as i32 - 1075;
    let mantissa = (u128::from(bits & ((1 << 52) - 1)) | (1 << 52)) * 100;
    let cents = if exponent >= 0 {
        mantissa << exponent
    } else if exponent <= -128 {
        0
    } else {
        let shift = (-exponent) as u32;
        (mantissa + (1u128 << (shift - 1))) >> shift
    };
    format!("{}.{:02}", cents / 100, cents % 100)
}

pub fn forecast(input: &Value) -> Result<Value, &'static str> {
    let metric = string(&input["metric"]);
    if !matches!(
        metric,
        "inquiry_volume" | "booking_demand" | "pipeline_velocity"
    ) || !input["dailySeries"].is_array()
    {
        return Err("Invalid predictive series");
    }
    let minimum = input["minimumRequiredSamples"].as_f64().unwrap_or(7.0);
    let valid: Vec<f64> = array(&input["dailySeries"])
        .iter()
        .filter_map(Value::as_f64)
        .filter(|n| n.is_finite() && *n >= 0.0)
        .collect();
    let length = valid.len();
    if (length as f64) < minimum {
        return Ok(
            json!({"metric": metric, "sufficientData": false, "sampleCount": length,
            "minimumRequiredSamples": minimum, "method": "insufficient_history",
            "caveat": format!("Requires at least {} historical daily observations; only {length} available.", count_text(minimum))}),
        );
    }
    let recent = &valid[length.saturating_sub(7)..];
    let prior = &valid[length.saturating_sub(14)..length.saturating_sub(7)];
    let (mean, stddev) = stats(recent);
    if !mean.is_finite() || mean >= 1e21 || !stddev.is_finite() {
        return Err("Forecast exceeds native numeric range");
    }
    let projection = one_decimal(mean * 7.0);
    let margin = one_decimal(1.28 * stddev * 7.0_f64.sqrt());
    let prior_mean = stats(prior).0;
    let trend = if prior.len() < 3 {
        "flat"
    } else if mean > prior_mean * 1.1 {
        "up"
    } else if mean < prior_mean * 0.9 {
        "down"
    } else {
        "flat"
    };
    Ok(
        json!({"metric": metric, "sufficientData": true, "sampleCount": length, "minimumRequiredSamples": minimum,
        "method": if length >= 14 { "seasonal_weekday" } else { "moving_average_7d" },
        "projectedNext7Days": projection, "lowerBound": one_decimal(projection-margin).max(0.0),
        "upperBound": one_decimal(projection+margin), "trendDirection": trend,
        "caveat": format!("80% empirical band computed from trailing {}-day mean ({}/day) and sample dispersion.", recent.len(), fixed_two(mean))}),
    )
}

pub fn utilization(input: &Value) -> Result<Value, &'static str> {
    let booked = input["bookedSlots"]
        .as_f64()
        .ok_or("Invalid booked count")?;
    let capacity = input["totalCapacitySlots"]
        .as_f64()
        .ok_or("Invalid capacity")?;
    let minimum = input["minimumCapacitySample"].as_f64().unwrap_or(5.0);
    if capacity < minimum || capacity <= 0.0 {
        return Ok(
            json!({"metric": "utilization_pct", "sufficientData": false, "sampleCount": capacity.max(0.0),
            "minimumRequiredSamples": minimum, "method": "insufficient_history",
            "caveat": format!("At least {} scheduled capacity slots are required before forecasting utilization.", count_text(minimum))}),
        );
    }
    let percent = (round(booked / capacity * 1000.0) / 10.0).clamp(0.0, 100.0);
    Ok(
        json!({"metric": "utilization_pct", "sufficientData": true, "sampleCount": capacity,
        "minimumRequiredSamples": minimum, "method": "utilization_ratio", "projectedNext7Days": percent,
        "lowerBound": one_decimal(percent-8.0).max(0.0), "upperBound": one_decimal(percent+8.0).min(100.0),
        "trendDirection": if percent >= 75.0 { "up" } else if percent <= 35.0 { "down" } else { "flat" },
        "caveat": format!("Computed from {} booked slots over {} configured capacity slots.", count_text(booked), count_text(capacity))}),
    )
}
