#!/usr/bin/env node
import { parseArgs } from "node:util";
import { readFileSync } from "node:fs";
import { createInterface } from "node:readline/promises";
import { stdin, stdout } from "node:process";
import { DeepSearchClient, DeepSearchError, type CreateJobRequest, type DeepSearchRequestOptions, type BatchItem } from "@reloadapp/deepsearch-client";
import {
  configPath,
  MissingApiKeyError,
  readConfig,
  resolveAuth,
  resolveBaseUrl,
  writeConfig,
  type AuthOverrides,
  type CliConfig,
} from "./config.ts";
import {
  c,
  printJson,
  renderChat,
  renderDossier,
  renderEvent,
  renderHits,
  renderUsage,
} from "./render.ts";

const interruptController = new AbortController();
process.once("SIGINT", () => interruptController.abort(new Error("Interrupted.")));
const VERSION = readPackageVersion();

const HELP = `${c.bold("deepsearch")} — command-line client for the DeepSearch Developer API

${c.bold("Usage")}
  deepsearch <command> [arguments] [options]

${c.bold("Commands")}
  search <query>              Find people by name, phone, email, or username
  dossier <name>              Build or replay a public-footprint dossier
  chat <name> <message...>    Ask a question about a person
  companies <query>          Search companies
  company <name>             Build a company dossier
  reverse-image <url>        Find public image appearances
  vin <vin>                  Decode a vehicle VIN
  batch --input <json>       Run up to ten operations
  jobs create <op>           Queue any of the seven operations
  jobs list                   List recent async jobs
  jobs get <id>               Fetch one job by id
  jobs events <id>            Replay progress (--follow, --after <event-id>)
  jobs cancel <id>            Cancel a queued or running job
  jobs result <id>            Get a completed result
  status                      Show developer API availability
  login                       Save an API key (and base URL) to config
  config <get|set|path>       Inspect or edit stored config
  help [command]              Show help

${c.bold("Common options")}
  --json                Print the raw JSON envelope instead of formatted output
  --sandbox             Use deterministic, unmetered Ada Lovelace fixtures
  --stream              Stream SSE events for any lookup
  --api-key <key>       Override the API key for this call
  --base-url <url>      Override the API base URL (default https://deepsearch.app)
  -h, --help            Show help
  -v, --version         Show version

${c.bold("Search options")}
  -t, --type <type>     name | phone | email | username   (default: name)
  --platforms <a,b>     Comma-separated platform focus for username searches

${c.bold("Dossier options")}
  --person <json>       Full PersonHit JSON (defaults to { name })
  --refresh             Bypass the dossier cache and run a fresh scan

${c.bold("Chat options")}
  --context <text>      Extra context to ground the answer
  --direct              Answer directly without an extra research pass

${c.bold("Job options")}
  --input <json|@file|-> Job input payload (file path or - for stdin)
  --idempotency-key <k>  Protect requests against duplicates
  --metadata <json>      Arbitrary metadata to attach to the job

${c.bold("Examples")}
  deepsearch search "Ada Lovelace" --sandbox
  deepsearch search ada --type username --platforms linkedin,github
  deepsearch dossier "Ada Lovelace" --sandbox --refresh
  deepsearch chat "Ada Lovelace" "Summarize the public sources" --sandbox
  deepsearch jobs create dossier --input @job.json --idempotency-key demo-1
  DEEPSEARCH_API_KEY=dsk_... deepsearch search "Grace Hopper"

Create an API key at https://deepsearch.app/developers
`;

interface Parsed {
  values: Record<string, unknown>;
  positionals: string[];
}

