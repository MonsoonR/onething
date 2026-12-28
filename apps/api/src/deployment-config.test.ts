import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const root = resolve(import.meta.dirname, '../../..');
const read = (path: string) => readFileSync(resolve(root, path), 'utf8');

describe('self-hosted deployment configuration', () => {
  it('prepares a fresh Compose host and verifies the admin before opening the public entry', () => {
    const script = read('scripts/compose-install.sh');
    for (const entry of ['data 10001', 'backups 10001', 'caddy-data 1000', 'caddy-config 1000'])
      expect(script).toContain('prepare_dir ' + entry);
    expect(script).toContain('APP_ORIGIN=https://$domain');
    expect(script).toContain('cmp -s - .env');
    expect(script).toMatch(/compose_preflight[\s\S]*up -d .*--wait .*api web[\s\S]*account.js init[\s\S]*account_status\) == initialized[\s\S]*up -d .*--wait .*backup caddy/);
    expect(script).not.toMatch(/kubectl|--password|chmod 777/);
  });

  it('downloads the matching release before stopping writes, and backs up before switching', () => {
    const images = read('scripts/lib/compose-images.sh');
    expect(images).toContain("'%s/monsoonr/kaoyan-pomodoro-%s:sha-%s'");
    expect(read('scripts/compose-install.sh')).toContain('[[ -e .git ]] || build=1');
    const script = read('scripts/compose-update.sh');
    expect(script).toMatch(/pull_release "\$registry"[\s\S]*compose stop api backup[\s\S]*backup\.sh pre-update[\s\S]*use_release "\$registry"[\s\S]*up -d .*--wait .*api web backup/);
    expect(script).not.toMatch(/kubectl|:latest/);
  });

  it('publishes nothing without the reviewed Traefik overlay', () => {
    const compose = read('compose.yml');
    expect(compose).not.toMatch(/kubectl|kubernetes/i);
    expect(compose).not.toMatch(/^\s+ports:|network_mode:\s*host/m);
    expect(read('deploy/traefik/compose.override.yml')).toMatch(/ports: !override\s+- "10\.42\.1\.1:18080:80"/);
    expect((compose.match(/logging: \*bounded-logging/g) ?? [])).toHaveLength(4);
    expect(compose).toContain('max-size: "10m"');
  });

  it('uses online SQLite backup, integrity checks, locking and safe retention', () => {
    const backup = read('docker/backup/scripts/backup.sh');
    const retention = read('docker/backup/scripts/retention.sh');
    expect(backup).toMatch(/\.backup/);
    expect(backup).toMatch(/integrity_check/);
    expect(backup).toMatch(/flock/);
    expect(backup).not.toMatch(/\bcp\s+[^\n]*sqlite/);
    expect(retention).toMatch(/RETENTION_DAYS:=30/);
    expect(retention).toMatch(/-mtime "\+\$RETENTION_DAYS"/);
    expect(retention).toMatch(/kaoyan-/);
  });

  it('makes restore strict, traversal-safe and rollback-capable', () => {
    const restore = read('scripts/restore.sh');
    expect(restore).toContain('set -Eeuo pipefail');
    expect(restore).toMatch(/pre-restore/);
    expect(restore).toMatch(/rollback/i);
    expect(restore).not.toMatch(/realpath -e "\$requested"/);
    expect(restore).toMatch(/\/backups\/\$name/);
    expect(restore).toMatch(/integrity_check/);
  });

  it('makes Kubernetes the default resumable update entrypoint with safe execution', () => {
    const update = read('scripts/update.sh');
    const k8sUpdate = read('scripts/k8s-update.sh');
    const adminInit = read('scripts/k8s-admin-init.sh');
    expect(update).toContain('scripts/k8s-update.sh');
    expect(update).not.toMatch(/docker compose/);
    expect(k8sUpdate).toContain('action="plan"');
    expect(k8sUpdate).toMatch(/--status/);
    expect(k8sUpdate).toMatch(/--resume/);
    expect(k8sUpdate).toContain('STATE_CONFIGMAP="kaoyan-update-state"');
    expect(k8sUpdate).toMatch(/requires --confirm-context/);
    expect(k8sUpdate).toMatch(/--migration-check-passed/);
    expect(k8sUpdate).toMatch(/must not use latest/);
    expect(k8sUpdate).toMatch(/sha-\(\[0-9a-f\]\{40\}\)@sha256/);
    expect(k8sUpdate).toMatch(/scale deployment kaoyan-web --replicas=0/);
    expect(k8sUpdate).toMatch(/scale deployment kaoyan-api --replicas=0/);
    expect(k8sUpdate.indexOf('scale deployment kaoyan-web --replicas=0')).toBeLessThan(
      k8sUpdate.indexOf('scale deployment kaoyan-api --replicas=0'),
    );
    expect(k8sUpdate).toMatch(/create job --from=cronjob\/kaoyan-backup/);
    expect(k8sUpdate).toMatch(/No image rollback, SQLite restore or down migration was attempted/);
    for (const script of [k8sUpdate, adminInit]) {
      expect(script).toContain('automountServiceAccountToken: false');
      expect(script).toContain('allowPrivilegeEscalation: false');
      expect(script).toContain('drop: ["ALL"]');
      expect(script).not.toContain('hostPath:');
    }
    expect(adminInit).toContain('dist/cli/account.js", "init"');
  });

  it('keeps Kubernetes database restore explicit, stopped, PVC-scoped and non-restarting', () => {
    const restore = read('scripts/k8s-restore-backup.sh');
    expect(restore).toContain('mode="plan"');
    expect(restore).toMatch(/--execute requires --confirm-restore/);
    expect(restore).toMatch(/API replicas.*"0"/);
    expect(restore).toMatch(/Web replicas.*"0"/);
    expect(restore).toContain('claimName: kaoyan-data');
    expect(restore).toContain('claimName: kaoyan-backups');
    expect(restore).toContain('deploy.sagirii.me/node-id');
    expect(restore).toContain('guilyrh');
    expect(restore).not.toContain('hostPath:');
    expect(restore).not.toMatch(/k scale deployment/);
    expect(restore).not.toMatch(/k set image/);
    expect(restore).toMatch(/PRAGMA integrity_check/);
    expect(restore).toMatch(/stat -c '%u:%g:%a'/);
  });

  it('serializes maintenance and database backup replacement', () => {
    const update = read('scripts/legacy-compose-update.sh');
    const restore = read('scripts/restore.sh');
    const restoreDb = read('docker/backup/scripts/restore-db.sh');
    for (const script of [update, restore]) {
      expect(script).toContain('.maintenance.lock');
      expect(script).toMatch(/flock/);
    }
    expect(restoreDb).toContain('.backup.lock');
    expect(restoreDb).toMatch(/flock/);
  });

  it('sets defensive no-store headers for exact and nested API paths', () => {
    for (const path of ['Caddyfile', 'Caddyfile.test', 'deploy/traefik/Caddyfile.traefik']) {
      const caddy = read(path);
      expect(caddy).toMatch(/@api path \/api \/api\/\*/);
      expect(caddy).toMatch(/header @api Cache-Control "no-store"/);
    }
  });

  it('keeps the internal proxy aligned with the original headers and one trusted API hop', () => {
    const internal = read('deploy/traefik/Caddyfile.traefik');
    expect(internal).toContain('http://{$DOMAIN} {');
    expect(internal).toContain('trusted_proxies static 10.42.0.0/16');
    expect(internal).toContain('trusted_proxies_strict');
    expect(internal).toContain('header_up X-Forwarded-For {client_ip}');
    expect(internal).toContain('header_up X-Forwarded-Proto https');
    expect(internal).toContain(read('Caddyfile').split('{$DOMAIN} {')[1]!.split('reverse_proxy @api')[0]!);
  });
});
