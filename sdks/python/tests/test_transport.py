import hashlib
import hmac
import io
import json
import unittest
from unittest.mock import patch
from urllib.error import HTTPError
from deepsearch_app import DeepSearchClient, DeepSearchError, mpp_research, verify_webhook
from deepsearch_app.client import SSEParser

class Response(io.BytesIO):
    status=200
    headers={"Content-Type":"application/json", "X-Request-Id":"fixture-request"}

class TransportTests(unittest.TestCase):
    def test_fragmented_unicode_and_newline_variants(self):
        for newline in ("\n", "\r\n", "\r"):
            parser=SSEParser()
            data=("id: 5"+newline+'data: {"type":"text",'+newline+'data: "delta":"Çağrı 🌍"}'+newline*2+'data: {"type":"done"}'+newline*2).encode()
            events=[]
            for byte in data: events.extend(parser.feed(bytes([byte])))
            events.extend(parser.feed(b"",final=True))
            self.assertEqual(events[0]["delta"],"Çağrı 🌍")
            self.assertEqual(events[0]["event_id"],"5")
    def test_terminal_error_and_disconnect_are_errors(self):
        for payload,code in ((b'data: {"type":"error","message":"provider failed"}\n\n',"stream_error"),(b'data: {oops}\n\n',"invalid_stream_payload"),(b'data: {"type":"text","delta":"partial"}\n\n',"stream_disconnected")):
            parser=SSEParser()
            with self.assertRaises(DeepSearchError) as error:
                list(parser.feed(payload));list(parser.feed(b"",final=True))
            self.assertEqual(error.exception.code,code)
    def test_unterminated_oversized_frame_is_rejected(self):
        with self.assertRaises(DeepSearchError): list(SSEParser().feed(b'data: '+b'x'*1048576))
    def test_json_retries_use_one_key_and_report_headers(self):
        requests=[];metadata=[]
        def opener(req,**kwargs):
            requests.append(req)
            if len(requests)==1: raise HTTPError(req.full_url,503,"pending",{},io.BytesIO(b'{"error":{"code":"pending"}}'))
            return Response(b'{"object":"search_result"}')
        with patch("deepsearch_app.client.time.sleep"):
            result=DeepSearchClient("key",opener=opener).search(query="Ada",on_response=metadata.append)
        self.assertEqual(result["object"],"search_result")
        self.assertEqual(requests[0].headers["Idempotency-key"],requests[1].headers["Idempotency-key"])
        self.assertEqual(metadata[-1].request_id,"fixture-request")
    def test_stream_is_never_restarted_and_closes_on_early_exit(self):
        responses=[]
        def opener(req,**kwargs):
            response=Response(b'data: {"type":"text","delta":"partial"}\n\ndata: {"type":"done"}\n\n');response.headers={"Content-Type":"text/event-stream"};responses.append(response);return response
        stream=DeepSearchClient("key",opener=opener).stream("search",{"query":"Ada"})
        self.assertEqual(next(stream)["delta"],"partial");stream.close()
        self.assertTrue(responses[0].closed);self.assertEqual(len(responses),1)
    def test_webhook_verifies_exact_bytes_and_age(self):
        body=b'{"type":"job.succeeded"}';mac=hmac.new(b"secret",b"100."+body,hashlib.sha256).hexdigest()
        self.assertTrue(verify_webhook(body,"t=100,v1="+mac,"secret",now=100))
        self.assertFalse(verify_webhook(body+b" ","t=100,v1="+mac,"secret",now=100))
        self.assertFalse(verify_webhook(body,"t=100,v1="+mac,"secret",now=500))
    def test_mpp_transport_remains_caller_owned(self):
        calls=[];response=Response(b'{"report":"stored"}')
        def payment(url,**kwargs): calls.append((url,kwargs));return response
        self.assertEqual(mpp_research({"query":"public research"},payment_transport=payment)["report"],"stored")
        self.assertNotIn("Authorization",calls[0][1]["headers"])
        self.assertTrue(response.closed)

if __name__=="__main__": unittest.main()