async function main(argv: string[]): Promise<number> {
  let parsed: Parsed;
  try {
    parsed = parseArgs({
      args: argv,
      allowPositionals: true,
      strict: true,
      options: {
        json: { type: "boolean" },
        sandbox: { type: "boolean" },
        stream: { type: "boolean" },
        help: { type: "boolean", short: "h" },
        version: { type: "boolean", short: "v" },
        "api-key": { type: "string" },
        "base-url": { type: "string" },
        type: { type: "string", short: "t" },
        platforms: { type: "string" },
        refresh: { type: "boolean" },
        person: { type: "string" },
        context: { type: "string" },
        direct: { type: "boolean" },
        input: { type: "string" },
        "idempotency-key": { type: "string" },
        metadata: { type: "string" },
        timeout: { type: "string" },
        limit: { type: "string" },
        cursor: { type: "string" },
        follow: { type: "boolean" },
        after: { type: "string" },
        company: { type: "string" },
      },
    }) as Parsed;
  } catch (error) {
    process.stderr.write(`${c.red("error")} ${(error as Error).message}\n`);
    return 2;
  }

  const { values, positionals } = parsed;
  const command = positionals[0];

  if (values.version) {
    stdout.write(`${VERSION}\n`);
    return 0;
  }
  if (values.help || !command || command === "help") {
    stdout.write(`${HELP}\n`);
    return 0;
  }

  const overrides: AuthOverrides = {
    apiKey: values["api-key"] as string | undefined,
    baseUrl: values["base-url"] as string | undefined,
  };
  const asJson = values.json === true;
  const sandbox = values.sandbox === true;
  const stream = values.stream === true;

  switch (command) {
    case "search":
      return runSearch(positionals.slice(1), values, overrides, { asJson, sandbox, stream });
    case "dossier":
      return runDossier(positionals.slice(1), values, overrides, { asJson, sandbox, stream });
    case "chat":
      return runChat(positionals.slice(1), values, overrides, { asJson, sandbox, stream });
    case "companies": case "company": case "reverse-image": case "vin": case "batch":
      return runExtended(command,positionals.slice(1),values,overrides,{asJson,sandbox,stream});
    case "jobs":
      return runJobs(positionals.slice(1), values, overrides, { asJson, sandbox });
    case "status":
      return runStatus(overrides, asJson);
    case "login":
      return runLogin(overrides);
    case "config":
      return runConfig(positionals.slice(1));
    default:
      process.stderr.write(`${c.red("error")} unknown command "${command}". Run "deepsearch help".\n`);
      return 2;
  }
}

interface RunFlags {
  asJson: boolean;
  sandbox: boolean;
  stream?: boolean;
}

function makeClient(overrides: AuthOverrides, values: Record<string, unknown> = {}): DeepSearchClient {
  const { apiKey, baseUrl } = resolveAuth(overrides);
  const timeoutMs=values.timeout===undefined?undefined:Number(values.timeout)*1000;
  if(timeoutMs!==undefined && (!Number.isFinite(timeoutMs)||timeoutMs<=0))throw new Error("--timeout must be a positive number of seconds");
  return new DeepSearchClient({ apiKey, baseUrl, timeoutMs });
}

async function runSearch(
  args: string[],
  values: Record<string, unknown>,
  overrides: AuthOverrides,
  flags: RunFlags,
): Promise<number> {
  const query = args.join(" ").trim();
  if (!query) {
    process.stderr.write(`${c.red("error")} a search query is required.\n`);
    return 2;
  }
  const type = (values.type as string | undefined) ?? "name";
  const platformsRaw = values.platforms as string | undefined;
  const platforms = platformsRaw
    ? platformsRaw.split(",").map((p) => p.trim()).filter(Boolean)
    : undefined;

  const client = makeClient(overrides,values);
  const input = { query, type: type as "name" | "phone" | "email" | "username", platforms };

  if (flags.stream) {
    for await (const event of client.searchStream(input, requestOptions(values,flags))) {
      renderEvent(event);
    }
    return 0;
  }

  const result = await client.search(input, requestOptions(values,flags));
  if (flags.asJson) {
    printJson(result);
  } else {
    renderHits(result.hits);
    renderUsage(result.usage);
  }
  return 0;
}

async function runDossier(
  args: string[],
  values: Record<string, unknown>,
  overrides: AuthOverrides,
  flags: RunFlags,
): Promise<number> {
  const person = resolvePerson(args.join(" ").trim(), values.person as string | undefined);
  if (!person) {
    process.stderr.write(`${c.red("error")} a person name or --person JSON is required.\n`);
    return 2;
  }
  const refresh = values.refresh === true;
  const client = makeClient(overrides,values);
  const input = { person, refresh };

  if (flags.stream) {
    for await (const event of client.dossierStream(input, requestOptions(values,flags))) {
      renderEvent(event);
    }
    return 0;
  }

  const result = await client.dossier(input, requestOptions(values,flags));
  if (flags.asJson) {
    printJson(result);
  } else {
    renderDossier(result.dossier);
    renderUsage({ ...result.usage, cached: result.cached });
  }
  return 0;
}

