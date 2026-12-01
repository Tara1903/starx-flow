# Product vision and boundaries

## Customer and job

The proposed primary customer is an appointment-driven small service business with a modest team and repeated inbound customer questions: salons, spas, wellness studios and similar operators. Clinics are a possible segment only after the owner determines the regulatory and data-handling scope. The buyer is the owner or manager; daily operators are reception and service staff; the end customer needs a quick, accurate answer and a confirmed appointment.

The job: **turn an inbound inquiry into a correctly owned, human-supervised customer relationship and bookable appointment without losing context**. The owner should know what happened, what it cost, and what needs attention. That is more specific than offering an unrelated CRM, chatbot, marketing suite and point-of-sale system.

## Product contract

1. **One business context.** Every conversation, customer, reservation, automation, usage event and subscription decision belongs to a verified workspace. Multiple workspaces must not leak data or entitlements.
2. **One truthful customer thread.** Supported channels converge into a chronological inbox; staff can see delivery state, assign ownership and intervene. Channel coverage is declared separately, never presented as universally live.
3. **Useful bounded AI.** An owner supplies business knowledge, services, instructions and allowed actions. The assistant answers within those boundaries, discloses uncertainty through a safe handoff, and never invents a successful booking or payment.
4. **A real reservation.** Services, hours, duration and availability produce conflict-safe booking with stored customer identity, staff visibility, modification/cancellation policy and confirmation state.
5. **Closed-loop follow-up.** CRM, consent-aware reminders, tasks and automation use the same customer and appointment record; outcomes and failures are inspectable.
6. **Honest commercial model.** StarX Flow subscription billing, entitlements and usage are distinct from money a tenant collects from its customers.

## Differentiation and restraint

The differentiator is the connected inquiry-to-appointment workflow with accountable AI and human control, not sheer feature count. The broad current surfaces—lead finder, autonomous agent fleet, WhatsApp voice, SMS/voice, POS and generalized business OS—may be valuable later, but each adds provider, reliability or operational burden before the core loop is proven. They remain in the [catalogue](02-COMPLETE-FEATURE-CATALOGUE.md); proposed release placement is in [scope](09-PROPOSED-RELEASE-SCOPE.md).

StarX Flow should show real empty and error states. Demo prompts, simulated channel sends or mocked model responses are development aids and must be labelled as such. Hosted proof is required before a capability is sold as live. [Evidence model](07-PRODUCT-COMPLETION-STATUS.md).

## Product success signal

The first meaningful outcome is one authorized owner completing setup and staff invitation, then one consented test customer sending a real approved-channel message, receiving an AI or staff response, booking an available service, receiving truthful confirmation, and having the owner/staff retrieve the same durable history after reload and mobile sign-in. Measure completion and failure at each step rather than counting screens. [Journey acceptance](04-USER-JOURNEYS.md).
