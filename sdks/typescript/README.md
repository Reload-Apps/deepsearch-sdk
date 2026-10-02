# DeepSearch TypeScript client

Official dependency-free client for https://deepsearch.app. This source targets 0.1.1; verify its registry release before using the new methods with an npm installation.

```ts
import { DeepSearchClient } from "@reloadapp/deepsearch-client";
const client = new DeepSearchClient({ apiKey: process.env.DEEPSEARCH_API_KEY!, timeoutMs: 120_000 });
const result = await client.search({ query: "Ada Lovelace", sandbox: true });
console.log(result.hits, result.metadata.request_id);
```

Methods: `search`, `dossier`, `chat`, `searchCompanies`, `companyDossier`, `reverseImage`, `vin`, and their stream variants. `batch`, `createJob`, `listJobs({cursor,limit})`, `allJobs`, `getJob`, `cancelJob`, `jobResult` and `jobEvents({after,follow})` cover durable execution.

JSON requests retry safely with one idempotency key. Pass `idempotencyKey` to recover across restarts. Streams never restart automatically. Pass `signal`, `timeoutMs`, `maxRetries` and `onResponse` per request; errors retain status, code, raw body, headers and request ID.

`verifyWebhook` verifies raw bytes with a five-minute timestamp window. `mppResearch(input,{paymentFetch})` uses caller-owned payment authorization and never sends an account API key.

Build: `npm run build`. Source and public types are MIT licensed. The contract is generated from the application's runtime operation schemas; do not edit `contract.generated.ts`.

See [complete platform guide](https://deepsearch.app/api/docs), [OpenAPI](https://deepsearch.app/openapi.json) and the source release's `docs/api/developer-foundation.md` for billing, transport and recovery details.

The source mirror includes `examples/quickstart.mjs`, which executes all seven operations in the unmetered sandbox. Package validation runs it against a local fixture server after a clean package installation.

For this source candidate, set `DEEPSEARCH_BASE_URL=http://localhost:3009` when running the example against the development server. Use the deployed URL after rollout.
