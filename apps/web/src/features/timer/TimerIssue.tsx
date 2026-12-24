import type { OfflineOperationQueue } from '../../sync/queue';
import { TimerReconciliation } from './TimerReconciliation';
import type { TimerReconciliationModel } from './timer-view-model';

export function TimerIssue({ model, queue, onMessage }: {
  model: TimerReconciliationModel;
  queue: OfflineOperationQueue;
  onMessage: (message: string) => void;
}) {
  return <TimerReconciliation
    model={model}
    onAdopt={async () => {
      await queue.acknowledgeTimerIssue(model.operationId);
      onMessage('已保留当前计时状态');
    }}
    onRetry={async () => {
      await queue.retryTimerOperation(model.operationId);
      onMessage(`已重新提交${model.attemptedAction}操作`);
    }}
    onSwitch={async () => {
      // The page already shows the active timer; only the notice remains.
      await queue.acknowledgeTimerIssue(model.operationId);
    }}
  />;
}
