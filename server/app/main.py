"""Serves the UI, its configuration and the random.org proxy. Stores nothing."""

import math
from collections.abc import Callable

from fastapi import FastAPI, Request
from fastapi.responses import JSONResponse, PlainTextResponse
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, Field

from .random_org import FAILURES, MAX_BYTES, RandomOrg, RandomOrgError, Sources
from .settings import Settings

__version__ = "0.1.1"

# The user's own key, typed in the browser. Without it the server's key is used.
KEY_HEADER = "X-Random-Org-Key"

HEADERS = {
    # frame-ancestors 'self': Home Assistant ingress embeds the page same-origin.
    "Content-Security-Policy": (
        "default-src 'none'; script-src 'self'; style-src 'self'; font-src 'self'; "
        "img-src 'self' data:; connect-src 'self'; base-uri 'none'; form-action 'none'; "
        "frame-ancestors 'self'"
    ),
    "Referrer-Policy": "no-referrer",
    "X-Content-Type-Options": "nosniff",
    "Cross-Origin-Resource-Policy": "same-origin",
}


class RandomRequest(BaseModel):
    count: int = Field(ge=1, le=MAX_BYTES)


def create_app(settings: Settings, sources: Sources | None = None) -> FastAPI:
    app = FastAPI(docs_url=None, redoc_url=None, openapi_url=None)
    sources = sources or Sources(settings.random_org_key)

    @app.middleware("http")
    async def guard(request: Request, call_next):
        client = request.client.host if request.client else ""
        if settings.allowed_clients and client not in settings.allowed_clients:
            response = PlainTextResponse("Forbidden", status_code=403)
        else:
            response = await call_next(request)
        response.headers.update(HEADERS)
        path = request.url.path
        if path.startswith("/api/"):
            response.headers["Cache-Control"] = "no-store"
        elif not path.startswith("/assets/"):
            response.headers["Cache-Control"] = "no-cache"
        return response

    @app.get("/api/health")
    def health() -> dict[str, str]:
        return {"status": "ok", "version": __version__}

    @app.get("/api/config")
    def config() -> dict[str, object]:
        return {
            "version": __version__,
            "randomOrg": sources.has_server_key,
            "passwordManagerUrl": settings.password_manager_url,
        }

    def answer(request: Request, use: Callable[[RandomOrg], object]) -> JSONResponse:
        # Another site must not be able to spend the quota.
        if request.headers.get("sec-fetch-site", "same-origin") not in ("same-origin", "none"):
            return JSONResponse({"error": "cross-site request"}, 403)
        try:
            return JSONResponse(use(sources.get(request.headers.get(KEY_HEADER, ""))))
        except RandomOrgError as error:
            message, status = FAILURES[error.reason]
            headers = {}
            if error.retry_after > 0:
                headers["Retry-After"] = str(math.ceil(error.retry_after))
            return JSONResponse({"error": message}, status, headers)

    @app.post("/api/random")
    def random_bytes(body: RandomRequest, request: Request) -> JSONResponse:
        return answer(request, lambda source: {"bytes": source.bytes(body.count)})

    @app.post("/api/random/usage")
    def random_usage(request: Request) -> JSONResponse:
        return answer(request, lambda source: source.usage())

    app.mount("/", StaticFiles(directory=settings.static_dir, html=True), name="ui")
    return app
