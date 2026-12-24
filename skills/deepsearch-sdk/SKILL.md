---
name: deepsearch-sdk
description: Integrate the official DeepSearch TypeScript and Python SDKs (deepsearch-app) for people search, dossiers, company lookups, reverse image search, VIN decoding, address records, and cited web research.
---

# DeepSearch SDK (TypeScript & Python)

Use the official `deepsearch-app` packages to call the DeepSearch REST API (`https://deepsearch.app/api/v1`).

## Installation

- TypeScript / Node.js: `npm install deepsearch-app`
- Python: `pip install deepsearch-app`

## Authentication

- Set `DEEPSEARCH_API_KEY=dsk_…` (create keys at `https://deepsearch.app/api`).
- For autonomous machine-to-machine payments without a pre-provisioned API key, use the Machine Payments Protocol endpoints at `https://deepsearch.app/api/v1/mpp/*`.
- Full registration, OAuth, and revocation guide: `https://deepsearch.app/auth.md`.

## Key practices

- Read `https://deepsearch.app/openapi.json` for exact request and response schemas.
- Send an `Idempotency-Key` header on mutating `POST` requests so retries do not double-bill.
- Poll async jobs returned by dossier, research, or batch endpoints using `GET /api/v1/jobs/{id}`.
- Public web sources only; never use DeepSearch for FCRA-regulated decisions (employment, credit, housing, insurance).
