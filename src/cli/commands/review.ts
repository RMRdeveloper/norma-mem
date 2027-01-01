import type { ReviewStatusFilter } from "#cli/limits.ts";
import { writeCliError, writeJson, writeLine, type CliSession } from "#cli/session.ts";
import type { ReviewUsage } from "#cli/usage-validation.ts";
import { proposalSummaryToJson, proposalSummaryToView, reviewResultToJson, reviewResultToView } from "#cli/views.ts";
import { listAllProposals, reviewProposal } from "#core/proposals.ts";
import { EXIT_CODES } from "#core/types.ts";

function runReviewList(session: CliSession, status: ReviewStatusFilter): number {
  const listed = listAllProposals(session.paths, { status });
  if (!listed.ok) {
    return writeCliError(session, listed.error);
  }
  const summaries = listed.value;
  if (session.parsed.json) {
    writeJson(
      session,
      summaries.map((proposal) => proposalSummaryToJson(proposal)),
    );
    return EXIT_CODES.success;
  }
  if (summaries.length === 0) {
    writeLine(session.input.writeStdout, session.messages.cli.review.empty);
    return EXIT_CODES.success;
  }
  for (const proposal of summaries) {
    writeLine(session.input.writeStdout, session.messages.cli.review.summaryLine(proposalSummaryToView(proposal)));
  }
  return EXIT_CODES.success;
}

function runReviewDetail(session: CliSession, proposalId: string): number {
  const reviewed = reviewProposal(session.paths, {
    proposalId,
    diffLabels: {
      fromLabel: session.messages.cli.review.currentLabel,
      toLabel: session.messages.cli.review.proposedLabel,
    },
  });
  if (!reviewed.ok) {
    return writeCliError(session, reviewed.error);
  }
  if (session.parsed.json) {
    writeJson(session, reviewResultToJson(reviewed.value));
    return EXIT_CODES.success;
  }
  writeLine(session.input.writeStdout, session.messages.cli.review.detail(reviewResultToView(reviewed.value)));
  return EXIT_CODES.success;
}

export function runReview(session: CliSession, usage: ReviewUsage): number {
  if (usage.proposalId === undefined) {
    return runReviewList(session, usage.status);
  }
  return runReviewDetail(session, usage.proposalId);
}
