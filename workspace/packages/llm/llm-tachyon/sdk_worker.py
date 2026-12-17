"""Local stdio adapter for the internally distributed Tachyon LangChain SDK."""
import asyncio
import base64
from contextlib import contextmanager, redirect_stdout
from functools import lru_cache
import json
import os
from pathlib import Path
import ssl
import sys
from tempfile import TemporaryDirectory


@contextmanager
def certificate():
    # Keep inline certificate data out of project files and avoid replacing a mounted CA.
    inline = os.environ.pop("TACHYON_CERT_B64", "").strip()
    with TemporaryDirectory(prefix="orbit-ca-") as folder:
        if inline:
            pem = (inline.encode() if inline.startswith("-----BEGIN CERTIFICATE-----")
                   else base64.b64decode(inline, validate=True))
            path = Path(folder, "ca.pem")
            path.write_bytes(pem)
            os.environ["TACHYON_CERT_PATH"] = str(path)
        ssl.create_default_context(cafile=os.environ["TACHYON_CERT_PATH"])
        yield


def client_factory(client_class):
    @lru_cache(maxsize=20)
    def get(model, timeout, temperature, ceiling, raw, enqueue):
        options = {}
        if raw:
            options["max_tokens"] = ceiling
        if enqueue:
            options["enqueue"] = True
        return client_class(model_name=model, timeout=timeout, max_tokens=ceiling,
                            temperature=temperature, max_retries=0,
                            **({"extra_body": options} if options else {}))
    return get


def classify(exc):
    # Do not send exception strings, response bodies, keys or headers to the parent.
    status = getattr(exc, "status_code", None) or getattr(getattr(exc, "response", None), "status_code", None)
    detail = str(exc) + str(getattr(exc, "body", ""))
    name = type(exc).__name__
    if status in (401, 403) or name in ("AuthenticationError", "PermissionDeniedError"):
        return "AUTH"
    if isinstance(exc, KeyError) and "access_token" in detail:
        return "AUTH"
    if status == 424 or any(code in detail for code in ("TAC010", "TAC011", "TAC012")):
        return "CONTENT_REFUSED"
    # The SDK may return a submission receipt in place of a completed long job.
    if isinstance(exc, TypeError) and "choices" in detail and "submission_id" in detail:
        return "SERVER"
    if "TAC006" in detail or status in (502, 503, 504):
        return "SERVER"
    if status == 429:
        return "RATE_LIMIT"
    if status == 408 or name in ("ConnectTimeout", "ReadTimeout", "TimeoutError", "APITimeoutError"):
        return "TIMEOUT"
    if name in ("APIConnectionError", "ConnectionError"):
        return "TRANSPORT"
    return "SDK_ERROR"


async def complete(get_client, request):
    body = request["body"]
    raw = "max_tokens" in body
    ceiling = body["max_tokens" if raw else "max_completion_tokens"]
    enqueue = request["tier"] == "long" and bool(os.environ.get("SUBMISSION_RESPONSE_URL"))
    model = get_client(body["model"], request["timeout"], body["temperature"], ceiling, raw, enqueue)
    options = {k: body[k] for k in ("tools", "stop") if body.get(k)}
    # LangChain accepts role dictionaries and preserves tool_call_id on tool results.
    messages = [{**m, "content": m.get("content") or ""} for m in body["messages"]]
    response = await model.ainvoke(messages, **options)
    if getattr(response, "invalid_tool_calls", None):
        return {"error": "INVALID_TOOL_ARGUMENTS"}
    content = response.content
    if isinstance(content, list):
        content = "".join(b if isinstance(b, str) else b.get("text", "")
                          for b in content if isinstance(b, str) or isinstance(b, dict) and b.get("type") == "text")
    metadata = getattr(response, "response_metadata", {}) or {}
    additional = getattr(response, "additional_kwargs", {}) or {}
    if additional.get("refusal") or metadata.get("finish_reason") == "content_filter":
        return {"error": "CONTENT_REFUSED"}
    tools = [{"id": t["id"], "type": "function", "function": {
        "name": t["name"], "arguments": json.dumps(t["args"], ensure_ascii=False)}}
        for t in (getattr(response, "tool_calls", None) or [])]
    if not tools:
        tools = additional.get("tool_calls") or []
    reason = metadata.get("finish_reason") or "stop"
    if tools and reason == "stop":
        reason = "tool_calls"
    result = {"choices": [{"finish_reason": reason, "message": {
        "role": "assistant", "content": content, "tool_calls": tools}}]}
    usage = getattr(response, "usage_metadata", None)
    if usage and "input_tokens" in usage and "output_tokens" in usage:
        result["usage"] = {"prompt_tokens": usage["input_tokens"], "completion_tokens": usage["output_tokens"]}
    return {"result": result}


async def serve(client_class, output):
    get_client = client_factory(client_class)
    tasks = {}

    async def respond(request):
        try:
            reply = await complete(get_client, request)
        except Exception as exc:
            reply = {"error": classify(exc)}
        output.write(json.dumps({"id": request["id"], **reply}) + "\n")
        output.flush()

    while line := await asyncio.to_thread(sys.stdin.buffer.readline):
        request = json.loads(line)
        key = request["id"]
        if request.get("cancel"):
            if key in tasks:
                tasks[key].cancel()
            continue
        tasks[key] = asyncio.create_task(respond(request))
        tasks[key].add_done_callback(lambda _, key=key: tasks.pop(key, None))
    for task in tasks.values():
        task.cancel()


def main():
    if sys.version_info < (3, 12):
        return 10
    # Reserve stdout for structured responses. Never forward SDK debug logs.
    output = sys.stdout
    with redirect_stdout(sys.stderr):
        with certificate():
            from tachyon_sdk.adapters.langchain.langchain_client import TachyonLangchainClient
            if "--probe" in sys.argv:
                request = json.loads(sys.stdin.buffer.readline())
                try:
                    reply = asyncio.run(complete(client_factory(TachyonLangchainClient), request))
                    if "error" in reply:
                        result = reply["error"]
                    else:
                        message = reply["result"]["choices"][0]["message"]
                        result = "OK" if (message["content"] or message["tool_calls"]) else "EMPTY_RESPONSE"
                except Exception as exc:
                    result = classify(exc)
                print(result, file=output)
            elif "--check" not in sys.argv:
                asyncio.run(serve(TachyonLangchainClient, output))
    return 0


if __name__ == "__main__":
    try:
        sys.exit(main())
    except ImportError:
        sys.exit(11)
    except (OSError, ValueError, KeyError):
        sys.exit(12)
    except Exception:
        sys.exit(13)
