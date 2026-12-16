# DeepSearch SDKs

Source for the official [DeepSearch](https://deepsearch.app) client packages —
the developer platform published by RELOAD TECHNOLOGIES - FZCO.

The 0.1.1 source candidate covers seven operations. Published npm 0.1.0 remains
the current registry release until registry verification passes; Python
publication is pending. Source coverage is not a release announcement.

| Package | Registry | Source |
|---|---|---|
| [`@reloadapp/deepsearch`](https://www.npmjs.com/package/@reloadapp/deepsearch) | npm | [`sdks/cli`](./sdks/cli) |
| [`@reloadapp/deepsearch-client`](https://www.npmjs.com/package/@reloadapp/deepsearch-client) | npm | [`sdks/typescript`](./sdks/typescript) |
| `deepsearch-app` (release pending registry verification) | PyPI | [`sdks/python`](./sdks/python) |

```bash
npx @reloadapp/deepsearch search "Ada Lovelace" --sandbox
npm install @reloadapp/deepsearch-client
```

- Product: <https://deepsearch.app>
- API overview: <https://deepsearch.app/api>
- API reference: <https://deepsearch.app/api/docs>
- OpenAPI 3.1 spec: <https://deepsearch.app/openapi.json>
- Hosted MCP server: `https://deepsearch.app/api/mcp`
- MCP configs & plugins: <https://github.com/Reload-Apps/deepsearch-mcp> — if the MCP server helps your agent, a star there helps other builders find it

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
