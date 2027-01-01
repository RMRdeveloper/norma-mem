import { addAssertion } from "./integrity-common.ts";
import type { CaseContext, StaleErrorDetails } from "./integrity-types.ts";

function parseSpanishStale(text: string): StaleErrorDetails {
  const versionMatch = /la regla está en v(\d+) y la propuesta se creó sobre v(\d+)/u.exec(text);
  if (versionMatch !== null) {
    return {
      reason: "version_mismatch",
      currentVersion: Number(versionMatch[1]),
      baseVersion: Number(versionMatch[2]),
    };
  }
  const contentMatch = /el contenido de la regla v(\d+) ya no coincide/u.exec(text);
  if (contentMatch !== null) {
    return { reason: "content_mismatch", currentVersion: Number(contentMatch[1]), baseVersion: null };
  }
  const currentMatch = /actual v(\d+)/u.exec(text);
  if (text.includes("no guarda base_version")) {
    return {
      reason: "base_missing",
      currentVersion: currentMatch === null ? null : Number(currentMatch[1]),
      baseVersion: null,
    };
  }
  return { reason: null, baseVersion: null, currentVersion: null };
}

function parseEnglishStale(text: string): StaleErrorDetails {
  const versionMatch = /the rule is at v(\d+) and the proposal was created against v(\d+)/u.exec(text);
  if (versionMatch !== null) {
    return {
      reason: "version_mismatch",
      currentVersion: Number(versionMatch[1]),
      baseVersion: Number(versionMatch[2]),
    };
  }
  const contentMatch = /the content of rule v(\d+) no longer matches/u.exec(text);
  if (contentMatch !== null) {
    return { reason: "content_mismatch", currentVersion: Number(contentMatch[1]), baseVersion: null };
  }
  const currentMatch = /current v(\d+)/u.exec(text);
  if (text.includes("has no base_version")) {
    return {
      reason: "base_missing",
      currentVersion: currentMatch === null ? null : Number(currentMatch[1]),
      baseVersion: null,
    };
  }
  return { reason: null, baseVersion: null, currentVersion: null };
}

export function parseStaleDetails(text: string): StaleErrorDetails {
  const spanish = parseSpanishStale(text);
  return spanish.reason === null ? parseEnglishStale(text) : spanish;
}

export function assertStaleDetails(
  ctx: CaseContext,
  label: string,
  text: string,
  refs: Readonly<Record<string, string | number>>,
): void {
  const details = parseStaleDetails(text);
  const expectedReason = String(refs["expected_reason"] ?? "version_mismatch");
  const expectedBase = Number(refs["base_version"] ?? 1);
  const expectedCurrent = Number(refs["current_version"] ?? 2);
  addAssertion(
    ctx,
    `${label}_reason`,
    details.reason === expectedReason,
    `expected=${expectedReason} actual=${String(details.reason)}`,
  );
  addAssertion(
    ctx,
    `${label}_base_version`,
    details.baseVersion === expectedBase,
    `expected=${expectedBase} actual=${String(details.baseVersion)}`,
  );
  addAssertion(
    ctx,
    `${label}_current_version`,
    details.currentVersion === expectedCurrent,
    `expected=${expectedCurrent} actual=${String(details.currentVersion)}`,
  );
}
