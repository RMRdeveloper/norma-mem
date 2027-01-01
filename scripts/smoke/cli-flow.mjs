import assert from "node:assert/strict";
import { mkdirSync } from "node:fs";
import { join } from "node:path";

import {
  APPROVER,
  EXPECTED_RULE_VERSION,
  EXPECTED_STATS,
  EXPECTED_VERSION,
  LOCALE_FIXTURES,
  OWNER,
  PROPOSAL_ID,
  PROPOSAL_KIND,
  PROPOSAL_STATUS,
  RULE_ID,
  RULE_STATUS,
  expectCommand,
  parseJsonCommand,
  readWorkspaceLocale,
} from "./support.mjs";

function assertCliVersion({ binaryPath, workRoot, env, locale }) {
  const version = expectCommand({
    binaryPath,
    args: ["--version", "--lang", locale],
    cwd: workRoot,
    env,
    label: `CLI --version (${locale})`,
  });
  assert.equal(version, EXPECTED_VERSION);
}

function assertCliHelp({ binaryPath, workRoot, env, locale }) {
  const fixture = LOCALE_FIXTURES[locale];
  const help = expectCommand({
    binaryPath,
    args: ["--help", "--lang", locale],
    cwd: workRoot,
    env,
    label: `CLI --help (${locale})`,
  });
  assert.ok(help.includes(fixture.helpMarker), `Localized help marker missing for ${locale}`);
}

function initCliWorkspace({ binaryPath, workDir, env, locale }) {
  expectCommand({
    binaryPath,
    args: ["init", "--lang", locale],
    cwd: workDir,
    env,
    label: `CLI init (${locale})`,
  });
  assert.equal(readWorkspaceLocale(workDir), locale);
}

function createProposalViaCli({ binaryPath, workDir, env, locale }) {
  const fixture = LOCALE_FIXTURES[locale];
  const proposalOutput = expectCommand({
    binaryPath,
    args: [
      "propose",
      "--kind",
      PROPOSAL_KIND.CREATE,
      "--id",
      RULE_ID,
      "--title",
      fixture.title,
      "--owner",
      OWNER,
      "--body",
      fixture.body,
    ],
    cwd: workDir,
    env,
    label: `CLI propose (${locale})`,
  });
  assert.ok(proposalOutput.includes(PROPOSAL_ID), `Proposal id missing from propose output for ${locale}`);
}

function assertPendingProposalViaCli({ binaryPath, workDir, env, locale }) {
  const review = parseJsonCommand({
    binaryPath,
    args: ["review", PROPOSAL_ID, "--json"],
    cwd: workDir,
    env,
    label: `CLI review (${locale})`,
  });
  assert.deepEqual(
    { id: review.id, kind: review.kind, status: review.status },
    { id: PROPOSAL_ID, kind: PROPOSAL_KIND.CREATE, status: PROPOSAL_STATUS.PENDING },
  );
}

function approveProposalViaCli({ binaryPath, workDir, env, locale }) {
  const approvedOutput = expectCommand({
    binaryPath,
    args: ["approve", PROPOSAL_ID, "--by", APPROVER],
    cwd: workDir,
    env,
    label: `CLI approve (${locale})`,
  });
  assert.ok(approvedOutput.includes(RULE_ID), `Rule id missing from approve output for ${locale}`);
}

function assertSearchFindsRuleViaCli({ binaryPath, workDir, env, locale }) {
  const fixture = LOCALE_FIXTURES[locale];
  const search = parseJsonCommand({
    binaryPath,
    args: ["search", fixture.query, "--json"],
    cwd: workDir,
    env,
    label: `CLI search (${locale})`,
  });
  assert.equal(search.not_found, false);
  assert.equal(search.results[0]?.id, RULE_ID);
}

function assertRuleShownApprovedViaCli({ binaryPath, workDir, env, locale }) {
  const fixture = LOCALE_FIXTURES[locale];
  const shown = parseJsonCommand({
    binaryPath,
    args: ["show", RULE_ID, "--json"],
    cwd: workDir,
    env,
    label: `CLI show (${locale})`,
  });
  assert.deepEqual(
    { status: shown.status, version: shown.version, approved_by: shown.approved_by, body: shown.body },
    { status: RULE_STATUS.ACTIVE, version: EXPECTED_RULE_VERSION, approved_by: APPROVER, body: fixture.body },
  );
}

function assertCliCheck({ binaryPath, workDir, env, locale }) {
  const checked = parseJsonCommand({
    binaryPath,
    args: ["check", "--json"],
    cwd: workDir,
    env,
    label: `CLI check (${locale})`,
  });
  assert.equal(checked.ok, true);
  assert.deepEqual(checked.errors, []);
  assert.deepEqual(checked.warnings, []);
  assert.deepEqual(checked.stats, EXPECTED_STATS);
}

export function smokeCliLocale({ binaryPath, workRoot, env, locale }) {
  assertCliVersion({ binaryPath, workRoot, env, locale });
  assertCliHelp({ binaryPath, workRoot, env, locale });
  const workDir = join(workRoot, `cli-${locale}`);
  mkdirSync(workDir);
  const context = { binaryPath, workDir, env, locale };
  initCliWorkspace(context);
  createProposalViaCli(context);
  assertPendingProposalViaCli(context);
  approveProposalViaCli(context);
  assertSearchFindsRuleViaCli(context);
  assertRuleShownApprovedViaCli(context);
  assertCliCheck(context);
}
