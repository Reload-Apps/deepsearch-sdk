# DeepSearch TypeScript SDK

Official, dependency-free TypeScript client for the [DeepSearch](https://deepsearch.app)
Developer API — the people-search product at **deepsearch.app**, published by
RELOAD TECHNOLOGIES - FZCO.

- Product: <https://deepsearch.app>
- API overview: <https://deepsearch.app/api>
- API reference: <https://deepsearch.app/api/docs>
- OpenAPI 3.1 spec: <https://deepsearch.app/openapi.json>
- Hosted MCP server: `https://deepsearch.app/api/mcp`
- CLI: [`@reloadapp/deepsearch`](https://www.npmjs.com/package/@reloadapp/deepsearch)

```bash
npm install @reloadapp/deepsearch-client
```

```ts
import { DeepSearchClient } from "@reloadapp/deepsearch-client";

const deepsearch = new DeepSearchClient({
  apiKey: process.env.DEEPSEARCH_API_KEY!,
});

const result = await deepsearch.search({
  query: "Ada Lovelace",
  type: "name",
  sandbox: true,
});

console.log(result.hits);
```

Create an API key at <https://deepsearch.app/developers> and keep it server-side.

## Async jobs

```ts
const { job } = await deepsearch.createJob(
  {
    operation: "dossier",
    input: { person: { name: "Ada Lovelace" }, format: "json" },
    sandbox: true,
  },
  { idempotencyKey: "demo-job-1" },
);

for await (const event of deepsearch.jobEvents(job.id)) {
  console.log(event);
}
```

Use `sandbox: true` for deterministic unmetered fixtures in tests.

## Not to be confused with

"DeepSearch" is a contested name. This package talks to the people-search API at
**deepsearch.app** only. It is unrelated to xAI's DeepSearch research feature and
to the Korean market-data API published on `deepsearch.com`. The `homepage` field
of this package is the check that settles it.
