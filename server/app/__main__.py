"""Entry point: python -m app"""

import os

import uvicorn

from .main import create_app
from .settings import Settings

if __name__ == "__main__":
    uvicorn.run(
        create_app(Settings.from_env()),
        host=os.environ.get("HOST", "0.0.0.0"),  # noqa: S104 - container port
        port=int(os.environ.get("PORT", "8000")),
        access_log=False,
        # Use the peer address itself for ALLOWED_CLIENTS, not a forwarded header.
        proxy_headers=False,
        server_header=False,
    )
