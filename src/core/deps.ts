import {
  DEFAULT_LOCK_STALE_MS,
  DEFAULT_LOCK_TIMEOUT_MS,
  nextProposalId as nextProposalIdFromStore,
} from "#core/store.ts";
import type { ProposalId, WorkspacePaths } from "#core/types.ts";

export interface Deps {
  readonly today: () => string;
  readonly nowIso: () => string;
  readonly nextProposalId: (paths: WorkspacePaths) => ProposalId;
  readonly lockTimeoutMs?: number | undefined;
  readonly lockStaleMs?: number | undefined;
}

function formatLocalDate(date: Date): string {
  const year = String(date.getFullYear()).padStart(4, "0");
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

export const defaultDeps: Deps = {
  today: () => formatLocalDate(new Date()),
  nowIso: () => new Date().toISOString(),
  nextProposalId: (paths) => nextProposalIdFromStore(paths),
  lockTimeoutMs: DEFAULT_LOCK_TIMEOUT_MS,
  lockStaleMs: DEFAULT_LOCK_STALE_MS,
};
