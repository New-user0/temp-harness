"""Test double installed only in a fresh disposable virtual environment."""
import json
import os
from types import SimpleNamespace


class Rejected(Exception):
    status_code = 400


class Unauthorized(Exception):
    status_code = 401


class TachyonLangchainClient:
    attempted_primary = False

    def __init__(self, *, model_name, max_tokens, timeout, max_retries, temperature, extra_body=None):
        assert os.environ["TACHYON_USE_API_GATEWAY"] == "true"
        if os.environ["TACHYON_CONSUMER_KEY"] == "missing-token":
            raise KeyError("access_token")
        if os.environ["TACHYON_CONSUMER_KEY"] == "rejected":
            raise Unauthorized("TAC006 " + os.environ["TACHYON_CONSUMER_SECRET"])
        assert os.environ["TACHYON_CONSUMER_KEY"] == "fixture-key"
        assert os.environ["TACHYON_CONSUMER_SECRET"] == "fixture-secret"
        assert os.environ["TACHYON_USECASE_ID"] == "fixture-case"
        assert os.environ["TACHYON_API_KEY"] == "fixture-key"
        assert os.environ["TACHYON_APIGEE_URL"] == "https://gateway.example.test/token"
        assert os.environ["TACHYON_CHAT_COMPLETION_BASE_URL"].endswith("/openai/v1")
        assert os.path.isfile(os.environ["TACHYON_CERT_PATH"])
        assert not os.environ.get("NEO4J_MCP_TOKEN")
        assert max_retries == 0 and timeout in (30, 120, 900)
        if model_name.startswith("gpt-"):
            assert extra_body is None
        else:
            assert extra_body["max_tokens"] == max_tokens
        self.name = model_name
        self.temp = temperature

    async def ainvoke(self, messages, **kwargs):
        last = next(i for i in reversed(range(len(messages))) if messages[i]["role"] == "user")
        question = messages[last]["content"]
        if question == "Reply with the single word OK.":
            assert self.temp == 0.3
            return SimpleNamespace(content="OK")
        if self.name == "claude-opus-4-5@20251101":
            TachyonLangchainClient.attempted_primary = True
            raise Rejected("TAC006")
        if self.name == "claude-4-5-sonnet@20250929":
            assert TachyonLangchainClient.attempted_primary
        assert not any("fixture-secret" in str(m) for m in messages)
        answers = [m for m in messages[last+1:] if m["role"] == "tool"]
        if "GraphTest" in question:
            steps = [
                ("investigate", {"query": "Inventory", "sources": ["neo4j", "jira"]}),
                ("mcp_search", {"source": "neo4j", "keyword": "schema"}),
                ("mcp_call", {"source": "neo4j", "tool": "get_schema", "argumentsJson": "{}"}),
            ]
            if len(answers) < len(steps):
                name, args = steps[len(answers)]
                assert name in [t["function"]["name"] for t in kwargs["tools"]]
                return SimpleNamespace(content="", tool_calls=[
                    {"id": "call_" + str(len(answers)), "name": name, "args": args}
                ])
            assert [a["tool_call_id"] for a in answers] == ["call_0", "call_1", "call_2"]
            assert all(v in json.dumps(answers) for v in ["FixtureData", "get_schema", "Inventory", "unavailable"])
            return SimpleNamespace(content=[{"type": "text", "text": "Graph evidence checked"}])
        return SimpleNamespace(content="Tachyon fixture reply", usage_metadata={"input_tokens": 9, "output_tokens": 4})
