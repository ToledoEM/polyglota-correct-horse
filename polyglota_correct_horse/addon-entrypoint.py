"""Home Assistant entry point: options.json to environment, drop root, start."""

import json
import os

UID = 1000

with open("/data/options.json", encoding="utf-8") as file:
    options = json.load(file)

env = dict(os.environ)
# Only the ingress proxy and the container's own health check may connect.
env["ALLOWED_CLIENTS"] = "172.30.32.2,127.0.0.1"
env["RANDOM_ORG_API_KEY"] = options.get("random_org_api_key") or ""
env["PASSWORD_MANAGER_URL"] = options.get("password_manager_url") or ""

os.setgroups([])
os.setgid(UID)
os.setuid(UID)
os.execvpe("python", ["python", "-m", "app"], env)  # noqa: S606, S607
