"""Minimal random.org client: random bytes from the v4 Basic API.

The bytes are only half of the browser's randomness. The browser XORs them with
its own, so neither random.org nor this server can rebuild a passphrase.
"""

import logging
import re
import threading
import time
from collections import OrderedDict
from collections.abc import Callable

import httpx

ENDPOINT = "https://api.random.org/json-rpc/4/invoke"
MAX_BYTES = 1024
# Requests this app may start per minute, whatever advisoryDelay says.
MAX_PER_MINUTE = 20
MAX_KEYS = 32
KEY_FORMAT = re.compile(r"[0-9a-fA-F]{8}(-[0-9a-fA-F]{4}){3}-[0-9a-fA-F]{12}")

log = logging.getLogger("uvicorn.error")


class RandomOrgError(Exception):
    """Message is safe to show: it never contains the key or random data."""

    def __init__(self, message: str, status: int = 502, retry_after: float = 0) -> None:
        super().__init__(message)
        self.status = status
        self.retry_after = retry_after


class RandomOrg:
    def __init__(
        self,
        key: str,
        client: httpx.Client | None = None,
        clock: Callable[[], float] = time.monotonic,
    ) -> None:
        self._key = key
        self._client = client or httpx.Client(timeout=8)
        self._clock = clock
        self._lock = threading.Lock()
        self._not_before = 0.0
        self._recent: list[float] = []
        self._bits_left: int | None = None
        self._quota_checked = 0.0

    def _reserve(self, count: int) -> None:
        now = self._clock()
        with self._lock:
            if now < self._not_before:
                raise RandomOrgError("random.org asked to wait", 429, self._not_before - now)
            self._recent = [t for t in self._recent if now - t < 60]
            if len(self._recent) >= MAX_PER_MINUTE:
                raise RandomOrgError("too many requests", 429, 60 - (now - self._recent[0]))
            # The quota refills daily, so an exhausted one is retried every 10 minutes.
            if (
                self._bits_left is not None
                and self._bits_left < count * 8
                and now - self._quota_checked < 600
            ):
                raise RandomOrgError(
                    "random.org quota used up", 429, 600 - (now - self._quota_checked)
                )
            self._recent.append(now)

    def bytes(self, count: int) -> list[int]:
        if not 1 <= count <= MAX_BYTES:
            raise RandomOrgError(f"count must be between 1 and {MAX_BYTES}", 422)
        self._reserve(count)
        params = {"n": count, "min": 0, "max": 255, "replacement": True}
        return self._parse(self._call("generateIntegers", params), count)

    def usage(self) -> dict[str, int]:
        """What is left of today's quota. Costs none of it, so it also tests the key."""
        self._reserve(0)
        payload = self._call("getUsage", {})
        try:
            result = payload["result"]
            return {
                "requestsLeft": int(result["requestsLeft"]),
                "bitsLeft": int(result["bitsLeft"]),
            }
        except (KeyError, TypeError, ValueError):
            raise RandomOrgError("unexpected answer from random.org") from None

    def _call(self, method: str, params: dict) -> dict:
        params = {"apiKey": self._key, **params}
        body = {"jsonrpc": "2.0", "method": method, "params": params, "id": 1}
        try:
            response = self._client.post(ENDPOINT, json=body)
            response.raise_for_status()
            payload = response.json()
        except (httpx.HTTPError, ValueError) as error:
            # Only the type: the exception text can quote the request.
            log.warning("random.org request failed: %s", type(error).__name__)
            raise RandomOrgError("random.org is not reachable") from None
        if not isinstance(payload, dict):
            raise RandomOrgError("unexpected answer from random.org")
        if payload.get("error"):
            error = payload["error"]
            code = error.get("code") if isinstance(error, dict) else None
            log.warning("random.org returned error code %s", code)
            if code in (400, 401):
                raise RandomOrgError("random.org does not accept this API key", 400)
            raise RandomOrgError(f"random.org refused the request (code {code})")
        return payload

    def _parse(self, payload: dict, count: int) -> list[int]:
        try:
            result = payload["result"]
            data = result["random"]["data"]
            delay = float(result["advisoryDelay"]) / 1000
            bits_left = int(result["bitsLeft"])
        except (KeyError, TypeError, ValueError):
            raise RandomOrgError("unexpected answer from random.org") from None
        valid = (
            isinstance(data, list)
            and len(data) == count
            and all(type(value) is int and 0 <= value <= 255 for value in data)
        )
        if not valid:
            raise RandomOrgError("unexpected answer from random.org")
        now = self._clock()
        with self._lock:
            self._not_before = max(self._not_before, now + delay)
            self._bits_left = bits_left
            self._quota_checked = now
        return data


class Sources:
    """One client per API key, because delays and quotas belong to the key.

    Keys typed in the browser live only in this process's memory.
    """

    def __init__(self, server_key: str = "", make: Callable[[str], RandomOrg] = RandomOrg) -> None:
        self._server_key = server_key
        self._make = make
        self._lock = threading.Lock()
        self._clients: OrderedDict[str, RandomOrg] = OrderedDict()

    @property
    def has_server_key(self) -> bool:
        return bool(self._server_key)

    def get(self, key: str = "") -> RandomOrg:
        if key and not KEY_FORMAT.fullmatch(key):
            raise RandomOrgError("this is not a random.org API key", 422)
        key = key or self._server_key
        if not key:
            raise RandomOrgError("random.org needs an API key", 401)
        with self._lock:
            if key not in self._clients:
                self._clients[key] = self._make(key)
            self._clients.move_to_end(key)
            if len(self._clients) > MAX_KEYS:
                self._clients.popitem(last=False)
            return self._clients[key]
