import test from 'node:test';
import assert from 'node:assert/strict';
import {
  getDateKey,
  getDurations,
  nextBreakPhase,
  parseQuickTask,
  subjectLabel,
  validateTaskInput,
} from '../src/model.js';

test('date keys use local calendar fields', () => {
  assert.equal(getDateKey(new Date(2026, 6, 12, 23, 30)), '2026-07-12');
});

test('custom durations use saved minutes', () => {
  const durations = getDurations({ customFocusMinutes: 40, customShortBreakMinutes: 8, customLongBreakMinutes: 25 }, 'custom');
  assert.deepEqual(durations, { focus: 2400, shortBreak: 480, longBreak: 1500 });
});

test('long break is selected at the configured interval', () => {
  assert.equal(nextBreakPhase(4, 4), 'long_break');
  assert.equal(nextBreakPhase(3, 4), 'short_break');
  assert.equal(nextBreakPhase(0, 4), 'short_break');
});

test('quick add reads one optional subject', () => {
  assert.deepEqual(parseQuickTask(' 阅读两篇 #英语 '), { title: '阅读两篇', subject: 'english' });
  assert.deepEqual(parseQuickTask('#写作 改初稿'), { title: '改初稿', subject: '写作' });
  assert.deepEqual(parseQuickTask('学 C#语法'), { title: '学 C#语法', subject: 'other' });
  assert.deepEqual(parseQuickTask('#英语'), { title: '#英语', subject: 'other' });
});

test('subjects accept built-in labels and the user\'s own names', () => {
  assert.equal(subjectLabel('math'), '数学');
  assert.equal(subjectLabel('写作'), '写作');
  const input = { title: '改初稿', target: 1, preset: '25-5' };
  assert.equal(validateTaskInput({ ...input, subject: '数学' }).subject, 'math');
  assert.equal(validateTaskInput({ ...input, subject: '写作' }).subject, '写作');
  assert.throws(() => validateTaskInput({ ...input, title: ' ', subject: '数学' }), /任务名称/);
});
