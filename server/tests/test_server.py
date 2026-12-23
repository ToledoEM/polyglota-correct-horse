import json
import logging
import runpy

import httpx
import pytest
import uvicorn
from fastapi.testclient import TestClient

from app.main import create_app
from app.random_org import MAX_BYTES, MAX_KEYS, MAX_PER_MINUTE, RandomOrg, RandomOrgError, Sources
from app.settings import Settings

KEY = "00000000-aaaa-bbbb-cccc-5ec2e75ec2e7"
OWN_KEY = "11111111-aaaa-bbbb-cccc-0123456789ab"


class Clock:
    now = 1000.0

    def __call__(self) -> float:
        return self.now


def answer(count: int, delay: int = 0, bits_left: int = 200_000) -> dict:
    return {
        "jsonrpc": "2.0",
        "result": {
            "random": {"data": [i % 256 for i in range(count)]},
            "bitsLeft": bits_left,
            "requestsLeft": 900,
            "advisoryDelay": delay,
        },
        "id": 1,
    }


def make(handler, clock=None) -> RandomOrg:
    client = httpx.Client(transport=httpx.MockTransport(handler))
    return RandomOrg(KEY, client, clock or Clock())


def echo(request: httpx.Request) -> httpx.Response:
    return httpx.Response(200, json=answer(json.loads(request.content)["params"]["n"]))


@pytest.fixture
def static(tmp_path):
    (tmp_path / "index.html").write_text("<div id=root></div>")
    return tmp_path


def app_client(static, random_org=None, **kwargs) -> TestClient:
    sources = Sources(KEY, lambda key: random_org) if random_org else None
    return TestClient(create_app(Settings(static_dir=static, **kwargs), sources))


def test_health_page_and_headers(static):
    client = app_client(static)
    assert client.get("/api/health").json()["status"] == "ok"
    page = client.get("/")
    assert "root" in page.text
    assert "frame-ancestors 'self'" in page.headers["content-security-policy"]
    assert page.headers["referrer-policy"] == "no-referrer"


def test_config_never_contains_key(static):
    client = app_client(static, random_org_key=KEY, password_manager_url="https://v.example")
    response = client.get("/api/config")
    assert response.json()["randomOrg"] is True
    assert response.json()["passwordManagerUrl"] == "https://v.example"
    assert KEY not in response.text


def test_random_not_configured(static):
    assert app_client(static).get("/api/config").json()["randomOrg"] is False
    response = app_client(static).post("/api/random", json={"count": 4})
    assert response.status_code == 401
    assert "needs an API key" in response.json()["error"]


def test_own_key_is_used_instead_of_the_server_key(static):
    used = []

    def handler(request: httpx.Request) -> httpx.Response:
        params = json.loads(request.content)["params"]
        used.append(params["apiKey"])
        if "n" not in params:
            return httpx.Response(200, json={"result": {"requestsLeft": 9, "bitsLeft": 80}})
        return echo(request)

    def client_for(key: str) -> RandomOrg:
        return RandomOrg(key, httpx.Client(transport=httpx.MockTransport(handler)), Clock())

    client = TestClient(create_app(Settings(static_dir=static), Sources(KEY, client_for)))
    own = {"X-Random-Org-Key": OWN_KEY}
    assert client.post("/api/random", json={"count": 1}).status_code == 200
    assert client.post("/api/random", json={"count": 1}, headers=own).status_code == 200
    usage = client.post("/api/random/usage", headers=own)
    assert usage.json() == {"requestsLeft": 9, "bitsLeft": 80}
    assert used == [KEY, OWN_KEY, OWN_KEY]
    bad = client.post("/api/random/usage", headers={"X-Random-Org-Key": "nonsense"})
    assert bad.status_code == 422
    assert "nonsense" not in bad.text
    assert len(used) == 3


def test_refused_key_is_explained(static):
    refused = make(lambda r: httpx.Response(200, json={"error": {"code": 400, "message": KEY}}))
    response = app_client(static, refused).post("/api/random/usage")
    assert response.status_code == 400
    assert "does not accept" in response.json()["error"]
    assert KEY not in response.text


def test_error_code_from_random_org_is_not_repeated(static):
    odd = make(lambda r: httpx.Response(200, json={"error": {"code": "<b>odd</b>"}}))
    response = app_client(static, odd).post("/api/random", json={"count": 1})
    assert response.status_code == 502
    assert response.json() == {"error": "random.org refused the request"}


