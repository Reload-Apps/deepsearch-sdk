from __future__ import annotations
import codecs
import hashlib
import hmac
import json
import time
import uuid
from dataclasses import dataclass, field
from typing import Any, Dict, Generator, Iterable, Mapping, Optional, Callable
from .types import SearchResponse, DossierResponse, ChatResponse, EntitySearchResponse, EntityDossierResponse, ReverseImageResponse, VinResponse
from urllib.error import HTTPError, URLError
from urllib.parse import quote, urlencode
from urllib.request import Request, urlopen

@dataclass(frozen=True)
class ResponseMetadata:
    status: int
    headers: Mapping[str, str]
    request_id: Optional[str]

class DeepSearchError(Exception):
    def __init__(self, message: str, *, status: int, code: Optional[str] = None, body: Any = None, headers: Optional[Mapping[str, str]] = None):
        super().__init__(message)
        self.status, self.code, self.body = status, code, body
        self.headers = dict(headers or {})
        self.request_id = next((v for k, v in self.headers.items() if k.lower() == "x-request-id"), None)

def _error(status: int, data: bytes, headers: Mapping[str, str]) -> DeepSearchError:
    try: body = json.loads(data)
    except (ValueError, UnicodeDecodeError): body = {"error": {"message": data.decode("utf-8", "replace")}}
    payload = body.get("error", {}) if isinstance(body, dict) else {}
    return DeepSearchError(payload.get("message", f"DeepSearch HTTP {status}"), status=status, code=payload.get("code"), body=body, headers=headers)

class SSEParser:
    def __init__(self, require_terminal: bool = True):
        self.decoder = codecs.getincrementaldecoder("utf-8")("strict")
        self.buffer, self.lines, self.event_id = "", [], None
        self.terminal, self.require_terminal = False, require_terminal
    def feed(self, chunk: bytes, final: bool = False):
        try: self.buffer += self.decoder.decode(chunk, final=final)
        except UnicodeDecodeError as error: raise DeepSearchError("Malformed UTF-8 in SSE",status=200,code="invalid_stream_payload") from error
        if len(self.buffer) + sum(map(len, self.lines)) > 1048576: raise DeepSearchError("SSE frame too large", status=200, code="invalid_stream_payload")
        while self.buffer:
            indexes = [i for i in (self.buffer.find("\n"), self.buffer.find("\r")) if i >= 0]
            if not indexes: break
            index = min(indexes)
            if self.buffer[index:] == "\r" and not final: break
            width = 2 if self.buffer[index:index+2] == "\r\n" else 1
            line, self.buffer = self.buffer[:index], self.buffer[index+width:]
            if not line:
                payload, self.lines = "\n".join(self.lines), []
                if not payload: continue
                if payload == "[DONE]": self.terminal = True; continue
                try: event = json.loads(payload)
                except ValueError as error: raise DeepSearchError("Malformed SSE JSON", status=200, code="invalid_stream_payload", body=payload) from error
                if not isinstance(event, dict) or not isinstance(event.get("type"), str): raise DeepSearchError("Invalid SSE event", status=200, code="invalid_stream_payload", body=event)
                if event["type"] == "error": raise DeepSearchError(event.get("message", "Stream failed"), status=200, code=event.get("code", "stream_error"), body=event)
                if event["type"] == "done" or event["type"] == "job_status" and event.get("status") in ("succeeded", "failed", "cancelled"): self.terminal = True
                if self.event_id is not None: event["event_id"] = self.event_id
                yield event
            elif not line.startswith(":"):
                key, _, value = line.partition(":")
                if value.startswith(" "): value = value[1:]
                if key == "data": self.lines.append(value)
                elif key == "id" and "\0" not in value: self.event_id = value
            if len(self.buffer) + sum(map(len, self.lines)) > 1048576: raise DeepSearchError("SSE frame too large", status=200, code="invalid_stream_payload")
        if final and (self.buffer or self.lines or self.require_terminal and not self.terminal): raise DeepSearchError("Stream disconnected before completion", status=200, code="stream_disconnected")

def _transport(kwargs: Dict[str, Any]) -> Dict[str, Any]:
    return {key: kwargs.pop(key) for key in ("idempotency_key", "request_id", "timeout", "max_retries", "on_response") if key in kwargs}

