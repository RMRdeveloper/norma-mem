import { rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";

import type { WorkspacePaths } from "#core/types.ts";

const BAD_STATUS_RULE_FILE = "REG-BADSTATUS-001.md";
const BROKEN_YAML_RULE_FILE = "REG-BADYAML-001.md";
const BAD_PROPOSAL_FILE = "P-0003.md";

export const BAD_STATUS_RULE = [
  "---",
  "id: REG-BADSTATUS-001",
  "title: Estado inválido",
  "status: activa",
  "version: 1",
  "owner: Ventas",
  "tags: []",
  "scope: []",
  'updated_at: "2027-01-01"',
  "approved_by: Ana Pérez",
  "---",
  "",
  "Contenido con estado inválido.",
  "",
].join("\n");

export const BROKEN_YAML_RULE = [
  "---",
  "id: REG-BADYAML-001",
  "title: [sin cerrar",
  "status: active",
  "---",
  "",
  "Contenido con YAML roto.",
  "",
].join("\n");

export const BAD_PROPOSAL = [
  "---",
  "id: P-0003",
  "kind: invalido",
  "status: pending",
  "---",
  "",
  "Contenido.",
  "",
].join("\n");

export const UNREADABLE_FILES = [
  `norma/rules/${BAD_STATUS_RULE_FILE}`,
  `norma/rules/${BROKEN_YAML_RULE_FILE}`,
  `norma/proposals/${BAD_PROPOSAL_FILE}`,
] as const;

export function writeUnreadableFiles(paths: WorkspacePaths): void {
  writeFileSync(join(paths.rulesDir, BAD_STATUS_RULE_FILE), BAD_STATUS_RULE, "utf8");
  writeFileSync(join(paths.rulesDir, BROKEN_YAML_RULE_FILE), BROKEN_YAML_RULE, "utf8");
  writeFileSync(join(paths.proposalsDir, BAD_PROPOSAL_FILE), BAD_PROPOSAL, "utf8");
}

export function removeUnreadableFiles(paths: WorkspacePaths): void {
  rmSync(join(paths.rulesDir, BAD_STATUS_RULE_FILE), { force: true });
  rmSync(join(paths.rulesDir, BROKEN_YAML_RULE_FILE), { force: true });
  rmSync(join(paths.proposalsDir, BAD_PROPOSAL_FILE), { force: true });
}
