import { PROPOSALS_RELATIVE_DIR, RULES_RELATIVE_DIR } from "#core/layout.ts";
import { err, NormaError, ok, type Result } from "#core/result.ts";
import { parseProposal, parseRule } from "#core/rules.ts";
import { listProposalFiles, listRuleFiles, readLedgerLines } from "#core/store.ts";
import { ERROR_CODES, ERROR_PARAM_KEYS, type Proposal, type Rule, type WorkspacePaths } from "#core/types.ts";

export interface UnreadableWorkspaceFile {
  readonly kind: "rule" | "proposal";
  readonly file: string;
  readonly error: NormaError;
}

export interface WorkspaceSnapshot {
  readonly rules: readonly Rule[];
  readonly proposals: readonly Proposal[];
  readonly ledgerLines: readonly string[];
  readonly unreadable: readonly UnreadableWorkspaceFile[];
}

export function loadSnapshot(paths: WorkspacePaths): WorkspaceSnapshot {
  const rules: Rule[] = [];
  const unreadable: UnreadableWorkspaceFile[] = [];
  for (const file of listRuleFiles(paths)) {
    const parsed = parseRule(file.content);
    if (parsed.ok) {
      rules.push(parsed.value);
    } else {
      unreadable.push({
        kind: "rule",
        file: `${RULES_RELATIVE_DIR}/${file.name}`,
        error: parsed.error,
      });
    }
  }

  const proposals: Proposal[] = [];
  for (const file of listProposalFiles(paths)) {
    const parsed = parseProposal(file.content);
    if (parsed.ok) {
      proposals.push(parsed.value);
    } else {
      unreadable.push({
        kind: "proposal",
        file: `${PROPOSALS_RELATIVE_DIR}/${file.name}`,
        error: parsed.error,
      });
    }
  }

  return {
    rules,
    proposals,
    ledgerLines: readLedgerLines(paths),
    unreadable,
  };
}

export function snapshotUnreadableError(snapshot: WorkspaceSnapshot): NormaError | undefined {
  if (snapshot.unreadable.length === 0) {
    return undefined;
  }
  return new NormaError(ERROR_CODES.unreadableMemory, {
    [ERROR_PARAM_KEYS.count]: snapshot.unreadable.length,
    [ERROR_PARAM_KEYS.files]: snapshot.unreadable.map((entry) => entry.file).join(", "),
  });
}

export function loadReadableSnapshot(paths: WorkspacePaths): Result<WorkspaceSnapshot> {
  const snapshot = loadSnapshot(paths);
  const error = snapshotUnreadableError(snapshot);
  if (error !== undefined) {
    return err(error);
  }
  return ok(snapshot);
}