@dataclass(frozen=True)
class DeepSearchClient:
    api_key: str
    base_url: str = "https://deepsearch.app"
    timeout: float = 120
    max_retries: int = 2
    opener: Callable[..., Any] = field(default=urlopen, repr=False)
    def __post_init__(self):
        if not self.api_key: raise ValueError("DeepSearch API key is required")
    def _operation(self, path: str, body: Dict[str, Any], kwargs: Dict[str, Any]) -> Any:
        options = _transport(kwargs)
        return self._post_json(path, {**body, **kwargs, "format": "json"}, **options)
    def search(self, *, query: str, type: str = "name", sandbox: bool = False, **kwargs: Any) -> SearchResponse:
        return self._operation("/api/v1/search", {"query": query, "type": type, "sandbox": sandbox}, kwargs)
    def dossier(self, *, person: Mapping[str, Any], sandbox: bool = False, **kwargs: Any) -> DossierResponse:
        return self._operation("/api/v1/dossier", {"person": dict(person), "sandbox": sandbox}, kwargs)
    def chat(self, *, person: Mapping[str, Any], messages: Iterable[Mapping[str, Any]], sandbox: bool = False, **kwargs: Any) -> ChatResponse:
        return self._operation("/api/v1/chat", {"person": dict(person), "messages": list(messages), "sandbox": sandbox}, kwargs)
    def search_companies(self, *, query: str, **kwargs: Any) -> EntitySearchResponse: return self._operation("/api/v1/entity/search", {"query": query}, kwargs)
    def company_dossier(self, *, company: Mapping[str, Any], **kwargs: Any) -> EntityDossierResponse: return self._operation("/api/v1/entity/dossier", {"company": dict(company)}, kwargs)
    def reverse_image(self, *, image_url: str, **kwargs: Any) -> ReverseImageResponse: return self._operation("/api/v1/reverse-image", {"imageUrl": image_url}, kwargs)
    def vin(self, *, vin: str, **kwargs: Any) -> VinResponse: return self._operation("/api/v1/vin", {"vin": vin}, kwargs)
    def batch(self, operations: Iterable[Mapping[str, Any]], **kwargs: Any) -> Dict[str, Any]:
        options = _transport(kwargs); return self._post_json("/api/v1/batch", {"operations": list(operations), **kwargs}, **options)
    def create_job(self, *, operation: str, input: Mapping[str, Any], sandbox: bool = False, **kwargs: Any) -> Dict[str, Any]:
        options = _transport(kwargs); return self._post_json("/api/v1/jobs", {"operation": operation, "input": dict(input), "sandbox": sandbox, **kwargs}, **options)
    def get_job(self, job_id: str, **options: Any) -> Dict[str, Any]: return self._get_json(f"/api/v1/jobs/{quote(job_id, safe='')}", **options)
    def cancel_job(self, job_id: str, **options: Any) -> Dict[str, Any]: return self._post_json(f"/api/v1/jobs/{quote(job_id, safe='')}/cancel", {}, **options)
    def list_jobs(self, *, limit: Optional[int] = None, cursor: Optional[str] = None, **options: Any) -> Dict[str, Any]:
        query = urlencode({k: v for k, v in {"limit": limit, "cursor": cursor}.items() if v is not None}); return self._get_json(f"/api/v1/jobs?{query}", **options)
    def all_jobs(self, **options: Any):
        cursor = None
        while True:
            page = self.list_jobs(cursor=cursor, **options)
            yield from page["jobs"]
            if not page.get("has_more"): break
            cursor = page["next_cursor"]
    def job_result(self, job_id: str, **options: Any) -> Optional[Dict[str, Any]]:
        job = self.get_job(job_id, **options)["job"]
        if job["status"] != "succeeded": raise DeepSearchError(job.get("error") or "Job not complete", status=409, code="job_not_succeeded", body=job)
        return job.get("result")
    def job_events(self, job_id: str, *, after: Optional[str] = None, follow: bool = False, **options: Any):
        query = urlencode({k:v for k,v in {"after":after,"follow":"1" if follow else None}.items() if v is not None})
        yield from self._sse(f"/api/v1/jobs/{quote(job_id, safe='')}/events?{query}", **options)
    def stream(self, operation: str, input: Mapping[str, Any], **options: Any):
        paths = {"search":"search", "dossier":"dossier", "chat":"chat", "entity_search":"entity/search", "entity_dossier":"entity/dossier", "reverse_image":"reverse-image", "vin":"vin"}
        if operation not in paths: raise ValueError("Unknown operation")
        yield from self._sse(f"/api/v1/{paths[operation]}", {**input,"format":"sse"}, **options)
    def _headers(self, *, idempotency_key: Optional[str] = None, request_id: Optional[str] = None):
        headers = {"Authorization": f"Bearer {self.api_key}", "Content-Type": "application/json"}
        if idempotency_key: headers["Idempotency-Key"] = idempotency_key
        if request_id: headers["X-Request-Id"] = request_id
        return headers
    def _post_json(self, path, body, **options): return self._json(path, body, **options)
    def _get_json(self, path, **options): return self._json(path, None, **options)
    def _json(self, path, body, *, idempotency_key=None, request_id=None, timeout=None, max_retries=None, on_response=None):
        key = idempotency_key or (str(uuid.uuid4()) if body is not None else None)
        request = Request(self.base_url.rstrip('/')+path, data=json.dumps(body).encode() if body is not None else None, headers=self._headers(idempotency_key=key,request_id=request_id), method="POST" if body is not None else "GET")
        retries = max(0,min(5,self.max_retries if max_retries is None else max_retries))
        deadline = time.monotonic() + (self.timeout if timeout is None else timeout)
        for attempt in range(retries+1):
            try:
                remaining = deadline-time.monotonic()
                if remaining <= 0: raise TimeoutError("DeepSearch request timed out")
                with self.opener(request, timeout=remaining) as response:
                    if on_response: on_response(ResponseMetadata(response.status,dict(response.headers),response.headers.get("X-Request-Id")))
                    return json.loads(response.read())
            except HTTPError as error:
                failure = _error(error.code,error.read(),dict(error.headers)); error.close()
                if on_response: on_response(ResponseMetadata(failure.status,failure.headers,failure.request_id))
                if attempt>=retries or failure.status not in (429,502,503,504) and not (failure.status==409 and error.headers.get("Retry-After")): raise failure from error
                try: wait = float(error.headers.get("Retry-After",.25*2**attempt))
                except ValueError: wait = .25*2**attempt
            except URLError:
                if attempt>=retries: raise
                wait = .25*2**attempt
            time.sleep(min(max(.1,wait),max(0,deadline-time.monotonic())))
    def _sse(self, path, body=None, *, timeout=None, request_id=None, idempotency_key=None, on_response=None):
        request = Request(self.base_url.rstrip('/')+path,data=json.dumps(body).encode() if body is not None else None,headers={**self._headers(request_id=request_id,idempotency_key=idempotency_key),"Accept":"text/event-stream"},method="POST" if body is not None else "GET")
        try:
            with self.opener(request,timeout=self.timeout if timeout is None else timeout) as response:
                if "text/event-stream" not in response.headers.get("Content-Type", ""): raise DeepSearchError("Expected SSE",status=response.status,code="invalid_stream")
                if on_response: on_response(ResponseMetadata(response.status,dict(response.headers),response.headers.get("X-Request-Id")))
                parser = SSEParser(require_terminal="/events" not in path)
                while True:
                    chunk = response.read1(8192) if hasattr(response,"read1") else response.read(8192)
                    yield from parser.feed(chunk,final=not chunk)
                    if not chunk: break
        except HTTPError as error:
            try: raise _error(error.code,error.read(),dict(error.headers)) from error
            finally: error.close()

