"""Validate docker compose config JSON without disclosing its environment."""
import json
from pathlib import Path
import sys


def require(condition, message):
    if not condition:
        sys.exit("入口检查失败：" + message)


def check(model):
    services = model["services"]
    require(model["name"] == "onething", "项目名必须为 onething")
    require(set(services) == {"caddy", "web", "api", "backup"}, "服务集合异常")
    ports = []
    for name, service in services.items():
        require(service.get("network_mode") != "host", "禁止使用 host 网络")
        for port in service.get("ports", []):
            ports.append((name, port.get("host_ip"), str(port.get("published")),
                          port.get("target"), port.get("protocol")))
    require(ports == [("caddy", "10.42.1.1", "18080", 80, "tcp")],
            "只允许 caddy 发布 10.42.1.1:18080 → 80/tcp")
    caddy = services["caddy"]
    mounts = [v for v in caddy["volumes"] if v["target"] == "/etc/caddy/Caddyfile"]
    require(len(mounts) == 1 and mounts[0]["type"] == "bind"
            and mounts[0].get("read_only") is True
            and mounts[0]["source"] == str(Path.cwd() / "Caddyfile.traefik"),
            "Caddyfile.traefik 必须以只读方式挂载到 /etc/caddy/Caddyfile")
    domain = caddy["environment"]["DOMAIN"]
    require(domain and services["api"]["environment"]["APP_ORIGIN"] == "https://" + domain,
            "APP_ORIGIN 必须是与 DOMAIN 一致的 HTTPS 地址")


if __name__ == "__main__":
    try:
        check(json.load(sys.stdin))
    except (ValueError, KeyError, TypeError, AttributeError):
        sys.exit("入口检查失败：无法解析完整的 Compose 配置")
