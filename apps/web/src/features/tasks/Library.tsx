import type { Task } from '@kaoyan/contracts';
import { Archive, ArchiveRestore, Pencil, Plus } from 'lucide-react';
import { useState } from 'react';
import { subjectLabel } from '../../model.js';

export function Library({ tasks, addedIds, onAdd, onCreate, onEdit, onArchive }: {
  tasks: readonly Task[];
  addedIds: ReadonlySet<string>;
  onAdd: (task: Task) => void;
  onCreate: () => void;
  onEdit: (task: Task) => void;
  onArchive: (task: Task) => void;
}) {
  const [showArchived, setShowArchived] = useState(false);
  const archivedCount = tasks.filter((task) => task.archived).length;
  const visible = tasks.filter((task) => task.archived === showArchived);
  return <div className="stack library">
    <p className="muted">常做的事放在这里，每天一点就能加入清单。</p>
    {visible.length ? <ul>{visible.map((task) => <li key={task.id} className="library__row">
      <div><strong>{task.title}</strong><small>{subjectLabel(task.subject)} · {task.defaultPomodoroTarget} 个番茄</small></div>
      <button className="icon-button" type="button" aria-label={`编辑：${task.title}`} onClick={() => onEdit(task)}><Pencil size={17} /></button>
      <button className="icon-button" type="button" aria-label={`${task.archived ? '恢复' : '归档'}：${task.title}`} onClick={() => onArchive(task)}>{task.archived ? <ArchiveRestore size={17} /> : <Archive size={17} />}</button>
      {!task.archived ? <button className="button button--small button--dark" type="button" disabled={addedIds.has(task.id)} aria-label={`加入今天：${task.title}`} onClick={() => onAdd(task)}>{addedIds.has(task.id) ? '已加入' : '加入今天'}</button> : null}
    </li>)}</ul> : <p>{showArchived ? '没有归档的任务。' : '任务库还是空的。'}</p>}
    <div className="form-actions">
      {archivedCount || showArchived ? <button className="button button--ghost" type="button" onClick={() => setShowArchived((value) => !value)}>{showArchived ? '返回任务库' : `查看已归档（${archivedCount}）`}</button> : null}
      <button className="button button--primary" type="button" onClick={onCreate}><Plus size={17} />新建长期任务</button>
    </div>
  </div>;
}
