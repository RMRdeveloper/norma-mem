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
  type ErrorParams,
} from "#core/types.ts";
import { SUPPORTED_LOCALES, getParam, type ErrorMessages } from "#i18n/types.ts";

function renderRuleStateReason(reason: string, params: ErrorParams): string | undefined {
  switch (reason) {
    case VALIDATION_REASONS.ruleNotFound: {
      const id = getParam(params, ERROR_PARAM_KEYS.id);
      return id === ""
        ? "La regla indicada no existe; usa kind=create para crear una regla nueva."
        : `La regla ${id} no existe; usa kind=create para crear una regla nueva.`;
    }
    case VALIDATION_REASONS.ruleNotActive: {
      const id = getParam(params, ERROR_PARAM_KEYS.id);
      return id === ""
        ? "La regla no está activa; solo se pueden actualizar o deprecar reglas activas."
        : `La regla ${id} no está activa; solo se pueden actualizar o deprecar reglas activas.`;
    }
    case VALIDATION_REASONS.noChanges:
      return "La propuesta de actualización no introduce ningún cambio respecto a la regla actual.";
    default:
      return undefined;
  }
}

interface ValidationReasonInput {
  readonly params: ErrorParams;
  readonly reason: string;
  readonly field: string;
}

function renderValidationReason({ params, reason, field }: ValidationReasonInput): string {
  const stateReason = renderRuleStateReason(reason, params);
  if (stateReason !== undefined) {
    return stateReason;
  }
  switch (reason) {
    case VALIDATION_REASONS.invalidRuleId:
      return "El ID de regla no es válido. Usa mayúsculas, números y guiones, por ejemplo REG-FAC-001.";
    case VALIDATION_REASONS.invalidProposalId:
      return "El ID de propuesta no es válido. Usa el formato P-0001.";
    case VALIDATION_REASONS.missingFrontmatter:
      return "El archivo no tiene frontmatter YAML delimitado por ---.";
    case VALIDATION_REASONS.unterminatedFrontmatter:
      return "El frontmatter YAML no está cerrado con ---.";
    case VALIDATION_REASONS.invalidYaml:
      return "El frontmatter YAML no se puede interpretar.";
    case VALIDATION_REASONS.invalidFrontmatter:
      return "El frontmatter YAML debe ser un objeto de campos.";
    case VALIDATION_REASONS.empty:
      return field === "" ? "Un campo obligatorio está vacío." : `El campo "${field}" no puede estar vacío.`;
    case VALIDATION_REASONS.tooLong:
      return field === ""
        ? "Un campo supera la longitud máxima permitida."
        : `El campo "${field}" supera la longitud máxima permitida.`;
    case VALIDATION_REASONS.tooManyItems:
      return field === ""
        ? "Una lista supera el número máximo de elementos permitido."
        : `El campo "${field}" supera el número máximo de elementos permitido.`;
    case VALIDATION_REASONS.invalidDate:
      return field === ""
        ? "Una fecha no es válida; usa el formato YYYY-MM-DD."
        : `El campo "${field}" debe ser una fecha válida con formato YYYY-MM-DD.`;
    case VALIDATION_REASONS.invalidTimestamp:
      return field === ""
        ? "Un timestamp no es válido; usa ISO 8601 UTC."
        : `El campo "${field}" debe ser un timestamp ISO 8601 UTC válido.`;
    default:
      return field === "" ? "Los datos no son válidos." : `El campo "${field}" tiene un tipo o valor no válido.`;
  }
}

