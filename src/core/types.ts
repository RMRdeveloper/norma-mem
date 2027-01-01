export const APP_NAME = "norma";
export const APP_VERSION = "0.1.1";
export const SUPPORTED_LOCALES = ["es", "en-US"] as const;
export type Locale = (typeof SUPPORTED_LOCALES)[number];

export const ERROR_CODES = {
  projectNotFound: "sin_proyecto",
  invalidConfig: "config_invalida",
  ruleNotFound: "regla_no_encontrada",
  proposalNotFound: "propuesta_no_encontrada",
  proposalNotPending: "propuesta_no_pendiente",
  confirmationRequired: "confirmacion_requerida",
  revisionRequired: "revision_requerida",
  validation: "validacion",
  invalidRelation: "relacion_invalida",
  brokenRelation: "relacion_rota",
  selfReferencingRelation: "relacion_autoreferencia",
  duplicateRelation: "relacion_duplicada",
  idConflict: "conflicto_id",
  staleProposal: "propuesta_desactualizada",
  lockBusy: "bloqueo_ocupado",
  unreadableMemory: "memoria_ilegible",
  invalidLedger: "ledger_invalido",
  toolUnavailable: "herramienta_no_disponible",
  usage: "uso",
  internal: "interno",
} as const;

export type ErrorCodeKey = keyof typeof ERROR_CODES;

export type ErrorCode = (typeof ERROR_CODES)[ErrorCodeKey];

export type ErrorParams = Readonly<Record<string, string | number>>;

export const ERROR_PARAM_KEYS = {
  detail: "detail",
  field: "field",
  id: "id",
  option: "option",
  reason: "reason",
  start: "start",
  supported: "supported",
  allowed: "allowed",
  target: "target",
  tool: "tool",
  value: "value",
  count: "count",
  files: "files",
  baseVersion: "base_version",
  currentVersion: "current_version",
  baseSha256: "base_sha256",
  currentSha256: "current_sha256",
  timeoutMs: "timeout_ms",
  proposalId: "proposal_id",
  ruleId: "rule_id",
  example: "example",
  profile: "profile",
} as const;

export type ErrorParamKey = (typeof ERROR_PARAM_KEYS)[keyof typeof ERROR_PARAM_KEYS];

export {
  CLI_COMMAND_NAMES,
  CLI_OPTIONS,
  USAGE_REASONS,
  type CliCommandName,
  type UsageReason,
} from "#core/cli-contract.ts";

export { ERROR_REASONS } from "#core/reasons.ts";

export const VALIDATION_REASONS = {
  invalidRuleId: "invalid_rule_id",
  invalidProposalId: "invalid_proposal_id",
  invalidField: "invalid_field",
  empty: "empty",
  tooLong: "too_long",
  tooManyItems: "too_many_items",
  invalidDate: "invalid_date",
  invalidTimestamp: "invalid_timestamp",
  missingFrontmatter: "missing_frontmatter",
  unterminatedFrontmatter: "unterminated_frontmatter",
  invalidYaml: "invalid_yaml",
  invalidFrontmatter: "invalid_frontmatter",
  relationsNotList: "relations_not_list",
  invalidRelationItem: "invalid_relation_item",
  unsupportedRelationType: "unsupported_relation_type",
  invalidRelationTarget: "invalid_relation_target",
  tooManyRelations: "too_many_relations",
  ruleNotFound: "rule_not_found",
  ruleNotActive: "rule_not_active",
  noChanges: "no_changes",
} as const;

export type ValidationReason = (typeof VALIDATION_REASONS)[keyof typeof VALIDATION_REASONS];

export const ENV_VARS = {
  root: "NORMA_ROOT",
  lang: "NORMA_LANG",
  author: "NORMA_AUTHOR",
  debug: "NORMA_DEBUG",
} as const;

export const EXIT_CODES = {
  success: 0,
  failure: 1,
  usage: 2,
} as const;

export const CONFIG_SCHEMA_VERSION = 1;

export const AGENTS_MARKERS = {
  start: "<!-- norma:start -->",
  end: "<!-- norma:end -->",
} as const;

export const RELATION_TYPES = ["depends_on", "exception_to", "supersedes", "refines", "part_of", "related_to"] as const;

export type RelationType = (typeof RELATION_TYPES)[number];

export const RULE_STATUSES = ["active", "deprecated"] as const;

export type RuleStatus = (typeof RULE_STATUSES)[number];

export const PROPOSAL_KINDS = ["create", "update", "deprecate"] as const;

export type ProposalKind = (typeof PROPOSAL_KINDS)[number];

export const PROPOSAL_STATUSES = ["pending", "approved", "rejected"] as const;

export type ProposalStatus = (typeof PROPOSAL_STATUSES)[number];

export const LIMITS = {
  maxRuleIdLength: 64,
  maxTitleLength: 200,
  maxOwnerLength: 120,
  maxAuthorLength: 120,
  maxApprovedByLength: 120,
  maxSourceLength: 500,
  maxBodyLength: 65_536,
  maxTags: 30,
  maxScope: 30,
  maxLabelLength: 40,
  maxRelations: 30,
  maxTargetLength: 64,
  maxRationaleLength: 2000,
  maxDecisionNoteLength: 2000,
} as const;

