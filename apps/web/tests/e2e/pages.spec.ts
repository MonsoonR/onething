import { expect, test } from '@playwright/test';
import { UserDataExportSchema } from '@kaoyan/contracts';
import { addTask, capture, exit, login, open, password, start, sync } from './support/app';

test('every page works at every size', async ({ browser, page }, testInfo) => {
  const suffix = testInfo.project.name.slice(0, 7);
  const long = `${suffix}超长任务标题${'不会撑破页面'.repeat(6)}`;
  const library = `每天背单词 ${suffix}`;

  await page.addInitScript(() => {
    const counters = window as unknown as { loops: number; cues: number[] };
    counters.loops = 0;
    counters.cues = [];
    const { start, stop } = AudioBufferSourceNode.prototype;
    AudioBufferSourceNode.prototype.start = function (...args) {
      if (this.loop) counters.loops += 1;
      else if (this.buffer) counters.cues.push(this.buffer.duration);
      return start.apply(this, args);
    };
    AudioBufferSourceNode.prototype.stop = function (...args) {
      if (this.loop) counters.loops -= 1;
      return stop.apply(this, args);
    };
  });
  const loops = () => page.evaluate(() => (window as unknown as { loops: number }).loops);
  const cues = () => page.evaluate(() => (window as unknown as { cues: number[] }).cues);
  await page.goto('/');
  await expect(page.getByLabel('用户名')).toBeVisible();
  await capture(page, testInfo, '01-login');
  await login(page);
  await capture(page, testInfo, '02-empty');

  await page.getByRole('button', { name: '从任务库添加' }).click();
  await page.getByRole('button', { name: '新建长期任务' }).click();
  await page.getByLabel('任务名称').fill(library);
  await page.getByLabel('科目').fill('英语');
  await page.getByLabel('预计番茄数').fill('3');
  await page.getByText('25 / 5', { exact: true }).click();
  await page.getByRole('button', { name: '保存任务' }).click();
  await page.getByRole('button', { name: `归档：${library}` }).click();
  await page.getByRole('button', { name: /查看已归档/ }).click();
  await page.getByRole('button', { name: `恢复：${library}` }).click();
  await page.getByRole('button', { name: '返回任务库' }).click();
  await page.getByRole('button', { name: `加入今天：${library}` }).click();
  await expect(page.getByRole('button', { name: `加入今天：${library}` })).toBeDisabled();
  await capture(page, testInfo, '03-library');
  await page.keyboard.press('Escape');

  await addTask(page, long);
  await addTask(page, `改初稿 ${suffix} #写作`);
  await page.getByRole('button', { name: `编辑：改初稿 ${suffix}` }).click();
  await expect(page.getByLabel('科目')).toHaveValue('写作');
  await page.getByLabel('科目').click();
  await expect(page.getByRole('option', { name: '英语' })).toBeVisible();
  await capture(page, testInfo, '04-subjects');
  // Escape closes the list and leaves the form open.
  await page.keyboard.press('Escape');
  await expect(page.getByRole('option')).toHaveCount(0);
  await expect(page.getByLabel('任务名称')).toBeVisible();
  await page.getByRole('button', { name: '上移' }).click();
  await page.getByRole('button', { name: '取消' }).click();
  await expect.poll(async () => {
    const names = await page.locator('.task').allTextContents();
    return names.findIndex((name) => name.includes(long)) -
      names.findIndex((name) => name.includes(`改初稿 ${suffix}`));
  }).toBe(1);
  await page.getByRole('checkbox', { name: `完成：改初稿 ${suffix}` }).click();
  await expect(page.getByRole('checkbox', { name: `完成：改初稿 ${suffix}` })).toBeChecked();
  await capture(page, testInfo, '04-now');

  await page.locator('.task__pick').filter({ hasText: long }).click();
  await page.getByRole('button', { name: '50 分钟' }).click();
  await expect(page.getByRole('button', { name: '50 分钟' })).toHaveAttribute('aria-pressed', 'true');
  await start(page, long);
  await expect(page.getByRole('timer')).toHaveText(/^(50:00|49:)/);
  await expect(page.getByRole('button', { name: '暂停计时器' })).toBeVisible();
  expect(await loops()).toBe(0);
  await page.getByRole('button', { name: '氛围：静音' }).click();
  await page.getByText('微调', { exact: true }).click();
  await page.getByRole('button', { name: '雨声', exact: true }).click();
  await expect.poll(loops).toBeGreaterThan(0);
  const rain = await loops();
  await page.getByRole('button', { name: '海浪', exact: true }).click();
  await expect.poll(loops).toBeGreaterThan(rain);
  const both = await loops();
  // The sea rides on the recording.
  await expect.poll(() => page.locator('.scene__swell').first().evaluate((sea) =>
    sea.getAnimations().some((animation) => animation.effect?.getTiming().iterations === Infinity))).toBe(true);
  await page.getByLabel('海浪大小').fill('0.3');
  await expect(page.getByLabel('海浪大小')).toHaveAttribute('aria-valuetext', '轻浪');
  // The waves are as high as the sound is loud.
  const waves = () => page.locator('.scene').evaluate((scene) => scene.style.getPropertyValue('--waves'));
  expect(await waves()).toBe('0.3');
  await expect(page.getByLabel('雨声大小')).toHaveValue('0.5');
  // Louder or softer changes the sound that is on, it does not start another.
  expect(await loops()).toBe(both);
  await page.getByRole('button', { name: '海面', exact: true }).click();
  await expect(page.locator('.find--seal')).toBeVisible();
  await page.getByRole('button', { name: '海豹', exact: true }).click();
  await expect(page.locator('.find--seal')).toHaveCount(0);
  await capture(page, testInfo, '05-scenery');
  await page.getByRole('button', { name: '声音', exact: true }).click();
  await page.getByRole('button', { name: '海岸', exact: true }).click();
  await page.getByLabel('环境音总音量').fill('38');
  await expect(page.locator('.scene')).toHaveCSS('--waves', '0.6');
  await page.getByRole('button', { name: '静音环境音' }).click();
  await expect.poll(loops).toBe(0);
  await page.getByRole('button', { name: '恢复环境音' }).click();
  await expect(page.getByLabel('环境音总音量')).toHaveValue('38');
  await expect.poll(loops).toBeGreaterThan(0);
  await page.getByRole('button', { name: '自动', exact: true }).click();
  await expect(page.getByText(/随本地时段切换/)).toBeVisible();
  await capture(page, testInfo, '05-focus');
  if (page.viewportSize()!.width > 860) {
    await expect.poll(() => page.evaluate(() => {
      const panel = document.querySelector('.panel--mood')!.getBoundingClientRect();
      return ['.field__task', '.dock'].every((selector) =>
        document.querySelector(selector)!.getBoundingClientRect().right < panel.left);
    })).toBe(true);
  }
  await page.getByText('微调', { exact: true }).click();
  await capture(page, testInfo, '05-mix');
  const sky = () => page.locator('.field').evaluate((field) => getComputedStyle(field).backgroundColor);
  const day = await sky();
  await page.emulateMedia({ colorScheme: 'dark' });
  await expect.poll(sky).not.toBe(day);
  await page.emulateMedia({ colorScheme: 'light' });
  await page.evaluate(() => {
    const notice = document.createElement('div');
    notice.className = 'pwa-notice';
    notice.innerHTML = '<span>新内容已准备好。当前计时不会中断。</span><button>稍后</button>';
    document.body.append(notice);
  });
  expect(await page.evaluate(() => {
    const notice = document.querySelector('.pwa-notice')!.getBoundingClientRect();
    const controls = document.querySelector('.dock')!.getBoundingClientRect();
    return notice.bottom <= controls.top || notice.top >= controls.bottom;
  })).toBe(true);
  await page.evaluate(() => document.querySelector('.pwa-notice')!.remove());
  await page.keyboard.press('Escape');
  await expect(page.getByRole('button', { name: '收起' })).toHaveCount(0);
  await page.locator('.field').click({ position: { x: 5, y: 200 } });
  await page.keyboard.press('Space');
  await expect(page.getByRole('button', { name: '继续计时器' })).toBeVisible();
  await expect.poll(loops).toBe(0);
  await page.getByRole('button', { name: '提前退出计时器' }).click();
  await capture(page, testInfo, '06-exit');
  await page.getByRole('button', { name: '继续这一段' }).click();
  await exit(page);
  await expect.poll(cues).toHaveLength(2);
  const [startSound, stopSound] = await cues();
  expect(startSound).toBeCloseTo(0.46, 2);
  expect(stopSound).toBeCloseTo(0.53, 2);

  await page.getByRole('link', { name: '回顾' }).click();
  await expect(page.locator('.timeline li').filter({ hasText: long })).toHaveCount(1);
  await capture(page, testInfo, '07-review');
  const narrow = page.viewportSize()!.width < 900;
  if (narrow) {
    await page.getByRole('link', { name: '分析' }).click();
    await expect(page.getByRole('heading', { name: '时间花在哪' })).toBeVisible();
    await page.getByRole('link', { name: '风景' }).click();
  }
  await page.getByRole('button', { name: '布置海面' }).click();
  await expect(page.locator('#scenery')).toBeInViewport();

  await page.getByRole('link', { name: '设置' }).click();
  await expect(page).toHaveURL(/#\/settings$/);
  await expect(page.getByLabel('自定义专注分钟')).toBeHidden();
  if (narrow) await capture(page, testInfo, '08-timer');
  await page.getByRole('radio', { name: '自定义' }).check({ force: true });
  await expect(page.getByLabel('自定义专注分钟')).toBeVisible();
  if (narrow) {
    await page.getByRole('link', { name: '数据', exact: true }).click();
    await expect(page.getByRole('link', { name: '导出' })).toBeInViewport();
    await page.getByRole('link', { name: '计时', exact: true }).click();
    await expect(page.getByLabel('自定义专注分钟')).toBeVisible();
  }
  await page.getByRole('button', { name: '撤销', exact: true }).click();
  if (narrow) await page.getByRole('link', { name: '账号', exact: true }).click();
  await expect(page.getByRole('heading', { name: '账号与设备' })).toBeVisible();
  await expect(page.getByRole('heading', { name: '数据需要处理' })).toHaveCount(0);
  if (narrow) {
    await expect(page.getByRole('button', { name: '邀请管理' })).toBeInViewport();
    await capture(page, testInfo, '08-account');
    await page.getByText(/^登录过的设备/).click();
  }
  await page.getByRole('button', { name: /重命名：/ }).first().click();
  await page.getByLabel('设备名称').fill('测试设备');
  await page.getByRole('button', { name: '保存', exact: true }).click();
  await expect(page.getByText('设备名称已更新。')).toBeVisible();
  if (narrow) await page.getByRole('link', { name: '外观', exact: true }).click();
  await page.getByText('宋体', { exact: true }).click();
  const loaded = () => page.evaluate(() => [...document.fonts].some((font) =>
    font.family.includes('Noto Serif SC') && font.status === 'loaded'));
  await expect.poll(loaded).toBe(true);
  await page.reload();
  await expect(page.getByRole('radio', { name: '宋体' })).toBeChecked();
  await expect.poll(loaded).toBe(true);
  await page.getByText('手写体', { exact: true }).click();
  // What was put away stays away, and comes back from here.
  await expect(page.getByRole('button', { name: '海豹', exact: true })).toHaveAttribute('aria-pressed', 'false');
  await page.getByRole('button', { name: '海豹', exact: true }).click();
  await expect(page.getByRole('button', { name: '海豹', exact: true })).toHaveAttribute('aria-pressed', 'true');
  await capture(page, testInfo, '08-settings');

  if (narrow) await page.getByRole('link', { name: '账号', exact: true }).click();
  await page.getByRole('button', { name: '邀请管理' }).click();
  await page.getByRole('button', { name: '有效期' }).click();
  await page.getByRole('option', { name: '1 小时', exact: true }).click();
  await page.getByRole('button', { name: '创建邀请链接' }).click();
  const invitation = page.getByRole('dialog', { name: '邀请链接已创建' });
  const url = await invitation.getByLabel('邀请链接').inputValue();
  await invitation.getByRole('button', { name: '关闭' }).click();
  await capture(page, testInfo, '09-invites');

  const context = await browser.newContext({ viewport: page.viewportSize()! });
  const member = await context.newPage();
  await member.goto(url);
  await expect(member.getByLabel('用户名')).toBeVisible();
  await capture(member, testInfo, '10-register');
  await member.getByLabel('用户名').fill(`member-${suffix}-${Date.now()}`);
  await member.getByLabel(/^密码/).fill(password);
  await member.getByLabel('再次输入密码').fill(password);
  await member.getByRole('button', { name: '完成注册' }).click();
  await expect(member.locator('.now')).toBeVisible();
  await expect(member.locator('.task')).toHaveCount(0);
  await open(member, 'settings');
  await expect(member.getByRole('button', { name: '邀请管理' })).toHaveCount(0);
  await open(member, 'invites');
  await expect(member.getByRole('heading', { name: '邀请管理' })).toHaveCount(0);
  await context.close();

  await sync(page);
  const response = await page.request.get('/api/export');
  expect(response.headers()['cache-control']).toBe('no-store');
  const exported = UserDataExportSchema.parse(await response.json());
  expect(exported.tasks.some((task) => task.title === library)).toBe(true);
  expect(JSON.stringify(exported)).not.toMatch(/passwordHash|tokenHash/);
});

test('unfinished tasks from yesterday can be brought into today', async ({ page }, testInfo) => {
  const title = `昨天的事 ${testInfo.project.name}`;
  await page.clock.setSystemTime(Date.now() - 24 * 3_600_000);
  await login(page);
  await addTask(page, title);
  await sync(page);
  await page.clock.setSystemTime(Date.now());
  await page.reload();
  await expect(page.getByText(/昨天剩下 \d+ 件没做完/)).toBeVisible();
  await capture(page, testInfo, '11-leftovers');
  await page.getByRole('button', { name: '带到今天' }).click();
  await expect(page.locator('.task').filter({ hasText: title })).toHaveCount(1);
  await expect(page.getByText(/昨天剩下/)).toHaveCount(0);
});

test('a task starts, moves and goes from where it is in the list', async ({ page }, testInfo) => {
  const name = (index: number) => `列表里第${index}件 ${testInfo.project.name}`;
  await login(page);
  for (let index = 1; index <= 8; index += 1) await addTask(page, name(index));
  const listed = page.locator('.task').filter({ hasText: testInfo.project.name }).filter({ hasText: '列表里第' });
  const order = async () => (await listed.allTextContents()).map((text) => Number(/第(\d)件/.exec(text)![1]));
  const remove = async (index: number) => {
    await page.getByRole('button', { name: `编辑：${name(index)}` }).click();
    await page.getByRole('button', { name: '删除' }).click();
    await expect(listed).toHaveCount(7);
  };

  await remove(2);
  await page.getByRole('button', { name: '撤销' }).click();
  await expect(listed).toHaveCount(8);
  await remove(3);
  // Once the offer to undo is gone, so is the task.
  await expect(page.getByRole('button', { name: '撤销' })).toHaveCount(0, { timeout: 10_000 });
  await page.reload();
  await expect(listed).toHaveCount(7);

  await listed.last().scrollIntoViewIfNeeded();
  const [from, to] = [await listed.nth(6).boundingBox(), await listed.nth(4).boundingBox()];
  await page.mouse.move(from!.x + 90, from!.y + from!.height / 2);
  await page.mouse.down();
  await page.mouse.move(to!.x + 90, to!.y + 4, { steps: 8 });
  await page.mouse.up();
  await expect.poll(order).toEqual([1, 2, 4, 5, 8, 6, 7]);
  await sync(page);
  await page.reload();
  await expect.poll(order).toEqual([1, 2, 4, 5, 8, 6, 7]);

  const width = page.viewportSize()!.width;
  if (width > 860) {
    await listed.last().hover();
    await listed.last().getByRole('button', { name: '直接开始' }).click();
  } else {
    await listed.last().locator('.task__pick').click();
    await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
    // On a phone the start button is out of sight down here, so a bar stands in for it.
    await page.getByRole('button', { name: `${width <= 480 ? '开始' : '开始专注'}：${name(7)}` }).click();
  }
  await expect(page.getByRole('timer')).toBeVisible();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(name(7));
  await exit(page, '任务已完成');
  await expect(page.getByRole('checkbox', { name: `完成：${name(7)}` })).toBeChecked();
});
