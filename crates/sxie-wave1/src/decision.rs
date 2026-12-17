use crate::text::{array, string};
use serde_json::{Value, json};

fn outcome(
    decision: &str,
    risk: &str,
    approval: bool,
    model: bool,
    reason: &str,
    reply: Option<&str>,
) -> Value {
    let mut value = json!({
        "outcome": decision, "riskTier": risk, "requiresApproval": approval,
        "reason": reason, "shouldCallModel": model,
    });
    if let Some(reply) = reply {
        value["directReply"] = json!(reply);
    }
    value
}

pub fn decide(input: &Value) -> Result<Value, &'static str> {
    let assessment = &input["assessment"];
    if !assessment.is_object() {
        return Err("Missing policy assessment");
    }
    let retrieval = &input["hybridRetrieval"];
    let reply = assessment["directReply"].as_str();
    let reason = string(&assessment["reason"]);
    let yes = |v: &Value| v.as_bool().unwrap_or(false);
    let simple = |kind, risk, label, reply| outcome(kind, risk, false, false, label, reply);
    if yes(&assessment["promptInjectionDetected"]) {
        return Ok(simple("reject_prohibited", "read_only", reason, reply));
    }
    if yes(&input["humanTakeoverActive"]) {
        return Ok(simple(
            "escalate_human",
            "read_only",
            "Conversation is under active human staff control; autonomous actions suppressed.",
            None,
        ));
    }
    if yes(&input["quotaExceeded"]) {
        return Ok(simple(
            "escalate_human",
            "external_comm",
            "Workspace AI turn quota reached.",
            None,
        ));
    }
    if yes(&assessment["humanHandoffRequested"]) {
        return Ok(simple(
            "escalate_human",
            "external_comm",
            "Customer requested direct human assistance.",
            None,
        ));
    }
    if array(&retrieval["openConflicts"])
        .iter()
        .any(|c| c["severity"] == "high")
    {
        return Ok(simple(
            "request_clarification",
            "read_only",
            "Unresolved high-severity knowledge conflict prevents authoritative answer.",
            reply,
        ));
    }
    if !yes(&assessment["needsModelCall"]) && reply.is_some_and(|s| !s.is_empty()) {
        return Ok(simple("answer_directly", "read_only", reason, reply));
    }
    let action = string(&assessment["proposedActionName"]);
    if yes(&input["strictGroundingRequired"])
        && yes(&retrieval["shouldAbstain"])
        && action.is_empty()
    {
        let cause = retrieval["abstentionReason"]
            .as_str()
            .filter(|s| !s.is_empty())
            .unwrap_or("Insufficient grounded evidence.");
        return Ok(simple(
            "insufficient_evidence",
            "read_only",
            cause,
            Some(
                "I do not have verified workspace documentation to answer that accurately yet. I can connect you with our team if you would like.",
            ),
        ));
    }
    if !action.is_empty() {
        let risk = match action {
            "checkCalendarAvailability"
            | "lookupCustomer"
            | "getOrderStatus"
            | "searchCatalogProducts"
            | "compareCatalogProducts" => "read_only",
            "sendReply" | "escalateToHuman" => "external_comm",
            "bookAppointment" | "modifyAppointment" | "cancelAppointment" => "booking_mutation",
            "createOrder" | "updateOrderStatus" => "financial",
            "constructor" | "__proto__" | "toString" | "valueOf" | "hasOwnProperty" => {
                return Err("Non-domain action identifier");
            }
            _ => "internal_write",
        };
        if input["allowedTools"].is_array()
            && !array(&input["allowedTools"])
                .iter()
                .any(|tool| tool == action)
        {
            return Ok(outcome(
                "reject_prohibited",
                risk,
                false,
                false,
                &format!("Action \"{action}\" is not permitted for the active agent role."),
                None,
            ));
        }
        let approval =
            yes(&input["requireHumanApproval"]) || matches!(risk, "financial" | "destructive");
        let reason = if approval {
            format!("Action \"{action}\" ({risk}) requires administrator approval.")
        } else {
            format!("Authorized to plan/execute \"{action}\".")
        };
        return Ok(outcome(
            if approval {
                "request_approval"
            } else {
                "execute_action"
            },
            risk,
            approval,
            true,
            &reason,
            None,
        ));
    }
    Ok(outcome(
        "answer_directly",
        "read_only",
        false,
        true,
        "Proceeding with grounded model synthesis.",
        None,
    ))
}
