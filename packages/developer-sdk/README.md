# @starx-flow/sdk

Typed, zero-dependency TypeScript/JavaScript SDK for the **StarX Flow Connect Developer API v1**.

> **Publication note:** Package is built and verified locally. Public npm publication requires verified org namespace ownership and explicit founder authorization.

## Install (Local Pack)
```bash
npm run build
npm pack
```

## Quick Start (Node.js / Server-Side Only)
Never expose workspace API keys or OAuth access tokens in browser bundles!

```ts
import { StarXConnectClient, createIdempotencyKey } from '@starx-flow/sdk';

const client = new StarXConnectClient({
  baseUrl: 'https://starx-flow.runs-on.dev',
  apiKey: process.env.STARX_CONNECT_API_KEY, // placeholder
});

const workspace = await client.getWorkspace();
const lead = await client.createLead(
  { name: 'Clinic Inquiry', source: 'website' },
  createIdempotencyKey('lead')
);
```

## Safe Retry Guarantee
- Idempotent `GET` reads retry on `429` / `502`–`504` with exponential backoff.
- Mutating calls (`POST`/`PATCH`/`DELETE`) are **never** automatically retried; network/5xx errors throw `StarXConnectError` with `outcomeUncertain: true` so callers reconcile via `getExecutionStatus()` using their `Idempotency-Key`.
