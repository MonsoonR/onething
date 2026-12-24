export const SUBJECTS = {
  math: '数学',
  english: '英语',
  politics: '政治',
  '408': '408',
  other: '其他',
};

export const PRESETS = {
  '25-5': '25 / 5',
  '50-10': '50 / 10',
  custom: '自定义',
};

export const DEFAULT_SETTINGS = {
  defaultPreset: '50-10',
  customFocusMinutes: 40,
  customShortBreakMinutes: 8,
  customLongBreakMinutes: 20,
  longBreakInterval: 4,
  soundEnabled: true,
  notificationsEnabled: false,
};

/** Built-in subjects are stored by key; anything else is the user's own text. */
export function subjectLabel(subject) {
  return Object.hasOwn(SUBJECTS, subject) ? SUBJECTS[subject] : subject;
}

export function subjectValue(label) {
  const clean = String(label ?? '').trim();
  if (!clean) return 'other';
  return Object.keys(SUBJECTS).find((key) => SUBJECTS[key] === clean) ?? clean;
}

/** "阅读两篇 #英语" becomes a title and a subject. */
export function parseQuickTask(text) {
  const value = String(text ?? '').trim();
  const match = value.match(/(?:^|\s)[#＃]([^\s#＃]{1,50})(?=\s|$)/);
  if (!match) return { title: value, subject: 'other' };
  const title = value.replace(match[0], ' ').replace(/\s+/g, ' ').trim();
  return title
    ? { title, subject: subjectValue(match[1]) }
    : { title: value, subject: 'other' };
}

export function getDateKey(date = new Date()) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function getIsoDateKey(iso) {
  return getDateKey(new Date(iso));
}

export function getDurations(settings, preset) {
  if (preset === '25-5') return { focus: 25 * 60, shortBreak: 5 * 60, longBreak: 20 * 60 };
  if (preset === '50-10') return { focus: 50 * 60, shortBreak: 10 * 60, longBreak: 20 * 60 };
  return {
    focus: Math.max(1, Number(settings.customFocusMinutes) || DEFAULT_SETTINGS.customFocusMinutes) * 60,
    shortBreak: Math.max(1, Number(settings.customShortBreakMinutes) || DEFAULT_SETTINGS.customShortBreakMinutes) * 60,
    longBreak: Math.max(1, Number(settings.customLongBreakMinutes) || DEFAULT_SETTINGS.customLongBreakMinutes) * 60,
  };
}

export function nextBreakPhase(completedPomodoros, interval) {
  return completedPomodoros > 0 && completedPomodoros % interval === 0 ? 'long_break' : 'short_break';
}

export function formatDuration(seconds) {
  const safe = Math.max(0, Math.round(seconds));
  const hours = Math.floor(safe / 3600);
  const minutes = Math.floor((safe % 3600) / 60);
  if (hours) return `${hours} 小时${minutes ? ` ${minutes} 分钟` : ''}`;
  if (minutes) return `${minutes} 分钟`;
  return `${safe} 秒`;
}

export function validateTaskInput(input) {
  const title = String(input.title ?? '').trim();
  const target = Number(input.target);
  const subject = subjectValue(input.subject);
  if (!title || title.length > 60) throw new Error('任务名称需为 1–60 个字符');
  if (!Number.isInteger(target) || target < 1 || target > 12) throw new Error('预计番茄数需为 1–12');
  if (subject.length > 50) throw new Error('科目不能超过 50 个字符');
  if (!Object.hasOwn(PRESETS, input.preset)) throw new Error('请选择计时模式');
  return { title, subject, target, preset: input.preset };
}
