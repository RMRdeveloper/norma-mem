import { acquireDecisionLock, releaseDecisionLock, type DecisionLockOptions } from "#core/decision-lock.ts";
import { err, NormaError, ok, type Result } from "#core/result.ts";
import {
  appendLedgerLine,
  decisionJournalExists,
  readDecisionJournalText,
  readLedgerLines,
  removeDecisionJournal,
  writeDecisionJournalAtomic,
  writeProposalAtomic,
  writeRuleAtomic,
} from "#core/store.ts";
import { ERROR_CODES, ERROR_PARAM_KEYS, type ProposalId, type RuleId, type WorkspacePaths } from "#core/types.ts";

const FAULT_ENV = "NORMA_TEST_FAULT";

export interface DecisionRuleWrite {
  readonly id: RuleId;
  readonly markdown: string;
}

export interface DecisionProposalWrite {
  readonly id: ProposalId;
  readonly markdown: string;
}

export interface DecisionJournal {
  readonly schema_version: 1;
  readonly rule: DecisionRuleWrite | null;
  readonly ledgerLine: string;
  readonly proposal: DecisionProposalWrite;
}

function parseJournalRule(value: unknown): DecisionRuleWrite | null | undefined {
  if (value === null) {
    return null;
  }
  if (typeof value !== "object") {
    return undefined;
  }
  const id = "id" in value ? value.id : undefined;
  const markdown = "markdown" in value ? value.markdown : undefined;
  if (typeof id !== "string" || typeof markdown !== "string") {
    return undefined;
  }
  return { id: id as RuleId, markdown };
}

function parseDecisionJournal(content: string): DecisionJournal | undefined {
  let parsed: unknown;
  try {
    parsed = JSON.parse(content);
  } catch (error) {
    if (error instanceof SyntaxError) {
      return undefined;
    }
    throw error;
  }
  if (typeof parsed !== "object" || parsed === null) {
    return undefined;
  }
  const schemaVersion = "schema_version" in parsed ? parsed.schema_version : undefined;
  const rule = "rule" in parsed ? parseJournalRule(parsed.rule) : undefined;
  const ledgerLine = "ledgerLine" in parsed ? parsed.ledgerLine : undefined;
  const proposal = "proposal" in parsed ? parsed.proposal : undefined;
  if (schemaVersion !== 1 || rule === undefined || typeof ledgerLine !== "string" || ledgerLine === "") {
    return undefined;
  }
  if (typeof proposal !== "object" || proposal === null) {
    return undefined;
  }
  const proposalId = "id" in proposal ? proposal.id : undefined;
  const proposalMarkdown = "markdown" in proposal ? proposal.markdown : undefined;
  if (typeof proposalId !== "string" || typeof proposalMarkdown !== "string") {
    return undefined;
  }
  return {
    schema_version: 1,
    rule,
    ledgerLine,
    proposal: { id: proposalId as ProposalId, markdown: proposalMarkdown },
  };
}

function injectDecisionFault(stage: "rule" | "ledger"): void {
  if (process.env[FAULT_ENV] === `decision:after-${stage}`) {
    process.kill(process.pid, "SIGKILL");
  }
}

function applyDecisionJournal(paths: WorkspacePaths, journal: DecisionJournal): void {
  if (journal.rule !== null) {
    writeRuleAtomic(paths, journal.rule.id, journal.rule.markdown);
    injectDecisionFault("rule");
  }
  if (!readLedgerLines(paths).includes(journal.ledgerLine)) {
    appendLedgerLine(paths, journal.ledgerLine);
  }
  injectDecisionFault("ledger");
  writeProposalAtomic(paths, journal.proposal.id, journal.proposal.markdown);
  removeDecisionJournal(paths);
}

export function writeDecisionJournal(paths: WorkspacePaths, journal: DecisionJournal): void {
  writeDecisionJournalAtomic(paths, `${JSON.stringify(journal, null, 2)}\n`);
}

export function commitDecision(paths: WorkspacePaths, journal: DecisionJournal): void {
  writeDecisionJournal(paths, journal);
  applyDecisionJournal(paths, journal);
}

export function readPendingDecision(paths: WorkspacePaths): Result<DecisionJournal | null> {
  if (!decisionJournalExists(paths)) {
    return ok(null);
  }
  const content = readDecisionJournalText(paths);
  const journal = content === undefined ? undefined : parseDecisionJournal(content);
  if (journal === undefined) {
    return err(new NormaError(ERROR_CODES.internal, { [ERROR_PARAM_KEYS.detail]: "decision journal is invalid" }));
  }
  return ok(journal);
}

export function applyPendingDecisionLocked(paths: WorkspacePaths): Result<boolean> {
  const pending = readPendingDecision(paths);
  if (!pending.ok) {
    return pending;
  }
  if (pending.value === null) {
    return ok(false);
  }
  applyDecisionJournal(paths, pending.value);
  return ok(true);
}

export function recoverPendingDecision(paths: WorkspacePaths, options: DecisionLockOptions = {}): Result<boolean> {
  if (!decisionJournalExists(paths)) {
    return ok(false);
  }
  const lock = acquireDecisionLock(paths, options);
  if (!lock.ok) {
    return lock;
  }
  try {
    return applyPendingDecisionLocked(paths);
  } finally {
    releaseDecisionLock(lock.value);
  }
}
