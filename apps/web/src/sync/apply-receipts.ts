import type {
  OperationReceipt,
  PushOperationsResponse,
} from '@kaoyan/contracts';
import type { SyncDatabase } from '../db/database';
import type { OperationRow, ReplicaRow } from '../db/types';
import {
  isActiveTimer,
  isTimerProjection,
  replicaKey,
} from '../db/types';
import { ProtocolError } from './errors';
import { projectEntity, projectTimer } from './projector';

function validReceipt(
  receipt: OperationReceipt,
): receipt is Exclude<OperationReceipt, { operationId: null }> {
  return receipt.operationId !== null;
}

async function activeForReplica(
  database: SyncDatabase,
  row: OperationRow,
): Promise<OperationRow[]> {
  return database.operations
    .where('[userId+entityType+entityId]')
    .equals([row.userId, row.entityType, row.entityId])
    .filter(
      (operation) =>
        operation.state === 'pending' || operation.state === 'acknowledged',
    )
    .sortBy('sequence');
}

async function reproject(
  database: SyncDatabase,
  operation: OperationRow,
): Promise<void> {
  const key = replicaKey(
    operation.userId,
    operation.entityType,
    operation.entityId,
  );
  const existing = await database.replicas.get(key);
  if (!existing) throw new Error('Operation replica is missing');
  const active = await activeForReplica(database, operation);
  const projectedValue = operation.entityType === 'activeTimer'
    ? projectTimer(
        isActiveTimer(existing.serverValue) ? existing.serverValue : null,
        active,
      )
    : projectEntity(existing.serverValue, active);
  const next: ReplicaRow = {
    ...existing,
    projectedValue,
    pendingOperationIds: active.map((row) => row.operationId),
  };
  await database.replicas.put(next);
  if (operation.entityType === 'activeTimer') {
    const cache = await database.timerCache.get(operation.userId);
    await database.timerCache.put({
      userId: operation.userId,
      serverTimer: cache?.serverTimer ?? null,
      projectedTimer: isTimerProjection(projectedValue)
        ? projectedValue
        : null,
      serverTime: cache?.serverTime ?? null,
      receivedAt: cache?.receivedAt ?? null,
      clockOffsetMs: cache?.clockOffsetMs ?? null,
      clockUncertaintyMs: cache?.clockUncertaintyMs ?? null,
      pendingOperationIds: active.map((row) => row.operationId),
    });
  }
}

/** What another device did first, or a clock that was slightly ahead. */
const OVERTAKEN = new Set([
  'TIMER_ALREADY_FINALIZED', 'TIMER_NOT_ACTIVE', 'STALE_TIMER_VERSION', 'INVALID_TIMER_STATE',
]);

/**
 * The app itself completes timers and starts breaks. When the server refuses one
 * because another device was faster, its timer is the answer; nobody has to be asked.
 */
async function settlesItself(
  database: SyncDatabase,
  { operation, userId, entityId }: OperationRow,
  errorCode: string,
): Promise<boolean> {
  if (operation.operationType === 'timerStart') return operation.payload.phase !== 'focus';
  if (operation.operationType !== 'timerComplete') return false;
  if (errorCode !== 'TIMER_NOT_ELAPSED') return OVERTAKEN.has(errorCode);
  // A session that was started offline only begins to count on the server now. That needs an explanation.
  const replica = await database.replicas.get(replicaKey(userId, 'activeTimer', entityId));
  const cache = await database.timerCache.get(userId);
  return Boolean(replica?.serverValue) || cache?.serverTimer?.id === entityId;
}

/**
 * Drops accepted operations whose result was already pulled, because another device
 * had made the same change. No second change follows, so nothing else would remove them.
 */
export async function retireCoveredOperations(
  database: SyncDatabase,
  userId: string,
): Promise<void> {
  await database.transaction(
    'rw',
    [database.operations, database.replicas, database.metadata, database.timerCache],
    async () => {
      const accepted = await database.operations.where('userId').equals(userId)
        .filter((row) => row.state === 'acknowledged').toArray();
      let retired = false;
      for (const row of accepted) {
        const version = row.receipt?.entityVersion;
        if (row.sequence === undefined || typeof version !== 'number' ||
            row.receipt?.status === 'rejected') continue;
        const replica = await database.replicas.get(
          replicaKey(userId, row.entityType, row.entityId),
        );
        if (!replica || replica.serverVersion < version) continue;
        await database.operations.delete(row.sequence);
        await reproject(database, row);
        retired = true;
      }
      if (!retired) return;
      const metadata = await database.getOrCreateMetadata(userId);
      const pendingCount = await database.countPendingOperations(userId);
      await database.metadata.put({ ...metadata, pendingCount });
    },
  );
}

export async function applyPushReceipts(
  database: SyncDatabase,
  userId: string,
  pushed: readonly OperationRow[],
  response: PushOperationsResponse,
  now: string,
): Promise<string[]> {
  if (response.receipts.length !== pushed.length ||
      response.receipts.some((receipt) => !validReceipt(receipt)))
    throw new ProtocolError('Push returned malformed operation receipts');
  const byId = new Map(pushed.map((row) => [row.operationId, row]));
  const seen = new Set<string>();
  for (const receipt of response.receipts) {
    if (!validReceipt(receipt) || !byId.has(receipt.operationId) ||
        seen.has(receipt.operationId))
      throw new ProtocolError('Push receipts did not match the submitted batch');
    seen.add(receipt.operationId);
  }

  const conflictIds: string[] = [];
  await database.transaction(
    'rw',
    [
      database.operations,
      database.replicas,
      database.metadata,
      database.syncIssues,
      database.timerCache,
    ],
    async () => {
      for (const receipt of response.receipts) {
        if (!validReceipt(receipt)) throw new ProtocolError();
        const row = byId.get(receipt.operationId);
        if (!row || row.sequence === undefined) throw new ProtocolError();
        if (receipt.status === 'applied' || receipt.status === 'duplicate') {
          await database.operations.update(row.sequence, {
            state: 'acknowledged', receipt, lastError: null,
          });
        } else if (receipt.status === 'conflict') {
          conflictIds.push(receipt.conflictId);
          await database.operations.update(row.sequence, {
            state: 'conflict', receipt, conflictId: receipt.conflictId,
            lastError: null,
          });
        } else if (await settlesItself(database, row, receipt.errorCode)) {
          // Kept until the current timer is known, or it would be sent again meanwhile.
          await database.operations.update(row.sequence, {
            state: 'acknowledged', receipt, lastError: null,
          });
        } else {
          await database.operations.update(row.sequence, {
            state: 'rejected', receipt,
            lastError: {
              code: receipt.errorCode,
              message: receipt.errorMessage,
            },
          });
          await database.syncIssues.put({
            operationId: row.operationId,
            userId,
            errorCode: receipt.errorCode,
            errorMessage: receipt.errorMessage,
            operation: row.operation,
            createdAt: now,
          });
        }
        await reproject(database, row);
      }
      const metadata = await database.getOrCreateMetadata(userId);
      const pendingCount = await database.countPendingOperations(userId);
      await database.metadata.put({
        ...metadata,
        latestKnownServerCursor: response.latestCursor,
        pendingCount,
      });
    },
  );
  return conflictIds;
}
