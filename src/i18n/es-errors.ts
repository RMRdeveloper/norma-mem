import { CONFLICT_REASONS, STALE_REASONS } from "#core/reasons.ts";
import {
  CLI_OPTIONS,
  CONFIG_SCHEMA_VERSION,
  ERROR_PARAM_KEYS,
  ERROR_REASONS,
  LIMITS,
  RELATION_TYPES,
  USAGE_REASONS,
  VALIDATION_REASONS,
} from "#core/types.ts";
import { appendValidationGuidance, renderValidationMessage } from "#i18n/es-error-details.ts";
import { SUPPORTED_LOCALES, getParam, type ErrorMessages } from "#i18n/types.ts";

export const esErrors: ErrorMessages = {
  projectNotFound: (params) => {
    const start = getParam(params, ERROR_PARAM_KEYS.start);
    const suffix =
      "Ejecuta `norma init` en la raíz del proyecto, llama a `norma_init_project` por MCP con `{}` o pasa --root.";
    return start === ""
      ? `No se encontró norma/config.json. ${suffix}`
      : `No se encontró norma/config.json subiendo desde ${start}. ${suffix}`;
  },
  invalidConfig: (params) => {
    const detail = getParam(params, ERROR_PARAM_KEYS.detail);
    if (detail !== "") {
      return `La configuración de norma/config.json no es válida: ${detail}.`;
    }
    const reason = getParam(params, ERROR_PARAM_KEYS.reason);
    switch (reason) {
      case ERROR_REASONS.invalidLocale: {
        const value = getParam(params, ERROR_PARAM_KEYS.value);
        return `La configuración de norma/config.json no es válida: locale no soportado "${value}". Usa "es" o "en-US".`;
      }
      case ERROR_REASONS.missingConfig:
        return "No se encontró norma/config.json en la raíz del workspace.";
      case ERROR_REASONS.invalidJson:
        return "norma/config.json no contiene JSON válido.";
      case ERROR_REASONS.unsupportedSchemaVersion: {
        const value = getParam(params, ERROR_PARAM_KEYS.value);
        return value === ""
          ? `La versión de esquema de norma/config.json no está soportada; se espera ${CONFIG_SCHEMA_VERSION}.`
          : `La versión de esquema de norma/config.json no está soportada: "${value}". Se espera ${CONFIG_SCHEMA_VERSION}.`;
      }
      case ERROR_REASONS.invalidConfigShape:
        return "La configuración de norma/config.json no tiene la forma esperada.";
      default:
        return "La configuración de norma/config.json no es válida.";
    }
  },
  ruleNotFound: (params) => {
    const id = getParam(params, ERROR_PARAM_KEYS.id);
    const suffix =
      'Usa `norma_search_rules` con `{"query":"facturación"}` o `norma_context` con `{"task":"facturación"}` para localizarla y `norma_get_rule` con `{"rule_id":"REG-FAC-001"}` para leerla; no inventes la regla.';
    return id === "" ? `Regla no encontrada. ${suffix}` : `Regla no encontrada: ${id}. ${suffix}`;
  },
  proposalNotFound: (params) => {
    const id = getParam(params, ERROR_PARAM_KEYS.id);
    return id === ""
      ? 'Propuesta no encontrada. Llama a `norma_list_proposals` con `{"status":"pending"}` o `{"status":"all"}` y a `norma_review_proposal` con `{"proposal_id":"P-0001"}` para revisarla, o usa `norma review`.'
      : `Propuesta no encontrada: ${id}. Llama a \`norma_list_proposals\` con \`{"status":"pending"}\` o \`{"status":"all"}\` y a \`norma_review_proposal\` con \`{"proposal_id":"${id}"}\` para revisarla, o usa \`norma review\`.`;
  },
  proposalNotPending: (params) => {
    const id = getParam(params, ERROR_PARAM_KEYS.id);
    return id === ""
      ? 'La propuesta ya no está pendiente; solo se pueden aprobar o rechazar propuestas pendientes. Llama a `norma_list_proposals` con `{"status":"pending"}` para ver las pendientes; no se escribió nada.'
      : `La propuesta ${id} ya no está pendiente; solo se pueden aprobar o rechazar propuestas pendientes. Llama a \`norma_list_proposals\` con \`{"status":"pending"}\` para ver las pendientes; no se escribió nada.`;
  },
  confirmationRequired: (params) => {
    const tool = getParam(params, ERROR_PARAM_KEYS.tool);
    const example = getParam(params, ERROR_PARAM_KEYS.example);
    const base = "Esta operación requiere confirmación explícita de la persona (confirm: true). No se escribió nada.";
    if (tool === "") {
      return base;
    }
    const repeated =
      example === ""
        ? `Muestra a la persona el resumen y el diff, pide confirmación y repite la llamada a \`${tool}\` con \`confirm: true\`.`
        : `Muestra a la persona el resumen y el diff, pide confirmación y repite la llamada a \`${tool}\` con \`confirm: true\`, por ejemplo \`${example}\`.`;
    return `${base} ${repeated}`;
  },
  revisionRequired: (params) => {
    const proposalId = getParam(params, ERROR_PARAM_KEYS.proposalId) || "P-0001";
    const tool = getParam(params, ERROR_PARAM_KEYS.tool) || "norma_approve_proposal";
    const example =
      getParam(params, ERROR_PARAM_KEYS.example) ||
      `{"proposal_id":"${proposalId}","approved_by":"Ana Pérez","review_token":"<review_token>","confirm":true}`;
    return `La propuesta ${proposalId} necesita una revisión previa de su versión actual: falta el token de revisión o ya no coincide porque la propuesta o la regla cambiaron. No se escribió nada. Llama primero a \`norma_review_proposal\` con \`{"proposal_id":"${proposalId}"}\`, muestra a la persona el resumen y el diff y repite la llamada a \`${tool}\` con el \`review_token\` devuelto, \`confirm: true\` y el nombre indicado por la persona; por ejemplo \`${example}\`.`;
  },
  validation: (params) => {
    return renderValidationMessage(params);
  },
  invalidRelation: (params) => {
    const detail = getParam(params, ERROR_PARAM_KEYS.detail);
    if (detail !== "") {
      return appendValidationGuidance(`La relación no es válida: ${detail}.`, params);
    }
    const reason = getParam(params, ERROR_PARAM_KEYS.reason);
    let base = "La relación no es válida.";
    switch (reason) {
      case VALIDATION_REASONS.relationsNotList:
        base = "El campo relations debe ser una lista de objetos {type, target}.";
        break;
      case VALIDATION_REASONS.invalidRelationItem:
        base = "Cada relación debe ser un objeto con exactamente type y target.";
        break;
      case VALIDATION_REASONS.unsupportedRelationType: {
        const value = getParam(params, ERROR_PARAM_KEYS.value);
        base = `Tipo de relación no soportado: "${value}". Usa uno de: ${RELATION_TYPES.join(", ")}.`;
        break;
      }
      case VALIDATION_REASONS.invalidRelationTarget: {
        const target = getParam(params, ERROR_PARAM_KEYS.target);
        base = `El destino de la relación no es un ID de regla válido: "${target}".`;
        break;
      }
      case VALIDATION_REASONS.tooManyRelations:
        base = `Una regla admite como máximo ${LIMITS.maxRelations} relaciones.`;
        break;
      default:
        base = "La relación no es válida.";
        break;
    }
    return appendValidationGuidance(base, params);
  },
  brokenRelation: (params) => {
    const target = getParam(params, ERROR_PARAM_KEYS.target);
    return target === ""
      ? "La regla destino no existe. Crea primero la regla destino o corrige el target."
      : `La regla destino no existe: ${target}. Crea primero la regla destino o corrige el target.`;
  },
  selfReferencingRelation: (params) => {
    const target = getParam(params, ERROR_PARAM_KEYS.target);
    return target === ""
      ? "Una regla no puede relacionarse consigo misma."
      : `Una regla no puede relacionarse consigo misma: ${target}.`;
  },
  duplicateRelation: (params) => {
    const target = getParam(params, ERROR_PARAM_KEYS.target);
    return target === "" ? "La relación está duplicada." : `Relación duplicada hacia ${target}.`;
  },
  idConflict: (params) => {
    const id = getParam(params, ERROR_PARAM_KEYS.id);
    const reason = getParam(params, ERROR_PARAM_KEYS.reason);
    if (reason === CONFLICT_REASONS.ruleExists) {
      return id === ""
        ? "La regla ya existe; usa kind=update o elige otro ID."
        : `La regla ${id} ya existe; usa kind=update o elige otro ID.`;
    }
    if (reason === CONFLICT_REASONS.pendingDuplicate) {
      return id === ""
        ? "Ya existe una propuesta pendiente de creación para esa regla."
        : `Ya existe una propuesta pendiente de creación para la regla ${id}.`;
    }
    if (reason === CONFLICT_REASONS.fileExists) {
      return id === ""
        ? "El archivo de propuesta ya existe; vuelve a intentarlo."
        : `El archivo de la propuesta ${id} ya existe; vuelve a intentarlo.`;
    }
    return id === ""
      ? "El ID indicado ya está en uso por una regla o una propuesta pendiente."
      : `El ID ${id} ya está en uso por una regla o una propuesta pendiente.`;
  },
  staleProposal: (params) => {
    const id = getParam(params, ERROR_PARAM_KEYS.id);
    const ruleId = getParam(params, ERROR_PARAM_KEYS.ruleId) || "REG-FAC-001";
    const reason = getParam(params, ERROR_PARAM_KEYS.reason);
    const baseVersion = getParam(params, ERROR_PARAM_KEYS.baseVersion);
    const currentVersion = getParam(params, ERROR_PARAM_KEYS.currentVersion);
    const baseSha = getParam(params, ERROR_PARAM_KEYS.baseSha256);
    const currentSha = getParam(params, ERROR_PARAM_KEYS.currentSha256);
    let detail = `la regla cambió desde que se creó (base v${baseVersion || "?"} ${baseSha || "?"}; actual v${currentVersion || "?"} ${currentSha || "?"})`;
    if (reason === STALE_REASONS.baseMissing) {
      detail = `la propuesta no guarda base_version/base_sha256 de la regla sobre la que se creó (actual v${currentVersion || "?"} ${currentSha || "?"})`;
    } else if (reason === STALE_REASONS.versionMismatch) {
      detail = `la regla está en v${currentVersion || "?"} y la propuesta se creó sobre v${baseVersion || "?"}`;
    } else if (reason === STALE_REASONS.contentMismatch) {
      detail = `el contenido de la regla v${currentVersion || "?"} ya no coincide con el hash base de la propuesta`;
    }
    return `La propuesta ${id || "indicada"} está desactualizada: ${detail}. No se aplicó nada; llama a \`norma_get_rule\` con \`{"rule_id":"${ruleId}"}\` para revisar la regla actual y crea una nueva propuesta con \`norma_propose_change\`.`;
  },
  lockBusy: (params) => {
    const timeoutMs = getParam(params, ERROR_PARAM_KEYS.timeoutMs);
    const tool = getParam(params, ERROR_PARAM_KEYS.tool);
    const example = getParam(params, ERROR_PARAM_KEYS.example);
    const retry =
      tool === ""
        ? "vuelve a intentarlo."
        : example === ""
          ? `vuelve a intentarlo con \`${tool}\`.`
          : `vuelve a intentarlo con \`${tool}\`, por ejemplo \`${example}\`.`;
    return `Otro proceso está modificando la memoria y el bloqueo de decisión no se obtuvo en ${timeoutMs || "?"} ms. No se escribió nada; espera a que termine la otra decisión y ${retry}`;
  },
  unreadableMemory: (params) => {
    const count = getParam(params, ERROR_PARAM_KEYS.count);
    const files = getParam(params, ERROR_PARAM_KEYS.files);
    return `La memoria tiene ${count || "varios"} archivo(s) de reglas o propuestas ilegible(s): ${files || "consulta norma check"}. No se devuelven resultados parciales ni se escribe nada; ejecuta \`norma check\` o llama a \`norma_check\` con \`{}\` para ver el detalle y repara esos archivos.`;
  },
  invalidLedger: (params) => {
    const detail = getParam(params, ERROR_PARAM_KEYS.detail);
    const base =
      detail === ""
        ? "El libro de aprobaciones (norma/ledger.jsonl) no supera la verificación de integridad."
        : `El libro de aprobaciones (norma/ledger.jsonl) no supera la verificación de integridad: ${detail}.`;
    return `${base} No se escribió nada; revisa el ledger y usa \`norma_check\` con \`{}\` o \`norma check\`.`;
  },
  toolUnavailable: (params) => {
    const tool = getParam(params, ERROR_PARAM_KEYS.tool);
    const profile = getParam(params, ERROR_PARAM_KEYS.profile);
    const subject = tool === "" ? "La herramienta solicitada" : `La herramienta ${tool}`;
    const active = profile === "" ? "el perfil MCP activo" : `el perfil MCP activo (${profile})`;
    return `${subject} no está disponible en ${active} o no existe. Consulta tools/list y llama a una herramienta disponible, por ejemplo \`norma_context\` con \`{"task":"reglas de facturación"}\`; no se escribió nada.`;
  },
  usage: (params) => {
    const reason = getParam(params, ERROR_PARAM_KEYS.reason);
    switch (reason) {
      case USAGE_REASONS.invalidLocale: {
        const rawOption = getParam(params, ERROR_PARAM_KEYS.option);
        const option = rawOption === "" ? CLI_OPTIONS.lang : rawOption;
        const value = getParam(params, ERROR_PARAM_KEYS.value);
        const rawSupported = getParam(params, ERROR_PARAM_KEYS.supported);
        const supported = rawSupported === "" ? SUPPORTED_LOCALES.join(", ") : rawSupported;
        return `Valor no soportado para ${option}: "${value}". Usa uno de: ${supported}.`;
      }
      case USAGE_REASONS.unknownOption:
        return `Opción desconocida: ${getParam(params, ERROR_PARAM_KEYS.option)}. Usa --help para ver las opciones disponibles.`;
      case USAGE_REASONS.missingValue:
        return `La opción ${getParam(params, ERROR_PARAM_KEYS.option)} requiere un valor.`;
      case USAGE_REASONS.missingRequiredOption:
        return `Falta la opción obligatoria ${getParam(params, ERROR_PARAM_KEYS.option)}. Usa --help para ver el uso.`;
      case USAGE_REASONS.missingArgument:
        return `Falta un argumento obligatorio para el comando ${getParam(params, ERROR_PARAM_KEYS.value)}. Usa --help para ver la sintaxis.`;
      case USAGE_REASONS.invalidOptionValue: {
        const option = getParam(params, ERROR_PARAM_KEYS.option);
        const value = getParam(params, ERROR_PARAM_KEYS.value);
        const allowed = getParam(params, ERROR_PARAM_KEYS.allowed);
        return allowed === ""
          ? `Valor no válido para ${option}: "${value}".`
          : `Valor no válido para ${option}: "${value}". Valores admitidos: ${allowed}.`;
      }
      case USAGE_REASONS.conflictingOptions: {
        const option = getParam(params, ERROR_PARAM_KEYS.option);
        const other = getParam(params, ERROR_PARAM_KEYS.value);
        return `La opción ${option} no se puede combinar con ${other}.`;
      }
      case USAGE_REASONS.unexpectedArgument:
        return `Argumento inesperado: ${getParam(params, ERROR_PARAM_KEYS.value)}. Usa --help para ver la sintaxis.`;
      case USAGE_REASONS.unknownCommand:
        return `Comando desconocido: ${getParam(params, ERROR_PARAM_KEYS.value)}. Usa --help para ver los comandos disponibles.`;
      case USAGE_REASONS.missingCommand:
        return "Falta un comando. Usa --help para ver los comandos disponibles.";
      default:
        return "Uso incorrecto de la línea de comandos. Usa --help para ver la ayuda.";
    }
  },
  internal: (params) => {
    const detail = getParam(params, ERROR_PARAM_KEYS.detail);
    const suffix = "Vuelve a intentarlo; si persiste, activa NORMA_DEBUG=1 para ver el diagnóstico.";
    return detail === "" ? `Error interno inesperado. ${suffix}` : `Error interno inesperado: ${detail}. ${suffix}`;
  },
};
