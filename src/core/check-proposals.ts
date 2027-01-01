import { makeIssue, makeParseIssue, type CheckFileInput, type CheckIssue } from "#core/check-report.ts";
import { proposalFileName } from "#core/ids.ts";
import { parseProposal } from "#core/proposal-document.ts";
import { CHECK_REASONS } from "#core/reasons.ts";
import { ISSUE_CODES, type Proposal } from "#core/types.ts";

export interface ScannedProposal {
  readonly proposal: Proposal;
  readonly file: string;
}

export interface ProposalScanResult {
  readonly entries: readonly ScannedProposal[];
  readonly issues: readonly CheckIssue[];
}

interface ProposalScanState {
  readonly entries: ScannedProposal[];
  readonly issues: CheckIssue[];
}

function scanProposalFile(file: CheckFileInput, state: ProposalScanState): void {
  const parsed = parseProposal(file.content);
  if (!parsed.ok) {
    state.issues.push(
      makeParseIssue({ error: parsed.error, fallbackCode: ISSUE_CODES.invalidProposal, file: file.relativePath }),
    );
    return;
  }
  const proposal = parsed.value;
  const expected = proposalFileName(proposal.id);
  if (file.name !== expected) {
    state.issues.push(
      makeIssue({
        code: ISSUE_CODES.invalidProposal,
        params: { reason: CHECK_REASONS.fileName, id: proposal.id, expected, actual: file.name },
        file: file.relativePath,
      }),
    );
  }
  state.entries.push({ proposal, file: file.relativePath });
}

export function scanProposalFiles(files: readonly CheckFileInput[]): ProposalScanResult {
  const state: ProposalScanState = { entries: [], issues: [] };
  for (const file of files) {
    scanProposalFile(file, state);
  }
  return { entries: state.entries, issues: state.issues };
}
