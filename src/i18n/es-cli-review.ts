import { listOrDash, statusLabel } from "#i18n/es-cli-format.ts";
import type { CliProposalDetailView, CliReviewMessages, CliReviewRuleView } from "#i18n/types.ts";

function optionalLine(label: string, value: string | undefined): readonly string[] {
  if (value === undefined || value === "") {
    return [];
  }
  return [`${label}: ${value}`];
}

function listLine(label: string, items: readonly string[] | undefined): readonly string[] {
  if (items === undefined) {
    return [];
  }
  return [`${label}: ${listOrDash(items)}`];
}

function currentRuleLine(rule: CliReviewRuleView | undefined): readonly string[] {
  if (rule === undefined) {
    return [];
  }
  return [`Estado actual de la regla: v${rule.version} · ${statusLabel(rule.status)}`];
}

function bodySection(kind: string, body: string): readonly string[] {
  if (kind === "create") {
    return ["Cuerpo de la regla nueva:", body];
  }
  if (kind === "update") {
    return ["Cuerpo propuesto:", body];
  }
  if (kind === "deprecate") {
    return ["Motivo de la deprecación:", body.trim() === "" ? "—" : body];
  }
  return [body];
}

function decisionLines(view: CliProposalDetailView): readonly string[] {
  if (view.status === "pending") {
    return [];
  }
  return [
    ...optionalLine("Decidida por", view.decidedBy),
    ...optionalLine("Decidida en", view.decidedAt),
    ...optionalLine("Nota", view.decisionNote),
  ];
}

function pendingHints(view: CliProposalDetailView): readonly string[] {
  if (view.status !== "pending") {
    return [];
  }
  return [
    `Para aprobar: norma approve ${view.id} --by "<nombre>"`,
    `Para rechazar: norma reject ${view.id} --by "<nombre>" --reason "<motivo>"`,
  ];
}

function renderDetail(view: CliProposalDetailView): string {
  const header = [
    `Propuesta ${view.id} (${view.kind}, ${view.status})`,
    `Regla: ${view.ruleId}`,
    `Título: ${view.title}`,
    `Autor: ${view.author}`,
    `Creada: ${view.createdAt}`,
  ];
  const metadata = [
    ...optionalLine("Responsable", view.owner),
    ...listLine("Etiquetas", view.tags),
    ...listLine("Ámbito", view.scope),
    ...listLine("Relaciones", view.relations),
    ...optionalLine("Fuente", view.source),
    ...optionalLine("Motivo", view.rationale),
    ...currentRuleLine(view.currentRule),
  ];
  const body = bodySection(view.kind, view.body);
  const diff = view.diff === undefined ? [] : ["Diff:", view.diff];
  const sections = [header, metadata, body, diff, decisionLines(view), pendingHints(view)];
  return sections
    .filter((lines) => lines.length > 0)
    .map((lines) => lines.join("\n"))
    .join("\n\n");
}

export const esCliReview: CliReviewMessages = {
  currentLabel: "actual",
  proposedLabel: "propuesto",
  empty: "No hay propuestas que mostrar.",
  summaryLine: ({ id, kind, status, ruleId, title, author, createdAt }) =>
    `${id}  ${kind}  ${status}  ${ruleId}  ${title} — ${author} · ${createdAt}`,
  detail: renderDetail,
};
