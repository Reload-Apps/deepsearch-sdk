import { homedir } from "node:os";
import { join } from "node:path";
import { chmodSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";

export const DEFAULT_BASE_URL = "https://deepsearch.app";

export interface CliConfig {
  apiKey?: string;
  baseUrl?: string;
}

function configDir(): string {
  return process.env.DEEPSEARCH_CONFIG_DIR ?? join(homedir(), ".deepsearch");
}

export function configPath(): string {
  return join(configDir(), "config.json");
}

export function readConfig(): CliConfig {
  try {
    const raw = readFileSync(configPath(), "utf8");
    const parsed = JSON.parse(raw) as CliConfig;
    return parsed && typeof parsed === "object" ? parsed : {};
  } catch {
    return {};
  }
}

export function writeConfig(next: CliConfig): void {
  const dir = configDir();
  mkdirSync(dir, { recursive: true, mode: 0o700 });
  const path = configPath();
  writeFileSync(path, `${JSON.stringify(next, null, 2)}\n`, { mode: 0o600 });
  // Tighten perms even if the file already existed with looser ones.
  chmodSync(path, 0o600);
}

export interface ResolvedAuth {
  apiKey: string;
  baseUrl: string;
}

export interface AuthOverrides {
  apiKey?: string;
  baseUrl?: string;
}

/**
 * Resolution order, highest priority first:
 *   flag  >  env  >  config file  >  built-in default (base URL only).
 */
export function resolveBaseUrl(overrides: AuthOverrides = {}, config = readConfig()): string {
  const baseUrl =
    overrides.baseUrl ?? process.env.DEEPSEARCH_BASE_URL ?? config.baseUrl ?? DEFAULT_BASE_URL;
  return baseUrl.replace(/\/$/, "");
}

export function resolveAuth(overrides: AuthOverrides = {}): ResolvedAuth {
  const config = readConfig();
  const apiKey = overrides.apiKey ?? process.env.DEEPSEARCH_API_KEY ?? config.apiKey;
  const baseUrl = resolveBaseUrl(overrides, config);

  if (!apiKey) {
    throw new MissingApiKeyError();
  }
  return { apiKey, baseUrl };
}

export class MissingApiKeyError extends Error {
  constructor() {
    super(
      [
        "No DeepSearch API key found.",
        "",
        "Provide one with any of:",
        "  • deepsearch login            (stores it in ~/.deepsearch/config.json)",
        "  • export DEEPSEARCH_API_KEY=dsk_...",
        "  • --api-key dsk_...",
        "",
        "Create a key at https://deepsearch.app/developers",
      ].join("\n"),
    );
    this.name = "MissingApiKeyError";
  }
}