def test_number_of_keys_in_memory_is_limited():
    made = []
    sources = Sources("", lambda key: made.append(key) or object())
    keys = [f"{i:08d}-aaaa-bbbb-cccc-0123456789ab" for i in range(MAX_KEYS + 1)]
    for key in keys:
        sources.get(key)
    sources.get(keys[-1])
    assert len(made) == MAX_KEYS + 1
    sources.get(keys[0])
    assert len(made) == MAX_KEYS + 2


def test_random_ok(static):
    client = app_client(static, make(echo))
    assert client.post("/api/random", json={"count": 4}).json() == {"bytes": [0, 1, 2, 3]}


@pytest.mark.parametrize("count", [0, -1, MAX_BYTES + 1, "x"])
def test_random_size_cap(static, count):
    client = app_client(static, make(echo))
    assert client.post("/api/random", json={"count": count}).status_code == 422


def test_cross_site_is_refused(static):
    client = app_client(static, make(echo))
    response = client.post(
        "/api/random", json={"count": 4}, headers={"sec-fetch-site": "cross-site"}
    )
    assert response.status_code == 403


def test_allowed_clients(static):
    assert app_client(static, allowed_clients=frozenset({"1.2.3.4"})).get("/").status_code == 403
    allowed = app_client(static, allowed_clients=frozenset({"testclient"}))
    assert allowed.get("/").status_code == 200
    forged = {"x-forwarded-for": "1.2.3.4"}
    blocked = app_client(static, allowed_clients=frozenset({"1.2.3.4"}))
    assert blocked.get("/", headers=forged).status_code == 403


def test_rate_limit():
    clock = Clock()
    source = make(echo, clock)
    for _ in range(MAX_PER_MINUTE):
        source.bytes(1)
    with pytest.raises(RandomOrgError) as error:
        source.bytes(1)
    assert error.value.reason == "rate"
    clock.now += 61
    assert source.bytes(1) == [0]


def test_advisory_delay(static):
    clock = Clock()
    source = make(lambda r: httpx.Response(200, json=answer(1, delay=2500)), clock)
    source.bytes(1)
    response = app_client(static, source).post("/api/random", json={"count": 1})
    assert response.status_code == 429
    assert response.headers["retry-after"] == "3"
    clock.now += 3
    assert source.bytes(1) == [0]


def test_quota_exhausted_then_retried():
    clock = Clock()
    source = make(lambda r: httpx.Response(200, json=answer(1, bits_left=4)), clock)
    source.bytes(1)
    with pytest.raises(RandomOrgError, match="quota"):
        source.bytes(1)
    clock.now += 601
    assert source.bytes(1) == [0]


def boom(request):
    raise httpx.ConnectTimeout(f"timeout sending {request.content!r}")


BAD_DATA = answer(4)
BAD_DATA["result"]["random"]["data"] = [1, 2, 300, 4]
# In Python True is also an int, but it is not a random byte.
BOOLEANS = answer(4)
BOOLEANS["result"]["random"]["data"] = [True, False, True, True]


@pytest.mark.parametrize(
    "handler",
    [
        boom,
        lambda r: httpx.Response(503, text=KEY),
        lambda r: httpx.Response(200, text="not json"),
        lambda r: httpx.Response(200, json=[]),
        lambda r: httpx.Response(200, json={"error": {"code": 503, "message": KEY}}),
        lambda r: httpx.Response(200, json={"result": {}}),
        lambda r: httpx.Response(200, json=answer(3)),
        lambda r: httpx.Response(200, json=BAD_DATA),
        lambda r: httpx.Response(200, json=BOOLEANS),
        lambda r: httpx.Response(200, json={"error": KEY}),
    ],
)
def test_failures_are_clean_and_do_not_leak(static, caplog, handler):
    caplog.set_level(logging.DEBUG)
    response = app_client(static, make(handler)).post("/api/random", json={"count": 4})
    assert response.status_code == 502
    assert KEY not in response.text
    assert KEY not in caplog.text


def test_settings(tmp_path):
    key_file = tmp_path / "key"
    key_file.write_text(f"{KEY}\n")
    settings = Settings.from_env({"RANDOM_ORG_API_KEY_FILE": str(key_file)})
    assert settings.random_org_key == KEY
    assert KEY not in repr(settings)
    with pytest.raises(ValueError, match="single value"):
        Settings.from_env({"RANDOM_ORG_API_KEY": "label: value"})
    with pytest.raises(ValueError, match="http"):
        Settings.from_env({"PASSWORD_MANAGER_URL": "javascript:alert(1)"})


@pytest.mark.parametrize(
    "result", [None, {}, {"requestsLeft": 9}, {"requestsLeft": KEY, "bitsLeft": 80}]
)
def test_bad_usage_answer_does_not_leak(static, result):
    source = make(lambda r: httpx.Response(200, json={"result": result}))
    response = app_client(static, source).post("/api/random/usage")
    assert response.status_code == 502
    assert response.json() == {"error": "unexpected answer from random.org"}


