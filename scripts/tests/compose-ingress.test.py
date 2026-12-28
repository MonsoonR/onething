"""Exercise the real Compose merge locally. No Docker engine or running services needed."""
import copy
import json
import os
from pathlib import Path
import shutil
import subprocess
import sys
import tempfile
import unittest

ROOT = Path(__file__).resolve().parents[2]
CHECK = ROOT / "scripts/lib/check-compose-ingress.py"


class IngressTest(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        temp = tempfile.TemporaryDirectory()
        cls.addClassCleanup(temp.cleanup)
        cls.directory = Path(temp.name).resolve()
        shutil.copy(ROOT / "compose.yml", cls.directory)
        for name in ("compose.override.yml", "Caddyfile.traefik"):
            shutil.copy(ROOT / "deploy/traefik" / name, cls.directory)
        (cls.directory / ".env").write_text(
            "DOMAIN=focus.example.com\nAPP_ORIGIN=https://focus.example.com\n"
            "CADDY_EMAIL=admin@example.com\nCOMPOSE_PROJECT_NAME=onething\n",
            encoding="utf-8",
        )
        cls.model = cls.render("-f", "compose.yml", "-f", "compose.override.yml")

    @classmethod
    def render(cls, *flags):
        env = {k: v for k, v in os.environ.items() if not k.startswith("COMPOSE_")
               and k not in {"DOMAIN", "CADDY_EMAIL", "APP_ORIGIN"}}
        data = subprocess.check_output(
            ["docker", "compose", "--env-file", ".env", *flags,
             "--profile", "*", "config", "--format", "json"],
            cwd=cls.directory, env=env,
        )
        return json.loads(data)

    def accepts(self, model):
        result = subprocess.run(
            [sys.executable, "-X", "utf8", str(CHECK)], cwd=self.directory,
            input=json.dumps(model).encode(), capture_output=True,
        )
        self.assertNotIn(b"admin@example.com", result.stdout + result.stderr)
        return result.returncode == 0

    def test_effective_files(self):
        self.assertTrue(self.accepts(self.model))
        self.assertEqual(self.render(), self.model)
        base = self.render("-f", "compose.yml")
        self.assertFalse(any(s.get("ports") for s in base["services"].values()))
        self.assertFalse(self.accepts(base))

    def test_rejects_drift(self):
        for case in ("public", "ipv6", "udp", "extra", "host", "mount", "writable",
                     "wrong-type", "duplicate", "wrong-origin", "missing", "wrong-project"):
            with self.subTest(case=case):
                config = copy.deepcopy(self.model)
                services = config["services"]
                caddy = services["caddy"]
                port = caddy["ports"][0]
                mount = next(v for v in caddy["volumes"] if v["target"] == "/etc/caddy/Caddyfile")
                if case == "public":
                    port.pop("host_ip")
                elif case == "ipv6":
                    port["host_ip"] = "::"
                elif case == "udp":
                    port["protocol"] = "udp"
                elif case == "extra":
                    services["api"]["ports"] = [dict(port, published="443")]
                elif case == "host":
                    services["web"]["network_mode"] = "host"
                elif case == "mount":
                    mount["source"] = str(self.directory / "Caddyfile")
                elif case == "writable":
                    mount["read_only"] = False
                elif case == "wrong-type":
                    mount["type"] = "volume"
                elif case == "duplicate":
                    caddy["volumes"].append(mount)
                elif case == "wrong-origin":
                    services["api"]["environment"]["APP_ORIGIN"] = "http://focus.example.com"
                elif case == "missing":
                    services.pop("backup")
                else:
                    config["name"] = "another-project"
                self.assertFalse(self.accepts(config))


if __name__ == "__main__":
    unittest.main()
