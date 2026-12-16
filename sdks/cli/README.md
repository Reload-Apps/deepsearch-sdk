# DeepSearch CLI

Official command-line client for the [DeepSearch](https://deepsearch.app) Developer
API — the people-search product at **deepsearch.app**, published by RELOAD
TECHNOLOGIES - FZCO. A single self-contained package — no runtime dependencies —
that shares the same scopes, wallet metering, and sandbox behavior as the REST API.

- Product: <https://deepsearch.app>
- API overview: <https://deepsearch.app/api>
- API reference: <https://deepsearch.app/api/docs>
- OpenAPI 3.1 spec: <https://deepsearch.app/openapi.json>
- Hosted MCP server: `https://deepsearch.app/api/mcp`
- MCP configs & plugins: <https://github.com/Reload-Apps/deepsearch-mcp>
- TypeScript SDK: [`@reloadapp/deepsearch-client`](https://www.npmjs.com/package/@reloadapp/deepsearch-client)

```bash
npx @reloadapp/deepsearch search "Ada Lovelace" --sandbox
```

## Install

```bash
npm install -g @reloadapp/deepsearch    # then: deepsearch --help
# or run without installing:
npx @reloadapp/deepsearch --help
```

Requires Node.js ≥ 20.9.

### From source (this monorepo)

```bash
cd sdks && npm install && npm run build
node cli/dist/index.js search "Ada Lovelace" --sandbox
```

## Authentication

The CLI resolves your API key in this order (highest priority first):

1. `--api-key dsk_...`
2. `DEEPSEARCH_API_KEY` environment variable
3. `~/.deepsearch/config.json` (written by `deepsearch login`)

Create a key at <https://deepsearch.app/developers>, then store it once:

```bash
deepsearch login                 # prompts for the key (hidden) and base URL
deepsearch login --api-key dsk_... --base-url https://deepsearch.app
```

The config file is written with `0600` permissions. `deepsearch config get` masks the key.

The base URL resolves the same way (`--base-url` › `DEEPSEARCH_BASE_URL` › config › `https://deepsearch.app`).

## Commands

| Command | Description |
| --- | --- |
| `search <query>` | Find people by `name`, `phone`, `email`, or `username` |
| `dossier <name>` | Build or replay a public-footprint dossier |
| `chat <name> <message...>` | Ask a follow-up question about a person |
| `jobs create <op>` | Queue an async job (`search`, `dossier`, or `chat`) |
| `jobs list` | List recent async jobs |
| `jobs get <id>` | Fetch one job by id |
| `jobs events <id>` | Replay a job's stored SSE event stream |
| `status` | Show developer API availability (no key required) |
| `login` | Save an API key and base URL to config |
| `config <get\|set\|path>` | Inspect or edit stored config |

### Common options

| Flag | Effect |
| --- | --- |
| `--json` | Print the raw JSON envelope instead of formatted output |
| `--sandbox` | Use deterministic, unmetered Ada Lovelace fixtures |
| `--stream` | Stream live SSE events (`search`, `dossier`, `chat`) |
| `--api-key <key>` | Override the API key for one call |
| `--base-url <url>` | Override the API base URL |
| `-h, --help` / `-v, --version` | Help / version |

## Examples

```bash
# Name search, formatted
deepsearch search "Ada Lovelace" --sandbox

# Username search scoped to platforms, raw JSON
deepsearch search ada --type username --platforms linkedin,github --json

# Dossier, streaming progress as it scans
deepsearch dossier "Ada Lovelace" --stream

# Ask a question
deepsearch chat "Ada Lovelace" "Summarize the public sources" --sandbox

# Async job from a payload file, with idempotency
deepsearch jobs create dossier --input @job.json --idempotency-key demo-1
deepsearch jobs get job_123 --json

# Pipe a payload in
echo '{"query":"Grace Hopper","type":"name","format":"json"}' \
  | deepsearch jobs create search --input -

# One-off key without storing anything
DEEPSEARCH_API_KEY=dsk_... deepsearch search "Grace Hopper"
```

## Output & exit codes

- Default output is human-formatted; usage/metering is printed to **stderr** so `--json`-free
  output stays pipe-friendly. Add `--json` for the full typed envelope on **stdout**.
- Exit codes: `0` success, `1` runtime/API error (a `DeepSearchError` prints status, code, and
  request id), `2` usage error (bad flags or missing arguments).

Use `--sandbox` while integrating: it requires a valid scoped key but returns deterministic
fixtures and never consumes usage.

## Not to be confused with

"DeepSearch" is a contested name. This CLI talks to the people-search API at
**deepsearch.app** only. It is unrelated to xAI's DeepSearch research feature and
to the Korean market-data API published on `deepsearch.com`. The `homepage` field
of this package is the check that settles it.

## Foundation source release (0.1.1)

Verify registry publication before expecting these commands from the existing npm release:

```bash
deepsearch companies Northwind --sandbox --json
deepsearch company Northwind --sandbox --json
deepsearch reverse-image https://example.com/photo.jpg --sandbox --json
deepsearch vin 1HGCM82633A004352 --sandbox --json
deepsearch batch --input @operations.json --idempotency-key batch-1 --json
deepsearch jobs list --limit 25 --cursor '<next_cursor>' --json
deepsearch jobs events '<id>' --follow --after '<event-id>' --json
deepsearch jobs cancel '<id>' --json
deepsearch jobs result '<id>' --json
```

Job operation IDs are `search`, `dossier`, `chat`, `entity_search`, `entity_dossier`, `reverse_image` and `vin`. `--timeout` is in seconds. `--idempotency-key` also applies to ordinary JSON operations. Streams never restart automatically. Public sandbox jobs return completed fixtures immediately.