def verify_webhook(body: bytes, signature: str, secret: str, *, now: Optional[float] = None, tolerance_seconds: int = 300) -> bool:
    parts = dict(part.split("=",1) for part in signature.split(",") if "=" in part)
    try: stamp = int(parts["t"])
    except (KeyError,ValueError): return False
    if abs((time.time() if now is None else now)-stamp)>tolerance_seconds: return False
    expected = hmac.new(secret.encode(),str(stamp).encode()+b"."+body,hashlib.sha256).hexdigest()
    return hmac.compare_digest(expected,parts.get("v1", ""))

def mpp_research(input: Mapping[str, Any], *, payment_transport: Callable[..., Any], base_url: str = "https://mpp.deepsearch.app") -> Dict[str, Any]:
    response = payment_transport(base_url.rstrip('/')+"/v1/research",method="POST",headers={"Content-Type":"application/json"},body=json.dumps(dict(input)).encode())
    try:
        status = getattr(response,"status",getattr(response,"status_code",None))
        content = response.read() if hasattr(response,"read") else response.content
        if status is None: raise TypeError("Payment transport must return an HTTP response")
        if status<200 or status>=300: raise _error(status,content,dict(response.headers))
        return json.loads(content)
    finally:
        if hasattr(response,"close"): response.close()
