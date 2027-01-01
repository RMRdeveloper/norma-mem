import { listOrDash, statusLabel } from "#i18n/en-US-cli-format.ts";
import type {
  CliApproveMessages,
  CliCheckMessages,
  CliInitMessages,
  CliListMessages,
  CliProposeMessages,
  CliRejectMessages,
  CliSearchMessages,
  CliShowMessages,
} from "#i18n/types.ts";

const init: CliInitMessages = {
  rendered: (view) => {
    const lines = [
      view.alreadyInitialized
        ? `Norma project already initialized at ${view.root}`
        : `Norma project initialized at ${view.root}`,
      "",
    ];
    if (view.created.length > 0) {
      lines.push("Created:", ...view.created.map((path) => `  - ${path}`), "");
    }
    if (view.existing.length > 0) {
      lines.push("Already existed:", ...view.existing.map((path) => `  - ${path}`), "");
    }
    if (view.agentsUpdated) {
      lines.push("AGENTS.md block updated.", "");
    }
    lines.push(
      "Next steps:",
      "  - Create a proposal with `norma propose ...`.",
      '  - Review it with `norma review <id>` and approve it with `norma approve <id> --by "<name>"`.',
      "  - Verify memory integrity with `norma check`.",
    );
    return lines.join("\n");
  },
};

const check: CliCheckMessages = {
  stats: ({ rules, active, deprecated, proposals, pending, ledgerEntries }) =>
    `Stats: rules ${rules} (active ${active}, deprecated ${deprecated}) · proposals ${proposals} (pending ${pending}) · ledger entries ${ledgerEntries}`,
  clean: "No errors or warnings.",
};

const search: CliSearchMessages = {
  hit: ({ id, version, status, title, score, snippet }) =>
    `${id}  v${version}  [${statusLabel(status)}]  ${title}  (${score})\n  ${snippet}`,
};

const show: CliShowMessages = {
  rule: (rule) =>
    [
      `[${rule.id}] ${rule.title}`,
      `Status: ${statusLabel(rule.status)}`,
      `Version: ${rule.version}`,
      `Owner: ${rule.owner}`,
      `Tags: ${listOrDash(rule.tags)}`,
      `Scope: ${listOrDash(rule.scope)}`,
      `Relations: ${listOrDash(rule.relations)}`,
      `Source: ${rule.source ?? "—"}`,
      `Updated: ${rule.updatedAt}`,
      `Approved by: ${rule.approvedBy}`,
      `Path: ${rule.path}`,
      "",
      rule.body,
    ].join("\n"),
};

const list: CliListMessages = {
  line: ({ id, version, status, title, owner }) => `${id}  v${version}  [${statusLabel(status)}]  ${title} — ${owner}`,
  empty: "No rules to show.",
};

const propose: CliProposeMessages = {
  created: (proposalId) =>
    `Proposal ${proposalId} created (pending human approval). Review it with: norma review ${proposalId}`,
};

const approve: CliApproveMessages = {
  done: ({ proposalId, ruleId, ruleVersion, file, ledgerSeq }) =>
    `Proposal ${proposalId} approved.\nRule ${ruleId} is now v${ruleVersion} and recorded in the ledger (seq ${ledgerSeq}).\nFile: ${file}`,
};

const reject: CliRejectMessages = {
  done: ({ proposalId, ruleId, ledgerSeq }) =>
    `Proposal ${proposalId} rejected and recorded in the ledger (seq ${ledgerSeq}).\nRule: ${ruleId}`,
};

export const enUSCliOutput = { init, check, search, show, list, propose, approve, reject } as const;
