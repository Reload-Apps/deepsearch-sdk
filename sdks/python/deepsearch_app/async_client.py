from __future__ import annotations
import asyncio
import json
import uuid
from urllib.parse import quote, urlencode
from .client import DeepSearchClient, DeepSearchError, ResponseMetadata, SSEParser, _error

class AsyncDeepSearchClient(DeepSearchClient):
    """HTTPX is optional: install deepsearch-app[async]. Use async with to close it."""
    def __init__(self, api_key, base_url="https://deepsearch.app", timeout=120, max_retries=2, *, transport=None):
        super().__init__(api_key,base_url,timeout,max_retries)
        try: import httpx
        except ImportError as error: raise ImportError("Install deepsearch-app[async] to use AsyncDeepSearchClient") from error
        object.__setattr__(self,"_httpx",httpx)
        object.__setattr__(self,"_client",httpx.AsyncClient(timeout=timeout,transport=transport))
    async def __aenter__(self): return self
    async def __aexit__(self, *args): await self.aclose()
    async def aclose(self): await self._client.aclose()
    async def _json(self,path,body,*,idempotency_key=None,request_id=None,timeout=None,max_retries=None,on_response=None):
        key=idempotency_key or (str(uuid.uuid4()) if body is not None else None)
        retries=max(0,min(5,self.max_retries if max_retries is None else max_retries))
        async def send():
            for attempt in range(retries+1):
                try:
                    response=await self._client.request("POST" if body is not None else "GET",self.base_url.rstrip('/')+path,headers=self._headers(idempotency_key=key,request_id=request_id),content=json.dumps(body).encode() if body is not None else None)
                    if on_response: on_response(ResponseMetadata(response.status_code,dict(response.headers),response.headers.get("x-request-id")))
                    if response.is_success: return response.json()
                    failure=_error(response.status_code,response.content,dict(response.headers))
                    if attempt>=retries or response.status_code not in (429,502,503,504) and not (response.status_code==409 and response.headers.get("retry-after")): raise failure
                    try: wait=float(response.headers.get("retry-after",.25*2**attempt))
                    except ValueError: wait=.25*2**attempt
                except self._httpx.TransportError:
                    if attempt>=retries: raise
                    wait=.25*2**attempt
                await asyncio.sleep(max(.1,wait))
        return await asyncio.wait_for(send(),self.timeout if timeout is None else timeout)
    async def search(self,**kwargs): return await super().search(**kwargs)
    async def dossier(self,**kwargs): return await super().dossier(**kwargs)
    async def chat(self,**kwargs): return await super().chat(**kwargs)
    async def search_companies(self,**kwargs): return await super().search_companies(**kwargs)
    async def company_dossier(self,**kwargs): return await super().company_dossier(**kwargs)
    async def reverse_image(self,**kwargs): return await super().reverse_image(**kwargs)
    async def vin(self,**kwargs): return await super().vin(**kwargs)
    async def batch(self,operations,**kwargs): return await super().batch(operations,**kwargs)
    async def create_job(self,**kwargs): return await super().create_job(**kwargs)
    async def get_job(self,job_id,**kwargs): return await super().get_job(job_id,**kwargs)
    async def cancel_job(self,job_id,**kwargs): return await super().cancel_job(job_id,**kwargs)
    async def list_jobs(self,**kwargs): return await super().list_jobs(**kwargs)
    async def job_result(self,job_id,**kwargs):
        job=(await self.get_job(job_id,**kwargs))["job"]
        if job["status"]!="succeeded": raise DeepSearchError(job.get("error") or "Job not complete",status=409,code="job_not_succeeded",body=job)
        return job.get("result")
    async def all_jobs(self,**options):
        cursor=None
        while True:
            page=await self.list_jobs(cursor=cursor,**options)
            for job in page["jobs"]: yield job
            if not page.get("has_more"): break
            cursor=page["next_cursor"]
    async def _sse(self,path,body=None,*,timeout=None,request_id=None,idempotency_key=None,on_response=None):
        duration=self.timeout if timeout is None else timeout
        if duration<=0: raise ValueError("timeout must be positive")
        deadline=asyncio.get_running_loop().time()+duration
        stream=self._sse_connection(path,body,timeout=duration,request_id=request_id,idempotency_key=idempotency_key,on_response=on_response)
        try:
            while True:
                remaining=deadline-asyncio.get_running_loop().time()
                if remaining<=0: raise asyncio.TimeoutError("DeepSearch stream timed out")
                try: event=await asyncio.wait_for(stream.__anext__(),remaining)
                except StopAsyncIteration: break
                yield event
        finally: await stream.aclose()
    async def _sse_connection(self,path,body=None,*,timeout=None,request_id=None,idempotency_key=None,on_response=None):
        async with self._client.stream("POST" if body is not None else "GET",self.base_url.rstrip('/')+path,headers={**self._headers(request_id=request_id,idempotency_key=idempotency_key),"Accept":"text/event-stream"},content=json.dumps(body).encode() if body is not None else None,timeout=self.timeout if timeout is None else timeout) as response:
            if not response.is_success: raise _error(response.status_code,await response.aread(),dict(response.headers))
            if "text/event-stream" not in response.headers.get("content-type",""): raise DeepSearchError("Expected SSE",status=response.status_code,code="invalid_stream")
            if on_response: on_response(ResponseMetadata(response.status_code,dict(response.headers),response.headers.get("x-request-id")))
            parser=SSEParser(require_terminal="/events" not in path)
            async for chunk in response.aiter_bytes():
                for event in parser.feed(chunk): yield event
            for event in parser.feed(b"",final=True): yield event
    async def stream(self,operation,input,**options):
        paths={"search":"search","dossier":"dossier","chat":"chat","entity_search":"entity/search","entity_dossier":"entity/dossier","reverse_image":"reverse-image","vin":"vin"}
        if operation not in paths: raise ValueError("Unknown operation")
        async for event in self._sse("/api/v1/"+paths[operation],{**input,"format":"sse"},**options): yield event
    async def job_events(self,job_id,*,after=None,follow=False,**options):
        query=urlencode({k:v for k,v in {"after":after,"follow":"1" if follow else None}.items() if v is not None})
        async for event in self._sse(f"/api/v1/jobs/{quote(job_id,safe='')}/events?{query}",**options): yield event

async def async_mpp_research(input, *, payment_transport, base_url="https://mpp.deepsearch.app"):
    """The caller owns the asynchronous payment transport and authorization."""
    response = await payment_transport(base_url.rstrip('/')+"/v1/research", method="POST", headers={"Content-Type":"application/json"}, body=json.dumps(dict(input)).encode())
    try:
        content = await response.aread() if hasattr(response, "aread") else response.content
        if not 200 <= response.status_code < 300: raise _error(response.status_code, content, dict(response.headers))
        return json.loads(content)
    finally:
        if hasattr(response, "aclose"): await response.aclose()
