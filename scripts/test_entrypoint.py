#!/usr/bin/env python3
"""The Home Assistant app must drop root and accept only the ingress proxy.

    python scripts/test_entrypoint.py
"""

from __future__ import annotations

import io
import json
import os
import runpy
import unittest
from pathlib import Path
from unittest import mock

SCRIPT = Path(__file__).resolve().parent.parent / "polyglota_correct_horse" / "addon-entrypoint.py"
KEY = "00000000-aaaa-bbbb-cccc-5ec2e75ec2e7"


class Entrypoint(unittest.TestCase):
    def start(self, options: dict, environment: dict[str, str] | None = None) -> dict[str, str]:
        """Run the script without changing this process. Returns the server's environment."""
        system = mock.Mock()
        opened = mock.Mock(return_value=io.StringIO(json.dumps(options)))
        names = ("setgroups", "setgid", "setuid", "execvpe")
        with (
            mock.patch.multiple(os, **{name: getattr(system, name) for name in names}),
            mock.patch.dict(os.environ, environment or {}),
            mock.patch("builtins.open", opened),
        ):
            runpy.run_path(str(SCRIPT))
        self.assertEqual(opened.call_args.args, ("/data/options.json",))
        self.calls = system.mock_calls
        return self.calls[-1].args[2]

    def test_drops_root_before_the_server_starts(self) -> None:
        env = self.start({"random_org_api_key": KEY})
        # After setuid the process may no longer change its groups, so the order matters.
        self.assertEqual(
            self.calls,
            [
                mock.call.setgroups([]),
                mock.call.setgid(1000),
                mock.call.setuid(1000),
                mock.call.execvpe("python", ["python", "-m", "app"], env),
            ],
        )

    def test_only_the_proxy_and_the_health_check_may_connect(self) -> None:
        env = self.start({}, {"ALLOWED_CLIENTS": "1.2.3.4", "PATH": "/app/bin"})
        self.assertEqual(env["ALLOWED_CLIENTS"], "172.30.32.2,127.0.0.1")
        self.assertEqual(env["PATH"], "/app/bin")

    def test_options(self) -> None:
        address = "https://vault.example/"
        env = self.start({"random_org_api_key": KEY, "password_manager_url": address})
        self.assertEqual(env["RANDOM_ORG_API_KEY"], KEY)
        self.assertEqual(env["PASSWORD_MANAGER_URL"], address)

    def test_empty_options(self) -> None:
        for options in ({}, {"random_org_api_key": None, "password_manager_url": None}):
            with self.subTest(options):
                env = self.start(options)
                self.assertEqual(env["RANDOM_ORG_API_KEY"], "")
                self.assertEqual(env["PASSWORD_MANAGER_URL"], "")


if __name__ == "__main__":
    unittest.main()
