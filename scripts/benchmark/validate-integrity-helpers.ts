import { benchmarkDataRelativePath } from "./data.ts";
import type { IntegrityCase } from "./types.ts";
import { addError, type MutableValidation } from "./validation-types.ts";

const CASES_FILE = benchmarkDataRelativePath("integrity", "cases.json");

export function checkUnreadableCase(caseDef: IntegrityCase, errors: MutableValidation): void {
  const files = caseDef.unreadable_files ?? [];
  if (files.length === 0) {
    addError(errors, CASES_FILE, caseDef.id, "unreadable case requires unreadable_files");
  }
  for (const file of files) {
    const injected = caseDef.mutations.some((mutation) => mutation.op === "write_file" && mutation.path.endsWith(file));
    if (!injected) {
      addError(errors, CASES_FILE, caseDef.id, `unreadable file ${file} has no write_file mutation`);
    }
  }
}

export function collectProposalIdFields(value: unknown, path: string, errors: MutableValidation, caseId: string): void {
  if (typeof value === "string") {
    if (/\bP-\d{4,}\b/u.test(value)) {
      const allowed =
        caseId === "INT-19" &&
        (/^(?:expected\.)?expected_errors\[\d+\]\.file$/u.test(path) ||
          /^mutations\[\d+\]\.(path|content)$/u.test(path) ||
          /^unreadable_files\[\d+\]$/u.test(path));
      if (!allowed) {
        addError(errors, CASES_FILE, caseId, `literal P-XXXX id is forbidden at ${path}`);
      }
    }
    return;
  }
  if (Array.isArray(value)) {
    for (const [index, item] of value.entries()) {
      collectProposalIdFields(item, `${path}[${String(index)}]`, errors, caseId);
    }
    return;
  }
  if (typeof value === "object" && value !== null) {
    for (const [key, item] of Object.entries(value as Record<string, unknown>)) {
      collectProposalIdFields(item, path === "" ? key : `${path}.${key}`, errors, caseId);
    }
  }
}
