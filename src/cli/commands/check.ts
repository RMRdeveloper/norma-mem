import { writeJson, writeLine, type CliSession } from "#cli/session.ts";
import { runCheck, type CheckIssue, type CheckStats } from "#core/check.ts";
import { EXIT_CODES } from "#core/types.ts";
import { formatIssue, formatIssueMessage } from "#i18n/index.ts";
import type { CliCheckStatsView } from "#i18n/types.ts";

interface CheckIssueJson {
  readonly code: string;
  readonly message: string;
  readonly file?: string;
}

function issueToJson(session: CliSession, issue: CheckIssue): CheckIssueJson {
  const message = formatIssueMessage(session.locale, issue);
  if (issue.file === undefined) {
    return { code: issue.code, message };
  }
  return { code: issue.code, message, file: issue.file };
}

function statsToView(stats: CheckStats): CliCheckStatsView {
  return {
    rules: stats.rules,
    active: stats.active,
    deprecated: stats.deprecated,
    proposals: stats.proposals,
    pending: stats.pending,
    ledgerEntries: stats.ledger_entries,
  };
}

function writeHumanReport(session: CliSession, report: ReturnType<typeof runCheck>): void {
  const write = session.input.writeStdout;
  for (const issue of report.errors) {
    writeLine(write, formatIssue(session.locale, issue));
  }
  for (const issue of report.warnings) {
    writeLine(write, formatIssue(session.locale, issue));
  }
  if (report.errors.length === 0 && report.warnings.length === 0) {
    writeLine(write, session.messages.cli.check.clean);
  }
  writeLine(write, session.messages.cli.check.stats(statsToView(report.stats)));
}

export function runCheckCommand(session: CliSession): number {
  const report = runCheck(session.paths);
  if (session.parsed.json) {
    writeJson(session, {
      ok: report.ok,
      errors: report.errors.map((issue) => issueToJson(session, issue)),
      warnings: report.warnings.map((issue) => issueToJson(session, issue)),
      stats: report.stats,
    });
  } else {
    writeHumanReport(session, report);
  }
  return report.ok ? EXIT_CODES.success : EXIT_CODES.failure;
}
