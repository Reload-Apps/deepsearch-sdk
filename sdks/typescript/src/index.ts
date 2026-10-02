import type { DeepSearchOperation, SearchRequest, SearchResponse, DossierRequest, DossierResponse, ChatRequest, ChatResponse, EntitySearchRequest, EntitySearchResponse, EntityDossierRequest, EntityDossierResponse, ReverseImageRequest, ReverseImageResponse, VinRequest, VinResponse, DeepSearchResponse, StreamEvent, OperationInputs } from "./contract.generated.js";
export * from "./contract.generated.js";
export interface ResponseMetadata { status: number; requestId: string | null; headers: Headers; }
export interface DeepSearchClientOptions { apiKey: string; baseUrl?: string; fetch?: typeof fetch; defaultHeaders?: Record<string,string>; timeoutMs?: number; maxRetries?: number; }
export interface DeepSearchRequestOptions { idempotencyKey?: string; requestId?: string; sandbox?: boolean; signal?: AbortSignal; timeoutMs?: number; maxRetries?: number; onResponse?: (metadata: ResponseMetadata) => void; }
export type CreateJobRequest = { [K in DeepSearchOperation]: { operation: K; input: OperationInputs[K]; sandbox?: boolean; metadata?: Record<string,unknown> } }[DeepSearchOperation];
export interface ApiJob { object: "job"; id: string; status: "queued" | "running" | "succeeded" | "failed" | "cancelled"; operation: DeepSearchOperation; request_id: string | null; sandbox: boolean; created_at: string; updated_at: string; completed_at: string | null; error: string | null; result?: DeepSearchResponse | null; links: { self: string; events: string; cancel?: string }; }
export type BatchItem = { [K in DeepSearchOperation]: { id?: string; operation: K; body: OperationInputs[K] } }[DeepSearchOperation] | { id?: string; path: string; body: Record<string,unknown> };
export interface BatchResponse { object: "batch_result"; request_id: string; usage: { metered: boolean; credits: number; items: number; succeeded: number }; results: { id: string; operation: DeepSearchOperation; status: number; body: DeepSearchResponse | { error: { code: string; message: string } } }[]; }
export interface JobPage { jobs: ApiJob[]; next_cursor: string | null; has_more: boolean; }
export class DeepSearchError extends Error {
  readonly status: number; readonly code?: string; readonly requestId?: string | null; readonly body: unknown; readonly headers: Headers;
  constructor(message: string, input: { status: number; code?: string; requestId?: string | null; body: unknown; headers?: Headers }) { super(message); this.name="DeepSearchError"; this.status=input.status; this.code=input.code; this.requestId=input.requestId; this.body=input.body; this.headers=input.headers??new Headers(); }
}
const uniqueKey = () => globalThis.crypto?.randomUUID?.() ?? `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}-${Math.random().toString(36).slice(2)}`;
const retriable = new Set([429,502,503,504]);
const delay = (ms: number, signal: AbortSignal) => new Promise<void>((resolve,reject) => { const timer=setTimeout(done,ms); function done(){signal.removeEventListener("abort",abort);resolve();} function abort(){clearTimeout(timer);signal.removeEventListener("abort",abort);reject(signal.reason);} signal.addEventListener("abort",abort,{once:true}); if(signal.aborted) abort(); });
export class DeepSearchClient {
  private readonly config: DeepSearchClientOptions; private readonly baseUrl: string; private readonly fetchImpl: typeof fetch;
  constructor(options: DeepSearchClientOptions) { if(!options.apiKey) throw new Error("DeepSearch API key is required."); this.config=options; this.baseUrl=(options.baseUrl??"https://deepsearch.app").replace(/\/$/,""); this.fetchImpl=options.fetch??fetch; }
  search(input: Omit<SearchRequest,"format">, options?: DeepSearchRequestOptions) { return this.json<SearchResponse>("/api/v1/search",{...input,format:"json"},options); }
  dossier(input: Omit<DossierRequest,"format">, options?: DeepSearchRequestOptions) { return this.json<DossierResponse>("/api/v1/dossier",{...input,format:"json"},options); }
  chat(input: Omit<ChatRequest,"format">, options?: DeepSearchRequestOptions) { return this.json<ChatResponse>("/api/v1/chat",{...input,format:"json"},options); }
  searchCompanies(input: EntitySearchRequest, options?: DeepSearchRequestOptions) { return this.json<EntitySearchResponse>("/api/v1/entity/search",{...input,format:"json"},options); }
  companyDossier(input: EntityDossierRequest, options?: DeepSearchRequestOptions) { return this.json<EntityDossierResponse>("/api/v1/entity/dossier",{...input,format:"json"},options); }
  reverseImage(input: ReverseImageRequest, options?: DeepSearchRequestOptions) { return this.json<ReverseImageResponse>("/api/v1/reverse-image",{...input,format:"json"},options); }
  vin(input: VinRequest, options?: DeepSearchRequestOptions) { return this.json<VinResponse>("/api/v1/vin",{...input,format:"json"},options); }
  searchStream(input: Omit<SearchRequest,"format">, options?: DeepSearchRequestOptions) { return this.stream("/api/v1/search",{...input,format:"sse"},options); }
  dossierStream(input: Omit<DossierRequest,"format">, options?: DeepSearchRequestOptions) { return this.stream("/api/v1/dossier",{...input,format:"sse"},options); }
  chatStream(input: Omit<ChatRequest,"format">, options?: DeepSearchRequestOptions) { return this.stream("/api/v1/chat",{...input,format:"sse"},options); }
  companySearchStream(input: EntitySearchRequest, options?: DeepSearchRequestOptions) { return this.stream("/api/v1/entity/search",{...input,format:"sse"},options); }
  companyDossierStream(input: EntityDossierRequest, options?: DeepSearchRequestOptions) { return this.stream("/api/v1/entity/dossier",{...input,format:"sse"},options); }
  reverseImageStream(input: ReverseImageRequest, options?: DeepSearchRequestOptions) { return this.stream("/api/v1/reverse-image",{...input,format:"sse"},options); }
  vinStream(input: VinRequest, options?: DeepSearchRequestOptions) { return this.stream("/api/v1/vin",{...input,format:"sse"},options); }
  batch(operations: BatchItem[], options?: DeepSearchRequestOptions) { return this.json<BatchResponse>("/api/v1/batch",{operations},options); }
  createJob(input: CreateJobRequest, options?: DeepSearchRequestOptions) { return this.json<{job:ApiJob}>("/api/v1/jobs",{...input},options); }
  listJobs(options?: DeepSearchRequestOptions & { limit?: number; cursor?: string }) { const query=new URLSearchParams(); if(options?.limit)query.set("limit",String(options.limit)); if(options?.cursor)query.set("cursor",options.cursor); return this.json<JobPage>(`/api/v1/jobs?${query}`,undefined,options); }
  getJob(id: string, options?: DeepSearchRequestOptions) { return this.json<{job:ApiJob}>(`/api/v1/jobs/${encodeURIComponent(id)}`,undefined,options); }
  cancelJob(id: string, options?: DeepSearchRequestOptions) { return this.json<{job:ApiJob}>(`/api/v1/jobs/${encodeURIComponent(id)}/cancel`,{},options); }
  async jobResult(id: string, options?: DeepSearchRequestOptions) { const {job}=await this.getJob(id,options); if(job.status!=="succeeded") throw new DeepSearchError(job.error??"Job result is not ready.",{status:409,code:"job_not_succeeded",body:job}); return job.result; }
  jobEvents(id: string, options?: DeepSearchRequestOptions & { after?: string | number; follow?: boolean }) { const query=new URLSearchParams(); if(options?.after!==undefined)query.set("after",String(options.after)); if(options?.follow)query.set("follow","1"); return this.stream(`/api/v1/jobs/${encodeURIComponent(id)}/events?${query}`,undefined,options); }
  async *allJobs(options?: DeepSearchRequestOptions & {limit?:number}): AsyncGenerator<ApiJob> { let cursor: string | undefined; do { const page=await this.listJobs({...options,cursor}); yield* page.jobs; cursor=page.has_more?page.next_cursor??undefined:undefined; }while(cursor); }
  private connection(options: DeepSearchRequestOptions = {}) {
    const controller=new AbortController(), signal=options.signal;
    const abort=()=>controller.abort(signal?.reason); signal?.addEventListener("abort",abort,{once:true}); if(signal?.aborted)abort();
    const timeout=options.timeoutMs??this.config.timeoutMs??120_000;
    const timer=timeout>0?setTimeout(()=>controller.abort(new Error("DeepSearch request timed out.")),timeout):undefined;
    return {signal:controller.signal,cleanup:()=>{clearTimeout(timer);signal?.removeEventListener("abort",abort);}};
  }
  private headers(options?: DeepSearchRequestOptions) { return { ...this.config.defaultHeaders,Authorization:`Bearer ${this.config.apiKey}`,"Content-Type":"application/json", ...(options?.idempotencyKey?{"Idempotency-Key":options.idempotencyKey}:{}),...(options?.requestId?{"X-Request-Id":options.requestId}:{}),...(options?.sandbox?{"X-DeepSearch-Sandbox":"true"}:{}) }; }
  private async json<T>(path: string, body?: Record<string,unknown>, options: DeepSearchRequestOptions = {}): Promise<T> {
    const opts={...options,...(body?{idempotencyKey:options.idempotencyKey??uniqueKey()}: {})}, connection=this.connection(opts), retries=Math.max(0,Math.min(5,options.maxRetries??this.config.maxRetries??2));
    try {
      for(let attempt=0;;attempt++) {
        let res: Response;
        try { res=await this.fetchImpl(`${this.baseUrl}${path}`,{method:body?"POST":"GET",headers:this.headers(opts),body:body?JSON.stringify({...body,sandbox:opts.sandbox??body.sandbox}):undefined,signal:connection.signal}); }
        catch(error) { if(attempt>=retries||connection.signal.aborted)throw error; await delay(250*2**attempt,connection.signal);continue; }
        options.onResponse?.({status:res.status,requestId:res.headers.get("x-request-id"),headers:new Headers(res.headers)});
        if(attempt<retries && (retriable.has(res.status)||res.status===409 && res.headers.has("retry-after"))) { const wait=retryDelay(res,attempt); await res.body?.cancel(); await delay(wait,connection.signal);continue; }
        const parsed=await safeJson(res); if(!res.ok)throw toError(res,parsed); return parsed as T;
      }
    } finally {connection.cleanup();}
  }
  private async *stream(path: string, body?: Record<string,unknown>, options: DeepSearchRequestOptions = {}): AsyncGenerator<StreamEvent> {
    const connection=this.connection(options);
    try {
      const res=await this.fetchImpl(`${this.baseUrl}${path}`,{method:body?"POST":"GET",headers:{...this.headers(options),Accept:"text/event-stream"},body:body?JSON.stringify({...body,sandbox:options.sandbox??body.sandbox}):undefined,signal:connection.signal});
      options.onResponse?.({status:res.status,requestId:res.headers.get("x-request-id"),headers:new Headers(res.headers)});
      yield* parseEventStream(res, { requireTerminal: !path.includes("/events") });
    } finally {connection.cleanup();}
  }
}
function retryDelay(res: Response, attempt: number) { const raw=res.headers.get("retry-after"), seconds=raw?Number(raw):NaN; const ms=Number.isFinite(seconds)?seconds*1000:raw?Date.parse(raw)-Date.now():250*2**attempt; return Math.max(100,Number.isFinite(ms)?ms:250); }
async function safeJson(res: Response): Promise<unknown> { const text=await res.text(); if(!text)return null; try{return JSON.parse(text);}catch{return {error:{message:text}};} }
function toError(res: Response, body: unknown) { const error=(body as {error?:{code?:string;message?:string}}|null)?.error; return new DeepSearchError(error?.message??`DeepSearch request failed with ${res.status}`,{status:res.status,code:error?.code,requestId:res.headers.get("x-request-id"),body,headers:new Headers(res.headers)}); }
/** SSE framing supports LF, CRLF, bare CR, multiline data and fragmented UTF-8. */
export async function* parseEventStream(res: Response, options: { requireTerminal?: boolean } = {}): AsyncGenerator<StreamEvent & { event_id?: string }> {
  if(!res.ok)throw toError(res,await safeJson(res));
  if(!res.body)throw new DeepSearchError("Stream has no body.",{status:res.status,code:"invalid_stream",body:null});
  if(!res.headers.get("content-type")?.includes("text/event-stream"))throw new DeepSearchError("Expected an SSE response.",{status:res.status,code:"invalid_stream",body:null});
  const reader=res.body.getReader(), decoder=new TextDecoder("utf-8",{fatal:true});
  let buffer="", data: string[]=[], id: string|undefined, finished=false, terminal=false;
  function frame(): (StreamEvent & {event_id?:string}) | null { const payload=data.join("\n");data=[];if(!payload)return null;if(payload==="[DONE]"){terminal=true;return null;} let event: StreamEvent;try{event=JSON.parse(payload);}catch{throw new DeepSearchError("Malformed SSE JSON.",{status:res.status,code:"invalid_stream_payload",body:payload});}if(!event||typeof event!=="object"||typeof event.type!=="string")throw new DeepSearchError("Invalid SSE event.",{status:res.status,code:"invalid_stream_payload",body:event});if(event.type==="error")throw new DeepSearchError(String(event.message??"Stream failed."),{status:res.status,code:typeof event.code==="string"?event.code:"stream_error",requestId:res.headers.get("x-request-id"),body:event});if(event.type==="done"||event.type==="job_status"&&["succeeded","failed","cancelled"].includes(String(event.status)))terminal=true;return {...event,...(id?{event_id:id}:{})}; }
  try {
    while(true) {
      const part=await reader.read(); try { buffer+=decoder.decode(part.value,{stream:!part.done}); } catch { throw new DeepSearchError("Malformed UTF-8 in SSE.",{status:res.status,code:"invalid_stream_payload",body:null}); }
      let match: RegExpExecArray | null;
      while((match=/\r\n|\n|\r/.exec(buffer))) {
        if(match[0]==="\r"&&match.index===buffer.length-1&&!part.done)break;
        const line=buffer.slice(0,match.index);buffer=buffer.slice(match.index+match[0].length);
        if(!line){const event=frame();if(event)yield event;continue;}
        if(line.startsWith(":"))continue;
        const colon=line.indexOf(":"), key=colon<0?line:line.slice(0,colon), value=colon<0?"":line.slice(colon+1).replace(/^ /,"");
        if(key==="data")data.push(value);else if(key==="id"&&!value.includes("\0"))id=value;
      }
      if(buffer.length+data.join("\n").length>1_048_576)throw new DeepSearchError("SSE frame is too large.",{status:res.status,code:"invalid_stream_payload",body:null});
      if(part.done){finished=true;if(buffer||data.length)throw new DeepSearchError("Stream disconnected mid-frame.",{status:res.status,code:"stream_disconnected",body:null});break;}
    }
    // A finite job snapshot may end while the job remains queued/running.
    if(!terminal && options.requireTerminal !== false)throw new DeepSearchError("Stream ended before completion.",{status:res.status,code:"stream_disconnected",body:null});
  } finally {if(!finished)await reader.cancel().catch(()=>{});reader.releaseLock();}
}
export interface MppResearchInput { query: string; subjectType?: "general" | "person" | "company" | "vin"; depth?: "deep"; }
/** Caller owns payment authorization, signing and retry policy. No API key is sent. */
export async function mppResearch(input: MppResearchInput, options: { paymentFetch: typeof fetch; baseUrl?: string; signal?: AbortSignal }): Promise<Record<string,unknown>> { const res=await options.paymentFetch(`${(options.baseUrl??"https://mpp.deepsearch.app").replace(/\/$/,"")}/v1/research`,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(input),signal:options.signal});const body=await safeJson(res);if(!res.ok)throw toError(res,body);return body as Record<string,unknown>; }
/** Verify the exact raw request bytes before parsing JSON. */
export async function verifyWebhook(body: string | Uint8Array, signature: string, secret: string, options: { now?: number; toleranceSeconds?: number } = {}): Promise<boolean> { const parts=signature.split(","),stamp=parts.find(x=>x.startsWith("t="))?.slice(2),mac=parts.find(x=>x.startsWith("v1="))?.slice(3);if(!stamp||!/^\d+$/.test(stamp)||!mac||!/^[a-f0-9]{64}$/i.test(mac)||Math.abs((options.now??Date.now()/1000)-Number(stamp))>(options.toleranceSeconds??300))return false;const encoder=new TextEncoder(),prefix=encoder.encode(`${stamp}.`),bytes=typeof body==="string"?encoder.encode(body):body, message=new Uint8Array(prefix.length+bytes.length);message.set(prefix);message.set(bytes,prefix.length);const key=await crypto.subtle.importKey("raw",encoder.encode(secret),{name:"HMAC",hash:"SHA-256"},false,["verify"]);const expected=Uint8Array.from(mac.match(/../g)!,x=>parseInt(x,16));return crypto.subtle.verify("HMAC",key,expected,message); }
