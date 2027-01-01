import {
  LOCALE_WARNING_CODES,
  SUPPORTED_LOCALES,
  type Locale,
  type LocaleWarning,
  type LocaleWarningCode,
} from "#core/locale.ts";
import type { ContextMessages, SearchMessages } from "#core/messages.ts";
import {
  ERROR_CODES,
  type CliCommandName,
  type ErrorCode,
  type ErrorCodeKey,
  type ErrorParams,
  type IssueCode,
} from "#core/types.ts";
import type { McpMessages } from "#i18n/mcp-types.ts";

export { LOCALE_WARNING_CODES, SUPPORTED_LOCALES, type Locale, type LocaleWarning, type LocaleWarningCode };
export type { ContextMessages, SearchMessages };
export type {
  McpApproveDoneView,
  McpMessages,
  McpProposeChangeFieldMessages,
  McpToolMessages,
} from "#i18n/mcp-types.ts";

export type ErrorMessageKey = ErrorCodeKey;

export type ErrorMessage = (params: ErrorParams) => string;

export type ErrorMessages = Readonly<Record<ErrorMessageKey, ErrorMessage>>;

export const ERROR_MESSAGE_KEY_BY_CODE: Readonly<Record<ErrorCode, ErrorMessageKey>> = {
  [ERROR_CODES.projectNotFound]: "projectNotFound",
  [ERROR_CODES.invalidConfig]: "invalidConfig",
  [ERROR_CODES.ruleNotFound]: "ruleNotFound",
  [ERROR_CODES.proposalNotFound]: "proposalNotFound",
  [ERROR_CODES.proposalNotPending]: "proposalNotPending",
  [ERROR_CODES.confirmationRequired]: "confirmationRequired",
  [ERROR_CODES.validation]: "validation",
  [ERROR_CODES.invalidRelation]: "invalidRelation",
  [ERROR_CODES.brokenRelation]: "brokenRelation",
  [ERROR_CODES.selfReferencingRelation]: "selfReferencingRelation",
  [ERROR_CODES.duplicateRelation]: "duplicateRelation",
  [ERROR_CODES.idConflict]: "idConflict",
  [ERROR_CODES.staleProposal]: "staleProposal",
  [ERROR_CODES.lockBusy]: "lockBusy",
  [ERROR_CODES.unreadableMemory]: "unreadableMemory",
  [ERROR_CODES.invalidLedger]: "invalidLedger",
  [ERROR_CODES.toolUnavailable]: "toolUnavailable",
  [ERROR_CODES.usage]: "usage",
  [ERROR_CODES.internal]: "internal",
};

export interface IssueMessages {
  readonly invalidConfig: ErrorMessage;
  readonly invalidRule: ErrorMessage;
  readonly unknownRuleField: ErrorMessage;
  readonly duplicateId: ErrorMessage;
  readonly fileNameMismatch: ErrorMessage;
  readonly ruleWithoutApproval: ErrorMessage;
  readonly alteredRule: ErrorMessage;
  readonly missingRule: ErrorMessage;
  readonly invalidRelation: ErrorMessage;
  readonly brokenRelation: ErrorMessage;
  readonly selfReferencingRelation: ErrorMessage;
  readonly duplicateRelation: ErrorMessage;
  readonly relationToDeprecated: ErrorMessage;
  readonly invalidProposal: ErrorMessage;
  readonly stalePendingProposal: ErrorMessage;
  readonly duplicateProposal: ErrorMessage;
  readonly proposalWithoutDecision: ErrorMessage;
  readonly decisionWithoutProposal: ErrorMessage;
  readonly ledgerJson: ErrorMessage;
  readonly ledgerSequence: ErrorMessage;
  readonly ledgerChain: ErrorMessage;
  readonly ledgerHash: ErrorMessage;
  readonly ledgerFields: ErrorMessage;
  readonly pendingDecision: ErrorMessage;
}

export type IssueMessageKey = keyof IssueMessages;

export const ISSUE_MESSAGE_KEY_BY_CODE: Readonly<Record<IssueCode, IssueMessageKey>> = {
  config_invalida: "invalidConfig",
  regla_invalida: "invalidRule",
  regla_campo_desconocido: "unknownRuleField",
  id_duplicado: "duplicateId",
  nombre_archivo: "fileNameMismatch",
  regla_sin_aprobacion: "ruleWithoutApproval",
  regla_alterada: "alteredRule",
  regla_ausente: "missingRule",
  relacion_invalida: "invalidRelation",
  relacion_rota: "brokenRelation",
  relacion_autoreferencia: "selfReferencingRelation",
  relacion_duplicada: "duplicateRelation",
  relacion_con_deprecada: "relationToDeprecated",
  propuesta_invalida: "invalidProposal",
  propuesta_pendiente_obsoleta: "stalePendingProposal",
  propuesta_duplicada: "duplicateProposal",
  propuesta_sin_decision: "proposalWithoutDecision",
  decision_sin_propuesta: "decisionWithoutProposal",
  ledger_json: "ledgerJson",
  ledger_secuencia: "ledgerSequence",
  ledger_encadenamiento: "ledgerChain",
  ledger_hash: "ledgerHash",
  ledger_campos: "ledgerFields",
  decision_pendiente: "pendingDecision",
};

