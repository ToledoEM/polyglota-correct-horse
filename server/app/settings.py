"""Configuration from environment variables."""

import os
from collections.abc import Mapping
from dataclasses import dataclass, field
from pathlib import Path
from urllib.parse import urlsplit


def _http_url(name: str, value: str) -> str:
    parts = urlsplit(value)
    if parts.scheme not in ("http", "https") or not parts.hostname:
        raise ValueError(f"{name} must be an http:// or https:// URL")
    return value


@dataclass(frozen=True)
class Settings:
    static_dir: Path
    # repr=False: the key must not show up in logs or tracebacks.
    random_org_key: str = field(default="", repr=False)
    password_manager_url: str = ""
    allowed_clients: frozenset[str] = frozenset()

    @classmethod
    def from_env(cls, env: Mapping[str, str] = os.environ) -> "Settings":
        key = env.get("RANDOM_ORG_API_KEY", "").strip()
        key_file = env.get("RANDOM_ORG_API_KEY_FILE", "").strip()
        if not key and key_file:
            key = Path(key_file).read_text("utf-8").strip()
        if any(ch.isspace() for ch in key):
            raise ValueError("the random.org API key must be a single value without spaces")
        manager = env.get("PASSWORD_MANAGER_URL", "").strip()
        clients = env.get("ALLOWED_CLIENTS", "").split(",")
        return cls(
            static_dir=Path(env.get("STATIC_DIR", "/app/web")),
            random_org_key=key,
            password_manager_url=_http_url("PASSWORD_MANAGER_URL", manager) if manager else "",
            allowed_clients=frozenset(c.strip() for c in clients if c.strip()),
        )