async function runChat(
  args: string[],
  values: Record<string, unknown>,
  overrides: AuthOverrides,
  flags: RunFlags,
): Promise<number> {
  const [name, ...rest] = args;
  const message = rest.join(" ").trim();
  if (!name || !message) {
    process.stderr.write(`${c.red("error")} usage: deepsearch chat "<name>" "<message>"\n`);
    return 2;
  }
  const client = makeClient(overrides,values);
  const input = {
    person: { name },
    messages: [{ role: "user" as const, content: message }],
    context: values.context as string | undefined,
    direct: values.direct === true,
  };

  if (flags.stream) {
    for await (const event of client.chatStream(input, requestOptions(values,flags))) {
      renderEvent(event);
    }
    stdout.write("\n");
    return 0;
  }

  const result = await client.chat(input, requestOptions(values,flags));
  if (flags.asJson) {
    printJson(result);
  } else {
    renderChat(result.answer, result.related_questions ?? []);
    renderUsage(result.usage);
  }
  return 0;
}

async function runJobs(
  args: string[],
  values: Record<string, unknown>,
  overrides: AuthOverrides,
  flags: RunFlags,
): Promise<number> {
  const sub = args[0];
  const client = makeClient(overrides,values);

  switch (sub) {
    case "create": {
      const operation = args[1];
      if (!["search","dossier","chat","entity_search","entity_dossier","reverse_image","vin"].includes(operation ?? "")) {
        process.stderr.write(`${c.red("error")} usage: deepsearch jobs create <search|dossier|chat> --input <json>\n`);
        return 2;
      }
      const input = await readPayload(values.input as string | undefined);
      if (input === undefined) {
        process.stderr.write(`${c.red("error")} --input <json|@file|-> is required for jobs create.\n`);
        return 2;
      }
      const metadataRaw = values.metadata as string | undefined;
      const metadata = metadataRaw ? (JSON.parse(metadataRaw) as Record<string, unknown>) : undefined;
      const { job } = await client.createJob(
        { operation, input, sandbox: flags.sandbox, metadata } as CreateJobRequest,
        requestOptions(values,flags),
      );
      if (flags.asJson) printJson(job);
      else printJobSummary(job);
      return 0;
    }
    case "list": {
      const page = await client.listJobs({ ...requestOptions(values,flags), cursor: values.cursor as string | undefined, limit: values.limit === undefined ? undefined : Number(values.limit) });
      const { jobs } = page;
      if (flags.asJson) {
        printJson(page);
      } else if (jobs.length === 0) {
        stdout.write(`${c.dim("No jobs yet.")}\n`);
      } else {
        for (const job of jobs) printJobSummary(job);
      }
      return 0;
    }
    case "get": {
      const id = args[1];
      if (!id) {
        process.stderr.write(`${c.red("error")} usage: deepsearch jobs get <id>\n`);
        return 2;
      }
      const { job } = await client.getJob(id,requestOptions(values,flags));
      if (flags.asJson) printJson(job);
      else printJobSummary(job);
      return 0;
    }
    case "cancel": case "result": {
      if(!args[1])throw new Error("A job id is required");
      printJson(sub === "cancel" ? await client.cancelJob(args[1],requestOptions(values,flags)) : await client.jobResult(args[1],requestOptions(values,flags)));
      return 0;
    }
    case "events": {
      const id = args[1];
      if (!id) {
        process.stderr.write(`${c.red("error")} usage: deepsearch jobs events <id>\n`);
        return 2;
      }
      for await (const event of client.jobEvents(id,{...requestOptions(values,flags),follow:values.follow===true,after:values.after as string|undefined})) {
        if (flags.asJson) printJson(event);
        else renderEvent(event);
      }
      return 0;
    }
    default:
      process.stderr.write(`${c.red("error")} usage: deepsearch jobs <create|list|get|events>\n`);
      return 2;
  }
}