export const esErrors: ErrorMessages = {
  projectNotFound: (params) => {
    const start = getParam(params, ERROR_PARAM_KEYS.start);
    const suffix = "Ejecuta `norma init` en la raíz del proyecto, usa `init_project` por MCP o pasa --root.";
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
    const suffix = "Usa search o context si no conoces el ID; no inventes la regla.";
    return id === "" ? `Regla no encontrada. ${suffix}` : `Regla no encontrada: ${id}. ${suffix}`;
  },
  proposalNotFound: (params) => {
    const id = getParam(params, ERROR_PARAM_KEYS.id);
    return id === ""
      ? "Propuesta no encontrada. Usa list_proposals o `norma review` para ver las disponibles."
      : `Propuesta no encontrada: ${id}. Usa list_proposals o \`norma review\` para ver las disponibles.`;
  },
  proposalNotPending: (params) => {
    const id = getParam(params, ERROR_PARAM_KEYS.id);
    return id === ""
      ? "La propuesta ya no está pendiente; solo se pueden aprobar o rechazar propuestas pendientes."
      : `La propuesta ${id} ya no está pendiente; solo se pueden aprobar o rechazar propuestas pendientes.`;
  },
  confirmationRequired: () =>
    "Esta operación requiere confirmación explícita de la persona (confirm: true). No se escribió nada.",
  validation: (params) => {
    const detail = getParam(params, ERROR_PARAM_KEYS.detail);
    if (detail !== "") {
      return `Los datos no son válidos: ${detail}.`;
    }
    return renderValidationReason({
      params,
      reason: getParam(params, ERROR_PARAM_KEYS.reason),
      field: getParam(params, ERROR_PARAM_KEYS.field),
    });
  },
  invalidRelation: (params) => {
    const detail = getParam(params, ERROR_PARAM_KEYS.detail);
    if (detail !== "") {
      return `La relación no es válida: ${detail}.`;
    }
    const reason = getParam(params, ERROR_PARAM_KEYS.reason);
    switch (reason) {
      case VALIDATION_REASONS.relationsNotList:
        return "El campo relations debe ser una lista de objetos {type, target}.";
      case VALIDATION_REASONS.invalidRelationItem:
        return "Cada relación debe ser un objeto con exactamente type y target.";
      case VALIDATION_REASONS.unsupportedRelationType: {
        const value = getParam(params, ERROR_PARAM_KEYS.value);
        return `Tipo de relación no soportado: "${value}". Usa uno de: ${RELATION_TYPES.join(", ")}.`;
      }
      case VALIDATION_REASONS.invalidRelationTarget: {
        const target = getParam(params, ERROR_PARAM_KEYS.target);
        return `El destino de la relación no es un ID de regla válido: "${target}".`;
      }
      case VALIDATION_REASONS.tooManyRelations:
        return `Una regla admite como máximo ${LIMITS.maxRelations} relaciones.`;
      default:
        return "La relación no es válida.";
    }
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
    return `La propuesta ${id || "indicada"} está desactualizada: ${detail}. No se aplicó nada; revisa la regla actual y crea una nueva propuesta.`;
  },
  lockBusy: (params) => {
    const timeoutMs = getParam(params, ERROR_PARAM_KEYS.timeoutMs);
    return `Otro proceso está modificando la memoria y el bloqueo de decisión no se obtuvo en ${timeoutMs || "?"} ms. No se escribió nada; espera a que termine la otra decisión y vuelve a intentarlo.`;
  },
  unreadableMemory: (params) => {
    const count = getParam(params, ERROR_PARAM_KEYS.count);
    const files = getParam(params, ERROR_PARAM_KEYS.files);
    return `La memoria tiene ${count || "varios"} archivo(s) de reglas o propuestas ilegible(s): ${files || "consulta norma check"}. No se devuelven resultados parciales ni se escribe nada; ejecuta \`norma check\` para ver el detalle y repara esos archivos.`;
  },
  invalidLedger: (params) => {
    const detail = getParam(params, ERROR_PARAM_KEYS.detail);
    const base =
      detail === ""
        ? "El libro de aprobaciones (norma/ledger.jsonl) no supera la verificación de integridad."
        : `El libro de aprobaciones (norma/ledger.jsonl) no supera la verificación de integridad: ${detail}.`;
    return `${base} No se escribió nada; revisa el ledger y usa \`norma check\`.`;
  },
  toolUnavailable: (params) => {
    const tool = getParam(params, ERROR_PARAM_KEYS.tool);
    return tool === ""
      ? "La herramienta solicitada no está disponible en el perfil MCP activo."
      : `La herramienta ${tool} no está disponible en el perfil MCP activo.`;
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
