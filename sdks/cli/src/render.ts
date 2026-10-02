const useColor =
  process.env.NO_COLOR === undefined && process.env.TERM !== "dumb" && process.stdout.isTTY === true;

function paint(code: number, text: string): string {
  return useColor ? `\x1b[${code}m${text}\x1b[0m` : text;
}

export const c = {
  bold: (t: string) => paint(1, t),
  dim: (t: string) => paint(2, t),
  red: (t: string) => paint(31, t),
  green: (t: string) => paint(32, t),
  yellow: (t: string) => paint(33, t),
  blue: (t: string) => paint(34, t),
  cyan: (t: string) => paint(36, t),
};

export function printJson(value: unknown): void {
  process.stdout.write(`${JSON.stringify(value, null, 2)}\n`);
}

function asString(value: unknown): string | undefined {
  return typeof value === "string" && value.length > 0 ? value : undefined;
}

function asNumber(value: unknown): number | undefined {
  return typeof value === "number" && Number.isFinite(value) ? value : undefined;
}

export function renderHits(hits: Record<string, unknown>[]): void {
  if (hits.length === 0) {
    process.stdout.write(`${c.dim("No matches found.")}\n`);
    return;
  }
  hits.forEach((hit, index) => {
    const name = asString(hit.name) ?? asString(hit.id) ?? "(unnamed)";
    const confidence = asNumber(hit.confidence);
    const id = asString(hit.id);
    const tags = Array.isArray(hit.tags) ? hit.tags.filter((t): t is string => typeof t === "string") : [];
    const headline = asString(hit.headline) ?? asString(hit.title) ?? asString(hit.summary);

    const conf = confidence !== undefined ? c.dim(`  ${confidence}% confidence`) : "";
    process.stdout.write(`${c.bold(`${index + 1}. ${name}`)}${conf}\n`);
    if (headline) process.stdout.write(`   ${headline}\n`);
    if (tags.length > 0) process.stdout.write(`   ${c.cyan(tags.join(" · "))}\n`);
    if (id) process.stdout.write(`   ${c.dim(`id: ${id}`)}\n`);
    process.stdout.write("\n");
  });
}

export function renderDossier(dossier: {
  summary: string;
  sections: Record<string, unknown>;
  sources: Record<string, unknown>[];
}): void {
  if (dossier.summary) {
    process.stdout.write(`${c.bold("Summary")}\n${dossier.summary}\n\n`);
  }

  const sectionEntries = Object.entries(dossier.sections ?? {});
  for (const [key, value] of sectionEntries) {
    process.stdout.write(`${c.bold(titleCase(key))}\n`);
    process.stdout.write(`${renderSectionValue(value)}\n\n`);
  }

  const sources = dossier.sources ?? [];
  if (sources.length > 0) {
    process.stdout.write(`${c.bold(`Sources (${sources.length})`)}\n`);
    for (const source of sources) {
      const label = asString(source.title) ?? asString(source.name) ?? asString(source.label) ?? "source";
      const url = asString(source.url) ?? asString(source.href);
      process.stdout.write(`  • ${label}${url ? c.dim(`  ${url}`) : ""}\n`);
    }
    process.stdout.write("\n");
  }
}

export function renderChat(answer: string, related: string[]): void {
  process.stdout.write(`${answer}\n`);
  if (related.length > 0) {
    process.stdout.write(`\n${c.bold("Related questions")}\n`);
    for (const q of related) process.stdout.write(`  • ${q}\n`);
  }
}

export function renderUsage(usage: {
  metered?: boolean;
  percentageCharged?: number;
  remainingPercent?: number;
  resetAt?: string;
  source?: string;
  credits?: number;
  allowanceSource?: string;
  cached?: boolean;
  sandbox?: boolean;
}): void {
  const parts: string[] = [];
  if (usage.sandbox) parts.push("sandbox");
  if (usage.cached) parts.push("cached");
  if (usage.metered === false) parts.push("not metered");
  else if (usage.percentageCharged !== undefined) {
    parts.push(`${usage.percentageCharged}% charged`);
  } else if (usage.credits !== undefined) {
    parts.push(`${usage.credits} compatibility credit${usage.credits === 1 ? "" : "s"}`);
  }
  if (usage.remainingPercent !== undefined) parts.push(`${usage.remainingPercent}% remaining`);
  if (usage.resetAt) parts.push(`resets ${new Date(usage.resetAt).toLocaleDateString()}`);
  if (usage.source) parts.push(`via ${usage.source}`);
  else if (usage.allowanceSource) parts.push(`via ${usage.allowanceSource}`);
  if (parts.length > 0) process.stderr.write(`${c.dim(parts.join(" · "))}\n`);
}

export function renderEvent(event: Record<string, unknown> & { type: string }): void {
  switch (event.type) {
    case "status":
      process.stderr.write(`${c.dim(`… ${asString(event.label) ?? "working"}`)}\n`);
      break;
    case "hit": {
      const hit = (event.hit ?? {}) as Record<string, unknown>;
      process.stdout.write(`${c.green("✓")} ${asString(hit.name) ?? asString(hit.id) ?? "hit"}\n`);
      break;
    }
    case "token":
    case "delta": {
      const text = asString(event.text) ?? asString(event.content) ?? asString(event.delta);
      if (text) process.stdout.write(text);
      break;
    }
    case "error":
      process.stderr.write(`${c.red("error")} ${asString(event.message) ?? JSON.stringify(event)}\n`);
      break;
    case "done":
      break;
    default:
      process.stderr.write(`${c.dim(JSON.stringify(event))}\n`);
  }
}

function renderSectionValue(value: unknown, indent = "  "): string {
  if (value == null) return `${indent}${c.dim("—")}`;
  if (typeof value === "string") return `${indent}${value}`;
  if (typeof value === "number" || typeof value === "boolean") return `${indent}${String(value)}`;
  if (Array.isArray(value)) {
    return value.map((item) => `${indent}• ${flatten(item)}`).join("\n");
  }
  if (typeof value === "object") {
    return Object.entries(value as Record<string, unknown>)
      .map(([k, v]) => `${indent}${c.dim(`${titleCase(k)}:`)} ${flatten(v)}`)
      .join("\n");
  }
  return `${indent}${String(value)}`;
}

function flatten(value: unknown): string {
  if (value == null) return "";
  if (typeof value === "string") return value;
  if (typeof value === "number" || typeof value === "boolean") return String(value);
  return JSON.stringify(value);
}

function titleCase(key: string): string {
  return key
    .replace(/[_-]+/g, " ")
    .replace(/\b\w/g, (m) => m.toUpperCase())
    .trim();
}