export interface IssueLevels {
  readonly error: string;
  readonly warning: string;
}

export interface CliWarningMessages {
  readonly invalidEnvLocale: (value: string, activeLocale: string) => string;
}

export interface CliHelpMessages {
  readonly general: (version: string) => string;
  readonly commands: Readonly<Record<CliCommandName, string>>;
}

export interface CliInitView {
  readonly root: string;
  readonly created: readonly string[];
  readonly existing: readonly string[];
  readonly agentsUpdated: boolean;
  readonly alreadyInitialized: boolean;
}

export interface CliInitMessages {
  readonly rendered: (view: CliInitView) => string;
}

export interface CliCheckStatsView {
  readonly rules: number;
  readonly active: number;
  readonly deprecated: number;
  readonly proposals: number;
  readonly pending: number;
  readonly ledgerEntries: number;
}

export interface CliCheckMessages {
  readonly stats: (stats: CliCheckStatsView) => string;
  readonly clean: string;
}

export interface CliRuleView {
  readonly id: string;
  readonly title: string;
  readonly status: string;
  readonly version: number;
  readonly owner: string;
  readonly tags: readonly string[];
  readonly scope: readonly string[];
  readonly relations: readonly string[];
  readonly source: string | undefined;
  readonly updatedAt: string;
  readonly approvedBy: string;
  readonly path: string;
  readonly body: string;
}

export interface CliShowMessages {
  readonly rule: (rule: CliRuleView) => string;
}

export interface CliSearchHitView {
  readonly id: string;
  readonly version: number;
  readonly status: string;
  readonly title: string;
  readonly score: string;
  readonly snippet: string;
}

export interface CliSearchMessages {
  readonly hit: (hit: CliSearchHitView) => string;
}

export interface CliListRuleView {
  readonly id: string;
  readonly version: number;
  readonly status: string;
  readonly title: string;
  readonly owner: string;
}

export interface CliListMessages {
  readonly line: (rule: CliListRuleView) => string;
  readonly empty: string;
}

export interface CliProposeMessages {
  readonly created: (proposalId: string) => string;
}

export interface CliProposalSummaryView {
  readonly id: string;
  readonly kind: string;
  readonly status: string;
  readonly ruleId: string;
  readonly title: string;
  readonly author: string;
  readonly createdAt: string;
}

export interface CliReviewRuleView {
  readonly version: number;
  readonly status: string;
}

export interface CliProposalDetailView extends CliProposalSummaryView {
  readonly owner?: string | undefined;
  readonly tags?: readonly string[] | undefined;
  readonly scope?: readonly string[] | undefined;
  readonly relations?: readonly string[] | undefined;
  readonly source?: string | undefined;
  readonly rationale?: string | undefined;
  readonly decidedBy?: string | undefined;
  readonly decidedAt?: string | undefined;
  readonly decisionNote?: string | undefined;
  readonly body: string;
  readonly currentRule?: CliReviewRuleView | undefined;
  readonly diff?: string | undefined;
}

export interface CliReviewMessages {
  readonly currentLabel: string;
  readonly proposedLabel: string;
  readonly empty: string;
  readonly summaryLine: (summary: CliProposalSummaryView) => string;
  readonly detail: (view: CliProposalDetailView) => string;
}

export interface CliApproveView {
  readonly proposalId: string;
  readonly ruleId: string;
  readonly ruleVersion: number;
  readonly file: string;
  readonly ledgerSeq: number;
}

export interface CliApproveMessages {
  readonly done: (view: CliApproveView) => string;
}

export interface CliRejectView {
  readonly proposalId: string;
  readonly ruleId: string;
  readonly ledgerSeq: number;
}

export interface CliRejectMessages {
  readonly done: (view: CliRejectView) => string;
}

export interface CliMessages {
  readonly versionLine: (version: string) => string;
  readonly help: (version: string) => string;
  readonly commandHelp: (command: CliCommandName) => string;
  readonly warnings: CliWarningMessages;
  readonly bodyFileError: (path: string) => string;
  readonly init: CliInitMessages;
  readonly check: CliCheckMessages;
  readonly search: CliSearchMessages;
  readonly show: CliShowMessages;
  readonly list: CliListMessages;
  readonly propose: CliProposeMessages;
  readonly review: CliReviewMessages;
  readonly approve: CliApproveMessages;
  readonly reject: CliRejectMessages;
}

export interface TemplateMessages {
  readonly agentsBlock: () => string;
  readonly normaReadme: () => string;
}

export interface Messages {
  readonly locale: Locale;
  readonly errors: ErrorMessages;
  readonly issues: IssueMessages;
  readonly issueLevels: IssueLevels;
  readonly cli: CliMessages;
  readonly templates: TemplateMessages;
  readonly context: ContextMessages;
  readonly search: SearchMessages;
  readonly mcp: McpMessages;
}

export function getParam(params: ErrorParams, key: string): string {
  const value = params[key];
  return value === undefined ? "" : String(value);
}
