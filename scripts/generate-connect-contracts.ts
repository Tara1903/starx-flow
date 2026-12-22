/**
 * StarX Connect V1 — Canonical Contract & OpenAPI 3.1 Generator
 * Emits contracts/connect-v1.openapi.yaml and contracts/connect-tools-manifest.v1.jsonl
 * directly from src/lib/connect/toolCatalog.ts + Zod v4 z.toJSONSchema() (zero drift!).
 */
import fs from 'node:fs';
import path from 'node:path';
import { z } from 'zod';
import { CONNECT_TOOLS } from '../src/lib/connect/toolCatalog';
import { CONNECT_API_VERSION, CONNECT_SCOPES } from '../src/lib/connect/contracts';

const outDir = path.join(process.cwd(), 'contracts');
fs.mkdirSync(outDir, { recursive: true });

// 1. JSONL tool manifest
const jsonlLines = CONNECT_TOOLS.map((t) =>
  JSON.stringify({
    id: t.id,
    title: t.title,
    group: t.group,
    scope: t.scope,
    riskClass: t.riskClass,
    idempotency: t.idempotency,
    availability: t.availability,
    gatewayCapabilityId: t.gatewayCapabilityId ?? null,
    uiResourceUri: t.uiResourceUri ?? null,
    description: t.description,
    inputSchema: z.toJSONSchema(z.object(t.inputShape).strict()),
  })
);
fs.writeFileSync(path.join(outDir, 'connect-tools-manifest.v1.jsonl'), jsonlLines.join('\n') + '\n', 'utf8');

// 2. OpenAPI 3.1 JSON-compatible YAML (valid OpenAPI 3.1.0!)
const pathsObj: Record<string, Record<string, unknown>> = {};
for (const t of CONNECT_TOOLS) {
  if (!t.restPath) continue;
  const method = t.restPath.method.toLowerCase();
  pathsObj[t.restPath.path] = pathsObj[t.restPath.path] || {};
  pathsObj[t.restPath.path][method] = {
    operationId: t.id,
    summary: t.title,
    description: t.description,
    tags: [t.group],
    security: [{ BearerAuth: [t.scope] }],
    ...(method !== 'get'
      ? {
          requestBody: {
            required: false,
            content: {
              'application/json': {
                schema: z.toJSONSchema(z.object(t.inputShape).strict()),
              },
            },
          },
        }
      : {}),
    responses: {
      '200': { description: 'Structured Connect success envelope' },
      '401': { description: 'Missing, invalid, expired, or revoked Bearer credential' },
      '403': { description: 'Insufficient scope, role, or workspace entitlement' },
      '429': { description: 'DB-backed rate limit exceeded' },
      '503': { description: 'Connect Developer REST API disabled' },
    },
  };
}

const openapiDoc = {
  openapi: '3.1.0',
  info: {
    title: 'StarX Flow Connect Developer API',
    version: CONNECT_API_VERSION,
    description:
      'Canonical versioned REST contract generated from StarX Connect toolCatalog.ts. All mutations route through the Unified Tool Gateway.',
  },
  servers: [{ url: 'https://starx-flow.runs-on.dev', description: 'Canonical Production' }],
  components: {
    securitySchemes: {
      BearerAuth: {
        type: 'http',
        scheme: 'bearer',
        description: 'Short-lived OAuth 2.1 access token (sxc_at_...) or workspace-scoped developer key (sxf_dev_...).',
      },
    },
    'x-connect-scopes': [...CONNECT_SCOPES],
  },
  paths: pathsObj,
};

fs.writeFileSync(path.join(outDir, 'connect-v1.openapi.yaml'), JSON.stringify(openapiDoc, null, 2) + '\n', 'utf8');
console.log(`Generated ${CONNECT_TOOLS.length} tools -> contracts/connect-tools-manifest.v1.jsonl & contracts/connect-v1.openapi.yaml`);