async function runStatus(overrides: AuthOverrides, asJson: boolean): Promise<number> {
  const baseUrl = resolveBaseUrl(overrides);
  const res = await fetch(`${baseUrl}/api/developer/status`);
  const body = (await res.json()) as Record<string, unknown>;
  if (asJson) {
    printJson(body);
    return res.ok ? 0 : 1;
  }
  const enabled = body.enabled === true;
  const str = (v: unknown): string | undefined => (typeof v === "string" && v ? v : undefined);
  const mcpUrl =
    str(body.mcp) ?? (body.mcp && typeof body.mcp === "object" ? str((body.mcp as Record<string, unknown>).url) : undefined);

  stdout.write(`${c.bold("DeepSearch Developer API")}\n`);
  stdout.write(`  endpoint    ${baseUrl}\n`);
  stdout.write(`  enabled     ${enabled ? c.green("yes") : c.red("no")}\n`);
  if (str(body.status)) stdout.write(`  status      ${body.status}\n`);
  if (str(body.base_url)) stdout.write(`  v1 base     ${body.base_url}\n`);
  if (mcpUrl) stdout.write(`  mcp         ${mcpUrl}\n`);
  if (str(body.openapi_url)) stdout.write(`  openapi     ${body.openapi_url}\n`);
  if (str(body.docs_url)) stdout.write(`  docs        ${body.docs_url}\n`);

  const features = Array.isArray(body.features) ? body.features : [];
  if (features.length > 0) {
    stdout.write(`  features    ${features
      .map((f) => (f && typeof f === "object" ? str((f as Record<string, unknown>).label) : str(f)))
      .filter(Boolean)
      .join(", ")}\n`);
  }
  return res.ok && enabled ? 0 : 1;
}

async function runLogin(overrides: AuthOverrides): Promise<number> {
  const config = readConfig();
  const apiKey =
    overrides.apiKey ?? (await prompt("DeepSearch API key (dsk_...): ", { secret: true }));
  if (!apiKey) {
    process.stderr.write(`${c.red("error")} no API key provided.\n`);
    return 2;
  }
  const baseUrl =
    overrides.baseUrl ?? config.baseUrl ?? (await prompt("Base URL [https://deepsearch.app]: "));

  const next = { ...config, apiKey: apiKey.trim() };
  if (baseUrl && baseUrl.trim()) next.baseUrl = baseUrl.trim().replace(/\/$/, "");
  writeConfig(next);
  stdout.write(`${c.green("✓")} Saved credentials to ${configPath()}\n`);
  return 0;
}

function runConfig(args: string[]): number {
  const sub = args[0];
  const config = readConfig();
  switch (sub) {
    case "path":
      stdout.write(`${configPath()}\n`);
      return 0;
    case "get": {
      const key = args[1];
      if (!key) {
        printJson(redact(config));
        return 0;
      }
      const value = (config as Record<string, unknown>)[key];
      stdout.write(`${value === undefined ? "" : key === "apiKey" ? maskKey(String(value)) : String(value)}\n`);
      return 0;
    }
    case "set": {
      const key = args[1];
      const value = args[2];
      if (!key || value === undefined) {
        process.stderr.write(`${c.red("error")} usage: deepsearch config set <apiKey|baseUrl> <value>\n`);
        return 2;
      }
      writeConfig({ ...config, [key]: value });
      stdout.write(`${c.green("✓")} ${key} updated in ${configPath()}\n`);
      return 0;
    }
    default:
      process.stderr.write(`${c.red("error")} usage: deepsearch config <get|set|path>\n`);
      return 2;
  }
}

// ── helpers ──────────────────────────────────────────────────────────────────

function resolvePerson(name: string, personJson?: string): (Record<string, unknown> & { name: string }) | null {
  if (personJson) {
    const parsed = JSON.parse(personJson) as Record<string, unknown>;
    if (typeof parsed.name !== "string") throw new Error('--person JSON must include a "name" string.');
    return parsed as Record<string, unknown> & { name: string };
  }
  if (!name) return null;
  return { name };
}

async function readPayload(spec?: string): Promise<unknown> {
  if (spec === undefined) return undefined;
  let text = spec;
  if (spec === "-") {
    text = await readStdin();
  } else if (spec.startsWith("@")) {
    text = readFileSync(spec.slice(1), "utf8");
  }
  return JSON.parse(text);
}

function readStdin(): Promise<string> {
  return new Promise((resolve, reject) => {
    let data = "";
    stdin.setEncoding("utf8");
    stdin.on("data", (chunk) => (data += chunk));
    stdin.on("end", () => resolve(data));
    stdin.on("error", reject);
  });
}

async function prompt(question: string, opts: { secret?: boolean } = {}): Promise<string> {
  if (opts.secret && stdin.isTTY) {
    return readSecret(question);
  }
  const rl = createInterface({ input: stdin, output: stdout });
  try {
    return (await rl.question(question)).trim();
  } finally {
    rl.close();
  }
}

