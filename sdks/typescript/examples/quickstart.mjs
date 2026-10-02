import { DeepSearchClient } from '@reloadapp/deepsearch-client';
const client = new DeepSearchClient({
  apiKey: process.env.DEEPSEARCH_API_KEY ?? 'dsk_test_deepsearch_public',
  baseUrl: process.env.DEEPSEARCH_BASE_URL ?? 'https://deepsearch.app',
});
const person = { name: 'Ada Lovelace' }, company = { name: 'Northwind' };
const calls = [
  ['people', () => client.search({ query: person.name, sandbox: true })],
  ['person dossier', () => client.dossier({ person, sandbox: true })],
  ['person chat', () => client.chat({ person, messages: [{ role: 'user', content: 'Summarize the public evidence.' }], sandbox: true })],
  ['companies', () => client.searchCompanies({ query: company.name, sandbox: true })],
  ['company dossier', () => client.companyDossier({ company, sandbox: true })],
  ['image appearances', () => client.reverseImage({ imageUrl: 'https://example.com/image.jpg', sandbox: true })],
  ['vehicle', () => client.vin({ vin: '1HGCM82633A004352', sandbox: true })],
];
for (const [name, call] of calls) {
  const result = await call();
  if (!result.metadata || result.usage.credits !== 0) throw new Error(`Invalid sandbox result: ${name}`);
  console.log(name, result.metadata.request_id, result.usage);
}
