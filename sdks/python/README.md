# DeepSearch Python client

Official client for https://deepsearch.app. Distribution: `deepsearch-app`; import: `deepsearch_app`. This source targets 0.1.1. PyPI publication is pending until registry installation is verified. Build and install the source wheel in the meantime.

```python
from deepsearch_app import DeepSearchClient
client = DeepSearchClient(api_key="dsk_test_deepsearch_public")
print(client.search(query="Ada Lovelace", sandbox=True)["hits"])
print(client.search_companies(query="Northwind", sandbox=True)["companies"])
```

The synchronous dictionary-returning API uses the standard library. Methods cover `search`, `dossier`, `chat`, `search_companies`, `company_dossier`, `reverse_image(image_url=...)`, `vin`, `batch`, `create_job`, `get_job`, `cancel_job`, `list_jobs(limit=...,cursor=...)`, `all_jobs`, `job_result`, `job_events(after=...,follow=True)`, and `stream(operation,input)`.

After publication, `pip install 'deepsearch-app[async]'` adds HTTPX for `AsyncDeepSearchClient`. A source install is `pip install './sdks/python[async]'`.

```python
from deepsearch_app import AsyncDeepSearchClient
async def example():
    async with AsyncDeepSearchClient("dsk_test_deepsearch_public") as client:
        result = await client.vin(vin="1HGCM82633A004352", sandbox=True)
        print(result["vehicle"])
```

Client options include `timeout` and `max_retries`. Per-request transport options include `idempotency_key`, `request_id`, `timeout`, `max_retries` and `on_response`. JSON retries keep one key; streams never restart automatically. Errors retain HTTP status, code, headers, request ID and raw body. `verify_webhook` accepts raw bytes; `mpp_research` accepts a caller-owned payment transport and does not send an API key.

See [API docs](https://deepsearch.app/api/docs) and [OpenAPI](https://deepsearch.app/openapi.json). MIT licensed.

The source mirror includes `examples/quickstart.py`, which executes all seven operations in the unmetered sandbox. Package validation runs it against a local fixture server after a clean package installation.

For this source candidate, set `DEEPSEARCH_BASE_URL=http://localhost:3009` when running the example against the development server. Use the deployed URL after rollout.
