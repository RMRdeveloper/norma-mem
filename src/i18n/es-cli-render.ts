import { listOrDash, statusLabel } from "#i18n/es-cli-format.ts";
import type {
  CliApproveMessages,
  CliCheckMessages,
  CliInitMessages,
  CliListMessages,
  CliProposeMessages,
  CliRejectMessages,
  CliSearchMessages,
  CliShowMessages,
} from "#i18n/types.ts";

const init: CliInitMessages = {
  rendered: (view) => {
    const lines = [
      view.alreadyInitialized
        ? `Proyecto Norma ya inicializado en ${view.root}`
        : `Proyecto Norma inicializado en ${view.root}`,
      "",
    ];
    if (view.created.length > 0) {
      lines.push("Creados:", ...view.created.map((path) => `  - ${path}`), "");
    }
    if (view.existing.length > 0) {
      lines.push("Ya existían:", ...view.existing.map((path) => `  - ${path}`), "");
    }
    if (view.agentsUpdated) {
      lines.push("Bloque de AGENTS.md actualizado.", "");
    }
    lines.push(
      "Próximos pasos:",
      "  - Crea una propuesta con `norma propose ...`.",
      '  - Revísala con `norma review <id>` y apruébala con `norma approve <id> --by "<nombre>"`.',
      "  - Verifica la memoria con `norma check`.",
    );
    return lines.join("\n");
  },
};

const check: CliCheckMessages = {
  stats: ({ rules, active, deprecated, proposals, pending, ledgerEntries }) =>
    `Estadísticas: reglas ${rules} (activas ${active}, deprecadas ${deprecated}) · propuestas ${proposals} (pendientes ${pending}) · entradas del ledger ${ledgerEntries}`,
  clean: "Sin errores ni avisos.",
};

const search: CliSearchMessages = {
  hit: ({ id, version, status, title, score, snippet }) =>
    `${id}  v${version}  [${statusLabel(status)}]  ${title}  (${score})\n  ${snippet}`,
};

const show: CliShowMessages = {
  rule: (rule) =>
    [
      `[${rule.id}] ${rule.title}`,
      `Estado: ${statusLabel(rule.status)}`,
      `Versión: ${rule.version}`,
      `Responsable: ${rule.owner}`,
      `Etiquetas: ${listOrDash(rule.tags)}`,
      `Ámbito: ${listOrDash(rule.scope)}`,
      `Relaciones: ${listOrDash(rule.relations)}`,
      `Fuente: ${rule.source ?? "—"}`,
      `Actualizada: ${rule.updatedAt}`,
      `Aprobada por: ${rule.approvedBy}`,
      `Ruta: ${rule.path}`,
      "",
      rule.body,
    ].join("\n"),
};

const list: CliListMessages = {
  line: ({ id, version, status, title, owner }) => `${id}  v${version}  [${statusLabel(status)}]  ${title} — ${owner}`,
  empty: "No hay reglas que mostrar.",
};

const propose: CliProposeMessages = {
  created: (proposalId) =>
    `Propuesta ${proposalId} creada (pendiente de aprobación humana). Revisa: norma review ${proposalId}`,
};

const approve: CliApproveMessages = {
  done: ({ proposalId, ruleId, ruleVersion, file, ledgerSeq }) =>
    `Propuesta ${proposalId} aprobada.\nRegla ${ruleId} queda en v${ruleVersion} y registrada en el ledger (seq ${ledgerSeq}).\nArchivo: ${file}`,
};

const reject: CliRejectMessages = {
  done: ({ proposalId, ruleId, ledgerSeq }) =>
    `Propuesta ${proposalId} rechazada y registrada en el ledger (seq ${ledgerSeq}).\nRegla: ${ruleId}`,
};

export const esCliOutput = { init, check, search, show, list, propose, approve, reject } as const;
