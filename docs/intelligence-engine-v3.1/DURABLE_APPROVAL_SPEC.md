# Durable action approval specification

Persist a server-validated immutable action snapshot, actor, workspace, policy context, digest, risk and expiry when approval is requested. Protect private payloads, cap storage, and purge payloads on terminal transitions or expiry. Keep lifecycle audit metadata separate from provider and customer data.

On review, bind the selected workspace and recheck both reviewer and original requester eligibility. Revalidate the executor's supported action, schema, entitlement and context. Only an atomic pending-to-approved reservation authorizes dispatch. Rejection, expiry, altered payload, replay and unknown receipt prevent dispatch. Test a new process, concurrent reviewers and failure after provider acceptance.
