---
name: deepsearch-cli
description: Run DeepSearch people, phone, company, address, VIN, image, and research lookups from the terminal using deepsearch-cli with structured JSON output.
---

# DeepSearch CLI

Use `deepsearch-cli` (`npx deepsearch-cli` or `npm install -g deepsearch-cli`) to run public-web lookups from scripts, CI, or coding agents.

## Setup

1. Create an API key at `https://deepsearch.app/api` and export `DEEPSEARCH_API_KEY`.
2. Verify setup and available commands with `deepsearch --help`.

## Usage tips

- Pass `--json` when calling from an agent or pipeline to get machine-readable structured output.
- Start with a search lookup before requesting a full dossier, and never merge distinct people who share a name.
- Reference docs: `https://deepsearch.app/ai/cli` and `https://deepsearch.app/api/docs`.
