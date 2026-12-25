import { ChangePasswordRequestSchema, type Device } from '@kaoyan/contracts';
import { ChevronDown, Laptop, LogOut, Pencil } from 'lucide-react';
import { type FormEvent, useCallback, useEffect, useState } from 'react';
import { Block } from '../../components/Block';
import { useConfirm } from '../../components/Confirm';
import { useRuntime, useRuntimeSnapshot } from '../../runtime/runtime-context';
import { AuthRequiredError, SyncClientError } from '../../sync/errors';

/** Older devices stay folded away. */
const SHOWN_DEVICES = 3;

function readableError(error: unknown): string {
  if (error instanceof SyncClientError) {
    if (error.code === 'INVALID_CURRENT_PASSWORD') return '当前密码不正确。';
    if (error.code === 'CURRENT_DEVICE') return '当前设备请使用“退出当前设备”。';
    if (error.code === 'NETWORK_ERROR') return '网络连接失败，已保留当前设备列表。';
    return '操作暂时无法完成，请稍后重试。';
  }
  return '操作失败，请稍后重试。';
}

function formatTime(value: string): string {
  return new Intl.DateTimeFormat('zh-CN', {
    dateStyle: 'medium', timeStyle: 'short',
  }).format(new Date(value));
}

export function AccountPanel() {
  const runtime = useRuntime();
  const { session, username, authMode } = useRuntimeSnapshot();
  const [devices, setDevices] = useState<readonly Device[]>([]);
  const [compact, setCompact] = useState(() => window.matchMedia?.('(max-width: 899px)').matches ?? false);
  useEffect(() => {
    const media = window.matchMedia?.('(max-width: 899px)');
    const update = () => setCompact(media.matches);
    media?.addEventListener('change', update);
    return () => media?.removeEventListener('change', update);
  }, []);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [renaming, setRenaming] = useState<string | null>(null);
  const [deviceName, setDeviceName] = useState('');
  const [passwords, setPasswords] = useState({ current: '', next: '', confirm: '' });
  const [passwordBusy, setPasswordBusy] = useState(false);
  const reportError = (reason: unknown) => {
    if (reason instanceof AuthRequiredError ||
      (reason instanceof SyncClientError && reason.code === 'AUTH_REQUIRED'))
      void runtime.authenticationRequired();
    setError(readableError(reason));
  };

  const refresh = useCallback(async () => {
    if (authMode !== 'authenticated') return;
    setLoading(true);
    setError('');
    try {
      setDevices(await runtime.api.listDevices());
    } catch (reason) {
      reportError(reason);
    } finally {
      setLoading(false);
    }
  }, [authMode, runtime]);

  useEffect(() => { void refresh(); }, [refresh]);

  const saveName = async (event: FormEvent, deviceId: string) => {
    event.preventDefault();
    setError('');
    try {
      await runtime.api.renameDevice(deviceId, deviceName);
      setRenaming(null);
      setNotice('设备名称已更新。');
      await refresh();
    } catch (reason) { reportError(reason); }
  };

  const revoke = async (device: Device) => {
    if (device.isCurrent) return;
    setError('');
    try {
      await runtime.api.revokeDevice(device.id);
      setNotice('设备已退出。');
      await refresh();
    } catch (reason) { reportError(reason); }
  };

  const logoutOthers = async () => {
    setError('');
    try {
      await runtime.api.logoutOtherDevices();
      setNotice('其他设备已全部退出。');
      await refresh();
    } catch (reason) { reportError(reason); }
  };

  const changePassword = async (event: FormEvent) => {
    event.preventDefault();
    setError('');
    setNotice('');
    const parsed = ChangePasswordRequestSchema.safeParse({
      currentPassword: passwords.current,
      newPassword: passwords.next,
      confirmPassword: passwords.confirm,
    });
    if (!parsed.success) {
      setError(passwords.next !== passwords.confirm
        ? '两次输入的新密码不一致。'
        : '密码长度需为 12–128 个字符。');
      return;
    }
    setPasswordBusy(true);
    try {
      await runtime.api.changePassword(
        passwords.current,
        passwords.next,
        passwords.confirm,
      );
      setPasswords({ current: '', next: '', confirm: '' });
      setNotice('密码已修改，其他设备需要重新登录。');
      await refresh();
    } catch (reason) { reportError(reason); }
    finally { setPasswordBusy(false); }
  };

  const { ask, dialog } = useConfirm();
  const listed = [...devices].sort((left, right) => Number(right.isCurrent) - Number(left.isCurrent));
  const row = (device: typeof devices[number]) => (
    <article className="device-row" key={device.id}>
      <Laptop size={20} />
      <div className="device-row__main">
        {renaming === device.id ? (
          <form className="inline-form" onSubmit={(event) => saveName(event, device.id)}>
            <label className="app-field"><span>设备名称</span><input
              autoFocus maxLength={100} required value={deviceName}
              onChange={(event) => setDeviceName(event.target.value)}
            /></label>
            <button className="button button--primary button--small" type="submit">保存</button>
            <button className="button button--ghost button--small" type="button" onClick={() => setRenaming(null)}>取消</button>
          </form>
        ) : (
          <><strong>{device.name}{device.isCurrent ? '（当前设备）' : ''}</strong>
            {device.name !== `${device.browser} · ${device.operatingSystem}` ? <span>{device.browser} · {device.operatingSystem}</span> : null}
            <small>最近活跃 {formatTime(device.lastActiveAt)}</small></>
        )}
      </div>
      {renaming !== device.id ? <div className="device-row__actions">
        <button className="icon-button" type="button" aria-label={`重命名：${device.name}`} onClick={() => { setRenaming(device.id); setDeviceName(device.name); }}><Pencil size={16} /></button>
        {!device.isCurrent ? <button className="button button--danger-ghost button--small" type="button" onClick={() => ask({ title: `退出“${device.name}”？`, detail: '那台设备需要重新登录。', action: '确认退出', run: () => void revoke(device) })}>退出设备</button> : null}
      </div> : null}
    </article>
  );

  return (
    <Block title="账号与设备">
      {dialog}
      <div className="account-status" aria-live="polite">
        {notice ? <p className="form-success" role="status">{notice}</p> : null}
        {error ? <p className="form-error" role="alert">{error}</p> : null}
      </div>
      <div className="card">
        <div className="card__title">
          <div>
            <h3>{username ?? '当前用户'}{session?.user.role === 'admin' ? <span className="role-label">管理员</span> : null}</h3>
            {session ? null : <p>当前无法联网。恢复网络并重新登录后，可查看设备列表。</p>}
          </div>
          <button className="button button--danger-ghost" type="button" onClick={() => void runtime.logout()}><LogOut size={17} />退出当前设备</button>
        </div>
      </div>
      <details className={compact ? 'card card--rows fold' : 'card'} open={!compact}>
        <summary hidden={!compact}><strong>登录过的设备{listed.length ? ' · ' + listed.length : ''}</strong><ChevronDown size={18} aria-hidden="true" /></summary>
        <div className="card__title">
          {!compact ? <h3>登录过的设备</h3> : null}
          <button className="button button--outline button--small" type="button" onClick={() => ask({ title: '退出其他所有设备？', detail: '除了这台，其他设备都需要重新登录。', action: '全部退出', run: () => void logoutOthers() })} disabled={authMode !== 'authenticated'}>退出其他所有设备</button>
        </div>
        <div className="device-list" aria-busy={loading}>
          {listed.slice(0, SHOWN_DEVICES).map(row)}
          {listed.length > SHOWN_DEVICES ? <details className="fold device-more">
            <summary><strong>其余 {listed.length - SHOWN_DEVICES} 台</strong><ChevronDown size={18} aria-hidden="true" /></summary>
            {listed.slice(SHOWN_DEVICES).map(row)}
          </details> : null}
          {loading ? <p role="status">正在刷新设备…</p> : null}
        </div>
      </details>
      <details className="card card--rows fold">
        <summary><strong>修改密码</strong><ChevronDown size={18} aria-hidden="true" /></summary>
        <form className="password-form" onSubmit={changePassword}>
          <p className="muted">修改后，其他设备需要重新登录。</p>
          <div className="form-grid">
            <label className="app-field"><span>当前密码</span><input type="password" autoComplete="current-password" minLength={12} maxLength={128} required value={passwords.current} onChange={(event) => setPasswords({ ...passwords, current: event.target.value })} /></label>
            <label className="app-field"><span>新密码</span><input type="password" autoComplete="new-password" minLength={12} maxLength={128} required value={passwords.next} onChange={(event) => setPasswords({ ...passwords, next: event.target.value })} /></label>
            <label className="app-field"><span>确认新密码</span><input type="password" autoComplete="new-password" minLength={12} maxLength={128} required value={passwords.confirm} onChange={(event) => setPasswords({ ...passwords, confirm: event.target.value })} /></label>
          </div>
          <button className="button button--primary" type="submit" disabled={passwordBusy}>{passwordBusy ? '正在修改…' : '修改密码'}</button>
        </form>
      </details>
    </Block>
  );
}
