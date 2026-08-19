export type DeepSearchOperation = "search" | "dossier" | "chat";
export type DeepSearchFormat = "json" | "sse";

export interface DeepSearchClientOptions {
  apiKey: string;
  baseUrl?: string;
  fetch?: typeof fetch;
  defaultHeaders?: Record<string, string>;
}

export interface DeepSearchRequestOptions {
  idempotencyKey?: string;
  requestId?: string;
  sandbox?: boolean;
  signal?: AbortSignal;
}

export interface SearchRequest {
  query: string;
  type?: "name" | "phone" | "email" | "username";
  platforms?: string | string[];
  format?: DeepSearchFormat;
  sandbox?: boolean;
}

export interface DossierRequest {
  person: Record<string, unknown> & { name: string };
  refresh?: boolean;
  format?: DeepSearchFormat;
  sandbox?: boolean;
}

export interface ChatRequest {
  person: { name: string };
  messages: { role: "user" | "assistant"; content: string }[];
  context?: string;
  direct?: boolean;
  format?: DeepSearchFormat;
  sandbox?: boolean;
}

export interface CreateJobRequest {
  operation: DeepSearchOperation;
  input: Record<string, unknown>;
  sandbox?: boolean;
  metadata?: Record<string, unknown>;
}

export interface DeepSearchUsage {
  metered: boolean;
  credits: number;
  allowanceSource?: "weekly" | "coin";
  cached?: boolean;
  idempotencyKey?: string;
  replayed?: boolean;
  sandbox?: boolean;
}

export interface DeepSearchMetadata {
  api_version: "v1";
  operation: DeepSearchOperation;
  request_id: string;
  generated_at: string;
  sandbox?: boolean;
}

export type SearchResponse = {
  object: "search_result";
  request_id: string;
  metadata: DeepSearchMetadata;
  usage: DeepSearchUsage;
  hits: Record<string, unknown>[];
  events: StreamEvent[];
};

export type DossierResponse = {
  object: "dossier_result";
  request_id: string;
  metadata: DeepSearchMetadata;
  usage: DeepSearchUsage;
  cached: boolean;
  dossier: {
    summary: string;
    sections: Record<string, unknown>;
    sources: Record<string, unknown>[];
  };
  events: StreamEvent[];
};

export type ChatResponse = {
  object: "chat_result";
  request_id: string;
  metadata: DeepSearchMetadata;
  usage: DeepSearchUsage;
  answer: string;
  related_questions: string[];
  events: StreamEvent[];
};

export type DeepSearchResponse = SearchResponse | DossierResponse | ChatResponse;
export type StreamEvent = Record<string, unknown> & { type: string };

export interface ApiJob {
  object: "job";
  id: string;
  status: "queued" | "running" | "succeeded" | "failed";
  operation: DeepSearchOperation;
  request_id: string | null;
  sandbox: boolean;
  created_at: string;
  updated_at: string;
  completed_at: string | null;
  error: string | null;
  result?: DeepSearchResponse | null;
  links: {
    self: string;
    events: string;
  };
}

export class DeepSearchError extends Error {
  readonly status: number;
  readonly code?: string;
  readonly requestId?: string | null;
  readonly body: unknown;

  constructor(message: string, input: { status: number; code?: string; requestId?: string | null; body: unknown }) {
    super(message);
    this.name = "DeepSearchError";
    this.status = input.status;
    this.code = input.code;
    this.requestId = input.requestId;
    this.body = input.body;
  }
}

export class DeepSearchClient {
  private readonly apiKey: string;
  private readonly baseUrl: string;
  private readonly fetchImpl: typeof fetch;
  private readonly defaultHeaders: Record<string, string>;

  constructor(options: DeepSearchClientOptions) {
    if (!options.apiKey) throw new Error("DeepSearch API key is required.");
    this.apiKey = options.apiKey;
    this.baseUrl = (options.baseUrl ?? "https://deepsearch.app").replace(/\/$/, "");
    this.fetchImpl = options.fetch ?? fetch;
    this.defaultHeaders = options.defaultHeaders ?? {};
  }

  search(input: Omit<SearchRequest, "format">, options?: DeepSearchRequestOptions): Promise<SearchResponse> {
    return this.postJson<SearchResponse>("/api/v1/search", { ...input, format: "json" }, options);
  }

  dossier(input: Omit<DossierRequest, "format">, options?: DeepSearchRequestOptions): Promise<DossierResponse> {
    return this.postJson<DossierResponse>("/api/v1/dossier", { ...input, format: "json" }, options);
  }

  chat(input: Omit<ChatRequest, "format">, options?: DeepSearchRequestOptions): Promise<ChatResponse> {
    return this.postJson<ChatResponse>("/api/v1/chat", { ...input, format: "json" }, options);
  }

  searchStream(input: Omit<SearchRequest, "format">, options?: DeepSearchRequestOptions): AsyncGenerator<StreamEvent> {
    return this.stream("/api/v1/search", { ...input, format: "sse" }, options);
  }

