# syntax=docker/dockerfile:1

# --- UI: lint + tests ---   docker build --target web-test .
# The UI is the same for every architecture, so build it without emulation.
FROM --platform=$BUILDPLATFORM node:26-slim@sha256:a74d637856659a6f5bb7e8e815a0c9c0be1901711ae0d0279c1e8a53e8d0c27e AS web-deps
WORKDIR /src/web
COPY web/package.json web/package-lock.json ./
RUN npm ci --no-audit --no-fund
COPY web/ ./

FROM web-deps AS web-test
# Leaves coverage/lcov.info in the image for CI.
RUN npm run lint && npm test -- --coverage

FROM web-deps AS web-build
RUN npm run build

# --- Server: lint + tests ---   docker build --target server-test .
FROM python:3.15-slim-bookworm@sha256:d774b04182cb28e408cc2857045ca7de23fcd4e813e901ea7c7038c0f43c8017 AS server-deps
COPY --from=ghcr.io/astral-sh/uv:0.8@sha256:1d31be550ff927957472b2a491dc3de1ea9b5c2d319a9cea5b6a48021e2990a6 /uv /usr/local/bin/uv
WORKDIR /app/server
COPY server/pyproject.toml server/uv.lock ./
RUN uv sync --frozen --no-dev

FROM server-deps AS server-test
RUN uv sync --frozen
COPY server/ ./
RUN uv run ruff check . && uv run ruff format --check . \
    && uv run pytest --cov=app --cov-report=term --cov-report=lcov:coverage/lcov.info

# --- Runtime ---
FROM python:3.15-slim-bookworm@sha256:d774b04182cb28e408cc2857045ca7de23fcd4e813e901ea7c7038c0f43c8017 AS runtime
WORKDIR /app/server
COPY --from=server-deps /app/server/.venv ./.venv
COPY server/app ./app
COPY --from=web-build /src/web/dist /app/web
COPY LICENSE NOTICE /app/
RUN useradd --uid 1000 --no-create-home --shell /usr/sbin/nologin app
ENV PATH="/app/server/.venv/bin:${PATH}" \
    PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    STATIC_DIR=/app/web
USER app
EXPOSE 8000
HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
    CMD ["python", "-c", "import urllib.request; urllib.request.urlopen('http://127.0.0.1:8000/api/health', timeout=4)"]
CMD ["python", "-m", "app"]

# --- Home Assistant add-on ---   docker build --target ha-addon .
FROM runtime AS ha-addon
ARG BUILD_VERSION=dev
LABEL io.hass.type="app" \
      io.hass.version="${BUILD_VERSION}" \
      io.hass.arch="aarch64|amd64"
COPY polyglota_correct_horse/addon-entrypoint.py /addon-entrypoint.py
# Supervisor writes /data/options.json for root only. The entrypoint reads it,
# then switches to the app user before starting the server.
# hadolint ignore=DL3002
USER root
CMD ["python", "/addon-entrypoint.py"]

# Default target
FROM runtime