export const ISSUE_CODES = {
  invalidConfig: "config_invalida",
  invalidRule: "regla_invalida",
  unknownRuleField: "regla_campo_desconocido",
  duplicateId: "id_duplicado",
  fileNameMismatch: "nombre_archivo",
  ruleWithoutApproval: "regla_sin_aprobacion",
  alteredRule: "regla_alterada",
  missingRule: "regla_ausente",
  invalidRelation: "relacion_invalida",
  brokenRelation: "relacion_rota",
  selfReferencingRelation: "relacion_autoreferencia",
  duplicateRelation: "relacion_duplicada",
  relationToDeprecated: "relacion_con_deprecada",
  invalidProposal: "propuesta_invalida",
  stalePendingProposal: "propuesta_pendiente_obsoleta",
  duplicateProposal: "propuesta_duplicada",
  proposalWithoutDecision: "propuesta_sin_decision",
  decisionWithoutProposal: "decision_sin_propuesta",
  ledgerJson: "ledger_json",
  ledgerSequence: "ledger_secuencia",
  ledgerChain: "ledger_encadenamiento",
  ledgerHash: "ledger_hash",
  ledgerFields: "ledger_campos",
  pendingDecision: "decision_pendiente",
} as const;

export type IssueCode = (typeof ISSUE_CODES)[keyof typeof ISSUE_CODES];

export type IssueSeverity = "error" | "warning";

export const ISSUE_SEVERITY = {
  [ISSUE_CODES.invalidConfig]: "error",
  [ISSUE_CODES.invalidRule]: "error",
  [ISSUE_CODES.unknownRuleField]: "warning",
  [ISSUE_CODES.duplicateId]: "error",
  [ISSUE_CODES.fileNameMismatch]: "error",
  [ISSUE_CODES.ruleWithoutApproval]: "error",
  [ISSUE_CODES.alteredRule]: "error",
  [ISSUE_CODES.missingRule]: "error",
  [ISSUE_CODES.invalidRelation]: "error",
  [ISSUE_CODES.brokenRelation]: "error",
  [ISSUE_CODES.selfReferencingRelation]: "error",
  [ISSUE_CODES.duplicateRelation]: "error",
  [ISSUE_CODES.relationToDeprecated]: "warning",
  [ISSUE_CODES.invalidProposal]: "error",
  [ISSUE_CODES.stalePendingProposal]: "error",
  [ISSUE_CODES.duplicateProposal]: "error",
  [ISSUE_CODES.proposalWithoutDecision]: "error",
  [ISSUE_CODES.decisionWithoutProposal]: "error",
  [ISSUE_CODES.ledgerJson]: "error",
  [ISSUE_CODES.ledgerSequence]: "error",
  [ISSUE_CODES.ledgerChain]: "error",
  [ISSUE_CODES.ledgerHash]: "error",
  [ISSUE_CODES.ledgerFields]: "error",
  [ISSUE_CODES.pendingDecision]: "error",
} as const satisfies Readonly<Record<IssueCode, IssueSeverity>>;

export type RuleId = string & { readonly __brand: "RuleId" };

export type ProposalId = string & { readonly __brand: "ProposalId" };

export interface Relation {
  readonly type: RelationType;
  readonly target: RuleId;
}

export interface Rule {
  readonly id: RuleId;
  readonly title: string;
  readonly status: RuleStatus;
  readonly version: number;
  readonly owner: string;
  readonly source?: string;
  readonly tags: readonly string[];
  readonly scope: readonly string[];
  readonly relations: readonly Relation[];
  readonly updated_at: string;
  readonly approved_by: string;
  readonly body: string;
  readonly extra: Readonly<Record<string, unknown>>;
}

export interface Proposal {
  readonly id: ProposalId;
  readonly kind: ProposalKind;
  readonly status: ProposalStatus;
  readonly rule_id: RuleId;
  readonly title: string;
  readonly author: string;
  readonly created_at: string;
  readonly owner?: string;
  readonly tags?: readonly string[];
  readonly scope?: readonly string[];
  readonly relations?: readonly Relation[];
  readonly source?: string;
  readonly rationale?: string;
  readonly base_version?: number;
  readonly base_sha256?: string;
  readonly decided_by?: string;
  readonly decided_at?: string;
  readonly decision_note?: string;
  readonly body: string;
  readonly extra: Readonly<Record<string, unknown>>;
}

export interface WorkspacePaths {
  readonly root: string;
  readonly normaDir: string;
  readonly configPath: string;
  readonly readmePath: string;
  readonly rulesDir: string;
  readonly proposalsDir: string;
  readonly ledgerPath: string;
  readonly agentsPath: string;
}

export interface ResolveWorkspaceInput {
  readonly root?: string | undefined;
  readonly env?: string | undefined;
  readonly cwd: string;
}

export interface WorkspaceConfig {
  readonly schema_version: typeof CONFIG_SCHEMA_VERSION;
  readonly locale?: Locale;
}

export interface InitTemplates {
  readonly agentsBlock: () => string;
  readonly normaReadme: () => string;
}

export interface InitWorkspaceInput {
  readonly root: string;
  readonly locale: Locale;
  readonly templates: InitTemplates;
  readonly includeAgents?: boolean | undefined;
}

export interface InitWorkspaceResult {
  readonly root: string;
  readonly locale: Locale;
  readonly created: readonly string[];
  readonly existing: readonly string[];
  readonly agentsUpdated: boolean;
}

export function assertNever(value: never): never {
  throw new Error(`Unhandled value: ${String(value)}`);
}
