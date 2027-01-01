import { rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";

import type { WorkspacePaths } from "#core/types.ts";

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
  "norma/rules/REG-BADSTATUS-001.md",
  "norma/rules/REG-BADYAML-001.md",
  "norma/proposals/P-0003.md",
] as const;

export function writeUnreadableFiles(paths: WorkspacePaths): void {
  writeFileSync(join(paths.rulesDir, "REG-BADSTATUS-001.md"), BAD_STATUS_RULE, "utf8");
  writeFileSync(join(paths.rulesDir, "REG-BADYAML-001.md"), BROKEN_YAML_RULE, "utf8");
  writeFileSync(join(paths.proposalsDir, "P-0003.md"), BAD_PROPOSAL, "utf8");
}

export function removeUnreadableFiles(paths: WorkspacePaths): void {
  rmSync(join(paths.rulesDir, "REG-BADSTATUS-001.md"), { force: true });
  rmSync(join(paths.rulesDir, "REG-BADYAML-001.md"), { force: true });
  rmSync(join(paths.proposalsDir, "P-0003.md"), { force: true });
}
