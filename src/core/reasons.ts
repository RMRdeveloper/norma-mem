export const ERROR_REASONS = {
  invalidLocale: "invalid_locale",
  missingConfig: "missing_config",
  invalidJson: "invalid_json",
  unsupportedSchemaVersion: "unsupported_schema_version",
  invalidConfigShape: "invalid_config_shape",
} as const;

export const CONFLICT_REASONS = {
  ruleExists: "rule_exists",
  pendingDuplicate: "pending_duplicate",
  fileExists: "file_exists",
} as const;

export const STALE_REASONS = {
  baseMissing: "base_missing",
  versionMismatch: "version_mismatch",
  contentMismatch: "content_mismatch",
} as const;

export const CHECK_REASONS = {
  fileName: "file_name",
  ruleExists: "rule_exists",
  ruleMissing: "rule_missing",
  ruleNotActive: "rule_not_active",
  missing: "missing",
  statusMismatch: "status_mismatch",
  contentMismatch: "content_mismatch",
  duplicate: "duplicate",
  invalidJson: "invalid_json",
  invalidShape: "invalid_shape",
  unexpected: "unexpected",
  invalid: "invalid",
  empty: "empty",
} as const;