@pytest.mark.parametrize("count", [0, MAX_BYTES + 1])
def test_client_checks_the_size_before_it_calls(count):
    with pytest.raises(RandomOrgError) as error:
        make(boom).bytes(count)
    assert error.value.reason == "count"


def test_usage_still_works_when_the_quota_is_used_up():
    def handler(request: httpx.Request) -> httpx.Response:
        if json.loads(request.content)["method"] == "getUsage":
            return httpx.Response(200, json={"result": {"requestsLeft": 0, "bitsLeft": 0}})
        return httpx.Response(200, json=answer(1, bits_left=0))

    source = make(handler)
    source.bytes(1)
    with pytest.raises(RandomOrgError, match="quota"):
        source.bytes(1)
    assert source.usage() == {"requestsLeft": 0, "bitsLeft": 0}


def test_one_key_does_not_block_another():
    def client_for(key: str) -> RandomOrg:
        return make(lambda r: httpx.Response(200, json=answer(1, delay=60_000)))

    sources = Sources(KEY, client_for)
    sources.get().bytes(1)
    with pytest.raises(RandomOrgError, match="wait"):
        sources.get().bytes(1)
    assert sources.get(OWN_KEY).bytes(1) == [0]


def test_caching(static):
    (static / "assets").mkdir()
    (static / "assets" / "app.js").write_text("1")
    client = app_client(static, make(echo))
    assert client.get("/").headers["cache-control"] == "no-cache"
    assert client.get("/api/config").headers["cache-control"] == "no-store"
    random = client.post("/api/random", json={"count": 1})
    assert random.headers["cache-control"] == "no-store"
    # Built files have a hash in their name, so the browser may keep them.
    assert "cache-control" not in client.get("/assets/app.js").headers


def test_refused_client_gets_the_security_headers_and_no_api(static):
    client = app_client(static, make(echo), allowed_clients=frozenset({"1.2.3.4"}))
    for response in (client.get("/api/config"), client.post("/api/random", json={"count": 1})):
        assert response.status_code == 403
        assert response.text == "Forbidden"
        assert "default-src 'none'" in response.headers["content-security-policy"]


@pytest.mark.parametrize("path", ["/docs", "/redoc", "/openapi.json", "/../pyproject.toml"])
def test_nothing_else_is_served(static, path):
    assert app_client(static).get(path).status_code == 404


def test_settings_from_the_environment():
    defaults = Settings.from_env({})
    assert str(defaults.static_dir) == "/app/web"
    assert defaults.random_org_key == defaults.password_manager_url == ""
    assert defaults.allowed_clients == frozenset()
    settings = Settings.from_env(
        {
            "RANDOM_ORG_API_KEY": f" {KEY} ",
            "RANDOM_ORG_API_KEY_FILE": "/does/not/exist",
            "PASSWORD_MANAGER_URL": "https://vault.example/#/login",
            "ALLOWED_CLIENTS": "172.30.32.2, 127.0.0.1,",
        }
    )
    assert settings.random_org_key == KEY
    assert settings.password_manager_url == "https://vault.example/#/login"
    assert settings.allowed_clients == {"172.30.32.2", "127.0.0.1"}


@pytest.mark.parametrize("url", ["vault.example", "https://", "file:///etc/passwd"])
def test_settings_refuse_other_addresses(url):
    with pytest.raises(ValueError, match="PASSWORD_MANAGER_URL"):
        Settings.from_env({"PASSWORD_MANAGER_URL": url})


@pytest.mark.parametrize(
    ("env", "host", "port"),
    [({}, "0.0.0.0", 8000), ({"HOST": "127.0.0.1", "PORT": "9000"}, "127.0.0.1", 9000)],  # noqa: S104
)
def test_start(static, monkeypatch, env, host, port):
    started = {}
    monkeypatch.setattr(uvicorn, "run", lambda app, **options: started.update(options, app=app))
    for name in ("HOST", "PORT"):
        monkeypatch.delenv(name, raising=False)
    for name, value in {"STATIC_DIR": str(static), **env}.items():
        monkeypatch.setenv(name, value)
    runpy.run_module("app", run_name="__main__")
    assert (started["host"], started["port"]) == (host, port)
    # With proxy headers a client could pretend to be the Home Assistant proxy.
    assert started["proxy_headers"] is False
    # The access log would hold the address of everyone who opens the page.
    assert started["access_log"] is False
    assert TestClient(started["app"]).get("/api/health").json()["status"] == "ok"