  dossierStream(input: Omit<DossierRequest, "format">, options?: DeepSearchRequestOptions): AsyncGenerator<StreamEvent> {
    return this.stream("/api/v1/dossier", { ...input, format: "sse" }, options);
  }

  chatStream(input: Omit<ChatRequest, "format">, options?: DeepSearchRequestOptions): AsyncGenerator<StreamEvent> {
    return this.stream("/api/v1/chat", { ...input, format: "sse" }, options);
  }

  createJob(input: CreateJobRequest, options?: DeepSearchRequestOptions): Promise<{ job: ApiJob }> {
    return this.postJson<{ job: ApiJob }>("/api/v1/jobs", { ...input }, options);
  }

  listJobs(options?: Pick<DeepSearchRequestOptions, "signal">): Promise<{ jobs: ApiJob[] }> {
    return this.getJson<{ jobs: ApiJob[] }>("/api/v1/jobs", options?.signal);
  }

  getJob(id: string, options?: Pick<DeepSearchRequestOptions, "signal">): Promise<{ job: ApiJob }> {
    return this.getJson<{ job: ApiJob }>(`/api/v1/jobs/${encodeURIComponent(id)}`, options?.signal);
  }

  async *jobEvents(id: string, options?: Pick<DeepSearchRequestOptions, "signal">): AsyncGenerator<StreamEvent> {
    yield* this.getStream(`/api/v1/jobs/${encodeURIComponent(id)}/events`, options?.signal);
  }

  private async postJson<T>(
    path: string,
    body: Record<string, unknown>,
    options?: DeepSearchRequestOptions,
  ): Promise<T> {
    const res = await this.fetchImpl(`${this.baseUrl}${path}`, {
      method: "POST",
      headers: this.headers(options),
      body: JSON.stringify({ ...body, sandbox: options?.sandbox ?? body.sandbox }),
      signal: options?.signal,
    });
    return this.parseJson<T>(res);
  }

  private async getJson<T>(path: string, signal?: AbortSignal): Promise<T> {
    const res = await this.fetchImpl(`${this.baseUrl}${path}`, {
      method: "GET",
      headers: this.headers(),
      signal,
    });
    return this.parseJson<T>(res);
  }

  private async *stream(
    path: string,
    body: Record<string, unknown>,
    options?: DeepSearchRequestOptions,
  ): AsyncGenerator<StreamEvent> {
    const res = await this.fetchImpl(`${this.baseUrl}${path}`, {
      method: "POST",
      headers: this.headers(options),
      body: JSON.stringify({ ...body, sandbox: options?.sandbox ?? body.sandbox }),
      signal: options?.signal,
    });
    yield* this.parseSse(res);
  }

  private async *getStream(path: string, signal?: AbortSignal): AsyncGenerator<StreamEvent> {
    const res = await this.fetchImpl(`${this.baseUrl}${path}`, {
      method: "GET",
      headers: this.headers(),
      signal,
    });
    yield* this.parseSse(res);
  }

  private headers(options?: DeepSearchRequestOptions): Record<string, string> {
    return {
      ...this.defaultHeaders,
      Authorization: `Bearer ${this.apiKey}`,
      "Content-Type": "application/json",
      ...(options?.idempotencyKey ? { "Idempotency-Key": options.idempotencyKey } : {}),
      ...(options?.requestId ? { "X-Request-Id": options.requestId } : {}),
      ...(options?.sandbox ? { "X-DeepSearch-Sandbox": "true" } : {}),
    };
  }

  private async parseJson<T>(res: Response): Promise<T> {
    const body = await safeJson(res);
    if (!res.ok) throw toDeepSearchError(res, body);
    return body as T;
  }

  private async *parseSse(res: Response): AsyncGenerator<StreamEvent> {
    if (!res.ok) throw toDeepSearchError(res, await safeJson(res));
    if (!res.body) return;

    const reader = res.body.getReader();
    const decoder = new TextDecoder();
    let buffer = "";
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      const parts = buffer.split("\n\n");
      buffer = parts.pop() ?? "";
      for (const part of parts) {
        const event = parseSseBlock(part);
        if (event) yield event;
      }
    }
    const tail = parseSseBlock(buffer);
    if (tail) yield tail;
  }
}

function parseSseBlock(block: string): StreamEvent | null {
  const data = block
    .split(/\r?\n/)
    .filter((line) => line.startsWith("data:"))
    .map((line) => line.slice(5).trimStart())
    .join("\n");
  if (!data || data === "[DONE]") return null;
  return JSON.parse(data) as StreamEvent;
}

async function safeJson(res: Response): Promise<unknown> {
  const text = await res.text();
  if (!text) return null;
  try {
    return JSON.parse(text) as unknown;
  } catch {
    return { error: { message: text } };
  }
}

function toDeepSearchError(res: Response, body: unknown): DeepSearchError {
  const error =
    typeof body === "object" && body !== null && "error" in body
      ? (body as { error?: { code?: string; message?: string } }).error
      : undefined;
  return new DeepSearchError(error?.message ?? `DeepSearch request failed with ${res.status}`, {
    status: res.status,
    code: error?.code,
    requestId: res.headers.get("x-request-id"),
    body,
  });
}
