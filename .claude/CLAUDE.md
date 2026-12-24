# AGENTS.md

Instructions for AI coding agents working in `Reload-Apps/deepsearch-sdk`.

## Repository layout

- `sdks/typescript` — `@reloadapp/deepsearch-client` (dependency-free TypeScript client for the DeepSearch Developer API)
- `sdks/cli` — `@reloadapp/deepsearch` (command-line client)
- `sdks/python` — `deepsearch-app` (sync and async Python clients)

## Contract & discovery

- OpenAPI 3.1 spec: `https://deepsearch.app/openapi.json`
- REST base URL: `https://deepsearch.app/api/v1`
- MPP agentic payment endpoints: `https://deepsearch.app/api/v1/mpp/*` (`wallets`, `credits`, and per-call lookups/research)
- Hosted MCP server: `https://deepsearch.app/api/mcp`
- Sandbox test key (no account or credits required): `dsk_test_deepsearch_sandbox` (contract at `https://deepsearch.app/api/v1/sandbox`)

## Rules for changes

- Keep TypeScript, CLI, and Python client request/response types aligned with `https://deepsearch.app/openapi.json`.
- Always send `X-DeepSearch-Client: <family>/<version>` on requests, and preserve `Idempotency-Key` retries on JSON operations.
- Keep `mppResearch` / `mpp_research` caller-owned: never attach an account `Authorization: Bearer` header to MPP payment calls.
- Never commit API keys, secrets, or live user data. Use sandbox fixtures for automated tests.

## Commands

```bash
npm install
npm run build
PYTHONPATH=sdks/python python3 -m unittest discover -s sdks/python/tests
```