function readSecret(question: string): Promise<string> {
  return new Promise((resolve) => {
    stdout.write(question);
    stdin.setRawMode?.(true);
    stdin.resume();
    stdin.setEncoding("utf8");
    let value = "";
    const onData = (char: string) => {
      for (const ch of char) {
        const code = ch.charCodeAt(0);
        if (code === 10 || code === 13 || code === 4) {
          // Enter / Ctrl-D: submit
          stdin.setRawMode?.(false);
          stdin.pause();
          stdin.removeListener("data", onData);
          stdout.write("\n");
          resolve(value);
          return;
        }
        if (code === 3) {
          // Ctrl-C: abort
          stdin.setRawMode?.(false);
          stdout.write("\n");
          process.exit(130);
        } else if (code === 127 || code === 8) {
          // Backspace / Delete
          value = value.slice(0, -1);
        } else if (code >= 32) {
          value += ch;
        }
      }
    };
    stdin.on("data", onData);
  });
}

function printJobSummary(job: {
  id: string;
  status: string;
  operation: string;
  created_at?: string;
  error?: string | null;
}): void {
  const color =
    job.status === "succeeded" ? c.green : job.status === "failed" ? c.red : c.yellow;
  stdout.write(`${color(job.status.padEnd(9))} ${c.bold(job.operation.padEnd(8))} ${c.dim(job.id)}\n`);
  if (job.error) stdout.write(`  ${c.red(job.error)}\n`);
}

function redact(config: CliConfig): Record<string, unknown> {
  const copy: Record<string, unknown> = { ...config };
  if (typeof copy.apiKey === "string") copy.apiKey = maskKey(copy.apiKey);
  return copy;
}

function maskKey(key: string): string {
  if (key.length <= 8) return "••••";
  return `${key.slice(0, 6)}…${key.slice(-4)}`;
}

function readPackageVersion(): string {
  try {
    const url = new URL("../package.json", import.meta.url);
    const pkg = JSON.parse(readFileSync(url, "utf8")) as { version?: string };
    return pkg.version ?? "0.0.0";
  } catch {
    return "0.0.0";
  }
}

// ── entry ────────────────────────────────────────────────────────────────────

main(process.argv.slice(2))
  .then((code) => process.exit(code))
  .catch((error: unknown) => {
    if (interruptController.signal.aborted) { process.stderr.write("Interrupted.\n"); process.exit(130); }
    if (error instanceof MissingApiKeyError) {
      process.stderr.write(`${error.message}\n`);
      process.exit(1);
    }
    if (error instanceof DeepSearchError) {
      const code = error.code ? ` (${error.code})` : "";
      process.stderr.write(`${c.red(`error ${error.status}`)}${code} ${error.message}\n`);
      if (error.requestId) process.stderr.write(`${c.dim(`request id: ${error.requestId}`)}\n`);
      process.exit(1);
    }
    process.stderr.write(`${c.red("error")} ${(error as Error).message ?? String(error)}\n`);
    process.exit(1);
  });

function requestOptions(values: Record<string,unknown>, flags: RunFlags): DeepSearchRequestOptions {
  return { signal: interruptController.signal, sandbox: flags.sandbox,idempotencyKey:values["idempotency-key"] as string|undefined };
}
async function runExtended(command: string,args: string[],values: Record<string,unknown>,overrides: AuthOverrides,flags: RunFlags): Promise<number> {
  const client=makeClient(overrides,values),options=requestOptions(values,flags);
  if(command==="batch") { const input=await readPayload(values.input as string|undefined); if(!Array.isArray(input))throw new Error("--input must contain an array of batch operations"); printJson(await client.batch(input as BatchItem[],options));return 0; }
  const text=args.join(" ").trim(); if(!text)throw new Error("A query, name, image URL or VIN is required");
  if(flags.stream) {
    const events=command==="companies"?client.companySearchStream({query:text},options):command==="company"?client.companyDossierStream({company:{name:text},refresh:values.refresh===true},options):command==="reverse-image"?client.reverseImageStream({imageUrl:text},options):client.vinStream({vin:text,refresh:values.refresh===true},options);
    for await(const event of events) { if(flags.asJson)printJson(event);else renderEvent(event); }
  } else {
    const result=command==="companies"?await client.searchCompanies({query:text},options):command==="company"?await client.companyDossier({company:{name:text},refresh:values.refresh===true},options):command==="reverse-image"?await client.reverseImage({imageUrl:text},options):await client.vin({vin:text,refresh:values.refresh===true},options);
    printJson(result);
  }
  return 0;
}
