import { ERROR_PARAM_KEYS, VALIDATION_REASONS, type ErrorParams } from "#core/types.ts";
import { getParam } from "#i18n/types.ts";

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

export function appendValidationGuidance(base: string, params: ErrorParams): string {
  const tool = getParam(params, ERROR_PARAM_KEYS.tool);
  if (tool === "") {
    return base;
  }
  const field = getParam(params, ERROR_PARAM_KEYS.field);
  const example = getParam(params, ERROR_PARAM_KEYS.example);
  const subject = field === "" ? "los campos indicados" : `el campo "${field}"`;
  const call = example === "" ? `\`${tool}\`` : `\`${tool}\`, por ejemplo \`${example}\``;
  return `${base} Revisa ${subject} y vuelve a llamar a ${call}.`;
}

export function renderValidationMessage(params: ErrorParams): string {
  const detail = getParam(params, ERROR_PARAM_KEYS.detail);
  if (detail !== "") {
    return appendValidationGuidance(`Los datos no son válidos: ${detail}.`, params);
  }
  const base = renderValidationReason({
    params,
    reason: getParam(params, ERROR_PARAM_KEYS.reason),
    field: getParam(params, ERROR_PARAM_KEYS.field),
  });
  return appendValidationGuidance(base, params);
}
