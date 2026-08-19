# DeepSearch SDKs

Source for the official [DeepSearch](https://deepsearch.app) client packages —
the people-search API published by RELOAD TECHNOLOGIES - FZCO.

| Package | Registry | Source |
|---|---|---|
| [`@reloadapp/deepsearch`](https://www.npmjs.com/package/@reloadapp/deepsearch) | npm | [`sdks/cli`](./sdks/cli) |
| [`@reloadapp/deepsearch-client`](https://www.npmjs.com/package/@reloadapp/deepsearch-client) | npm | [`sdks/typescript`](./sdks/typescript) |

```bash
npx @reloadapp/deepsearch search "Ada Lovelace" --sandbox
npm install @reloadapp/deepsearch-client
```

- Product: <https://deepsearch.app>
- API overview: <https://deepsearch.app/api>
- API reference: <https://deepsearch.app/api/docs>
- OpenAPI 3.1 spec: <https://deepsearch.app/openapi.json>
- Hosted MCP server: `https://deepsearch.app/api/mcp`

## Build

```bash
npm install
npm run build
```

## About this repository

This repository is the public source of the MIT-licensed client packages. The
DeepSearch application itself is closed-source and lives elsewhere; only the
clients are published here, so that every package on npm has a `repository`
link that actually resolves for the people who install it.

Issues and pull requests against the SDKs are welcome here. For product support
or anything account-related, use <https://deepsearch.app/contact>.

## Deprecated package

`@reloadapp/deepsearch-cli` was an earlier name for the CLI and is no longer
maintained. Install [`@reloadapp/deepsearch`](https://www.npmjs.com/package/@reloadapp/deepsearch)
instead.

## License

MIT — see [LICENSE](./LICENSE).
