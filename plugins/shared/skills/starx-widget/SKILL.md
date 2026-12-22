---
name: starx-widget
description: Integrate the StarX Flow Web Chat Widget safely into a Next.js or HTML website and validate allowed origin policy.
---
Use this skill when a user asks to embed StarX Flow chat/AI receptionist into their website.

1. Call `get_widget_configuration` to retrieve the public `organizationId` and script snippet.
2. Place `<Script src="https://starx-flow.runs-on.dev/widget.js" data-org-id="<ORG_ID>" strategy="lazyOnload" />` in the app layout. NEVER place API keys or OAuth tokens in browser code.
3. Call `validate_widget_installation` with the target production HTTPS origin.
4. If the origin is not allowlisted, instruct the owner to add it under StarX Flow Settings → Widget Origins before deploying.
5. Remind the developer that StarX Connect does not require shell access to their repo; apply edits strictly in their authorized local environment.
