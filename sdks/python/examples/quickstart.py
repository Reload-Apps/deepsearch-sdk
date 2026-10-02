"""Run after installing deepsearch-app; all seven calls use the free sandbox."""
import os
from deepsearch_app import DeepSearchClient
client = DeepSearchClient(
    os.getenv("DEEPSEARCH_API_KEY", "dsk_test_deepsearch_public"),
    base_url=os.getenv("DEEPSEARCH_BASE_URL", "https://deepsearch.app"),
)
person, company = {"name": "Ada Lovelace"}, {"name": "Northwind"}
results = [
    client.search(query=person["name"], sandbox=True),
    client.dossier(person=person, sandbox=True),
    client.chat(person=person, messages=[{"role": "user", "content": "Summarize the public evidence."}], sandbox=True),
    client.search_companies(query=company["name"], sandbox=True),
    client.company_dossier(company=company, sandbox=True),
    client.reverse_image(image_url="https://example.com/image.jpg", sandbox=True),
    client.vin(vin="1HGCM82633A004352", sandbox=True),
]
for result in results:
    assert result["metadata"] and result["usage"]["credits"] == 0
    print(result["object"], result["metadata"]["request_id"], result["usage"])
