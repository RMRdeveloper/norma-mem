import assert from "node:assert/strict";
import { writeFileSync } from "node:fs";
import { join } from "node:path";
import test from "node:test";

import { defaultDeps } from "#core/deps.ts";

import { FIXED_NOW_ISO, FIXED_PROPOSAL_ID, FIXED_TODAY, fixedDeps, makeWorkspace } from "./helpers.ts";

test("fixedDeps injects deterministic dates and proposal IDs for tests", (t) => {
  const fixture = makeWorkspace();
  t.after(fixture.cleanup);
  writeFileSync(join(fixture.paths.proposalsDir, "P-0007.md"), "ignorado", "utf8");

  assert.equal(fixedDeps.today(), FIXED_TODAY);
  assert.equal(fixedDeps.nowIso(), FIXED_NOW_ISO);
  assert.equal(fixedDeps.nextProposalId(fixture.paths), FIXED_PROPOSAL_ID);
});

test("defaultDeps exposes valid local dates, UTC timestamps and delegates proposal IDs to the store", (t) => {
  const fixture = makeWorkspace();
  t.after(fixture.cleanup);
  writeFileSync(join(fixture.paths.proposalsDir, "P-0005.md"), "contenido", "utf8");

  const today = defaultDeps.today();
  assert.match(today, /^\d{4}-\d{2}-\d{2}$/u);
  assert.equal(Number.isNaN(Date.parse(`${today}T00:00:00Z`)), false);

  const now = defaultDeps.nowIso();
  assert.match(now, /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/u);
  assert.equal(Number.isNaN(Date.parse(now)), false);

  assert.equal(defaultDeps.nextProposalId(fixture.paths), "P-0006");
});
