import { optionValue } from "#cli/args.ts";
import { OPTION } from "#cli/options.ts";
import { writeCliError, writeLine, type CliSession } from "#cli/session.ts";
import type { ApproveUsage, RejectUsage } from "#cli/usage-validation.ts";
import { defaultDeps } from "#core/deps.ts";
import { approveProposal, rejectProposal } from "#core/proposals.ts";
import { EXIT_CODES } from "#core/types.ts";

export function runApprove(session: CliSession, usage: ApproveUsage): number {
  const note = optionValue(session.parsed, OPTION.note);
  const approved = approveProposal(
    session.paths,
    { proposalId: usage.proposalId, by: usage.by, ...(note === undefined ? {} : { note }) },
    defaultDeps,
  );
  if (!approved.ok) {
    return writeCliError(session, approved.error);
  }
  const { ruleId, ruleVersion, file, ledgerSeq } = approved.value;
  const message = session.messages.cli.approve.done({
    proposalId: approved.value.proposalId,
    ruleId,
    ruleVersion,
    file,
    ledgerSeq,
  });
  writeLine(session.input.writeStdout, message);
  return EXIT_CODES.success;
}

export function runReject(session: CliSession, usage: RejectUsage): number {
  const reason = optionValue(session.parsed, OPTION.reason);
  const rejected = rejectProposal(
    session.paths,
    { proposalId: usage.proposalId, by: usage.by, ...(reason === undefined ? {} : { reason }) },
    defaultDeps,
  );
  if (!rejected.ok) {
    return writeCliError(session, rejected.error);
  }
  const message = session.messages.cli.reject.done({
    proposalId: rejected.value.proposalId,
    ruleId: rejected.value.ruleId,
    ledgerSeq: rejected.value.ledgerSeq,
  });
  writeLine(session.input.writeStdout, message);
  return EXIT_CODES.success;
}
