import type { Tool } from "@modelcontextprotocol/sdk/types.js";

import type { ProposalLanguageWarning } from "#core/proposal-language.ts";
import type { Locale } from "#i18n/types.ts";

export type ListedTool = Tool;

export interface SchemaProperty {
  readonly description?: string;
  readonly type?: string;
  readonly enum?: readonly string[];
  readonly items?: { readonly properties?: Readonly<Record<string, SchemaProperty>> };
}

export interface SchemaShape {
  readonly type?: string;
  readonly properties?: Readonly<Record<string, SchemaProperty>>;
  readonly required?: readonly string[];
}

export interface CreatedJson {
  readonly proposal_id: string;
  readonly status: string;
  readonly rule_id: string;
  readonly kind: string;
  readonly file: string;
  readonly message: string;
  readonly language_warnings?: readonly ProposalLanguageWarning[];
}

export interface ReviewJson {
  readonly proposal: {
    readonly id: string;
    readonly title: string;
    readonly body: string;
    readonly rationale?: string;
  };
  readonly diff?: string;
  readonly current_rule?: unknown;
  readonly language_warnings?: readonly ProposalLanguageWarning[];
  readonly next_steps: readonly string[];
}

export interface CheckJson {
  readonly ok: boolean;
  readonly errors: readonly unknown[];
  readonly warnings: readonly unknown[];
}

export const PROPOSE_CHANGE_PROPERTIES = [
  "author",
  "body",
  "kind",
  "owner",
  "rationale",
  "relations",
  "rule_id",
  "scope",
  "source",
  "tags",
  "title",
] as const;

export const EXPECTED_PARAMETER_DESCRIPTIONS: Readonly<Record<Locale, Readonly<Record<string, string>>>> = {
  es: {
    title:
      "Título breve en lenguaje de negocio (máximo 200 caracteres); resume la regla para una persona, no la tarea técnica ni un identificador de ticket.",
    body: "Texto completo de la regla en lenguaje de negocio: qué debe cumplirse, para quién, alcance, límites y excepciones. Incluye términos técnicos solo si son imprescindibles para entender o aplicar la regla; no describas la implementación (endpoints, tablas, clases, frameworks o archivos) ni inventes detalles que la persona no haya indicado.",
    rationale:
      "Motivo de negocio del cambio: por qué se propone o qué problema resuelve, sin convertirlo en una especificación técnica.",
    owner: "Rol o equipo responsable de la regla (por ejemplo, Ventas o Finanzas), no una persona ni un alias técnico.",
    tags: "Etiquetas de negocio en minúsculas para agrupar la regla (por ejemplo, descuentos, facturacion); no uses nombres de tablas, clases ni repositorios.",
    scope:
      "Áreas o dominios de negocio donde aplica la regla (por ejemplo, ventas, facturacion); describe alcance de negocio, no componentes técnicos.",
    source:
      "Referencia breve a la política o documento de negocio de origen; no pegues rutas de código, logs ni credenciales.",
  },
  "en-US": {
    title:
      "Short business-language title (max 200 characters); summarize the rule for a person, not the technical task or a ticket ID.",
    body: "Full rule text in business language: what must be met, for whom, scope, limits, and exceptions. Include technical terms only when essential to understand or apply the rule; do not describe the implementation (endpoints, tables, classes, frameworks, or files) or invent details the person did not provide.",
    rationale:
      "Business reason for the change: why it is proposed or what problem it solves, without turning it into a technical specification.",
    owner: "Role or team accountable for the rule (for example, Sales or Finance), not a person or technical alias.",
    tags: "Lowercase business tags to group the rule (for example, discounts, billing); do not use table, class, or repository names.",
    scope:
      "Business areas or domains where the rule applies (for example, sales, billing); describe business scope, not technical components.",
    source: "Brief reference to the source business policy or document; do not paste code paths, logs, or credentials.",
  },
};

export const EXPECTED_PROPOSE_DESCRIPTION_PHRASES: Readonly<Record<Locale, readonly string[]>> = {
  es: [
    "Crea una propuesta pendiente para crear, actualizar o deprecar una regla de negocio, sin modificar el canon ni el ledger.",
    "Úsala cuando la persona pida cambiar la memoria o cuando detectes un hueco; no la uses para editar reglas directamente ni para aprobar o rechazar.",
    "Redacta `title`, `body` y `rationale` en lenguaje de negocio: qué debe cumplirse, para quién, alcance, límites y excepciones; incluye términos técnicos solo si son imprescindibles para entender o aplicar la regla y no describas la implementación (endpoints, tablas, clases, frameworks o archivos).",
    "Si la persona no dio un detalle técnico, no lo inventes; si un término técnico es necesario, explícalo en lenguaje de negocio.",
    "Después llama a `review_proposal`, muestra el resumen y el diff a la persona y pide confirmación antes de aprobar o rechazar.",
    'Ejemplo: `{"kind":"create","rule_id":"REG-DESC-001","title":"Descuento máximo por pedido","owner":"Ventas","body":"El descuento manual no supera el 15 % del subtotal; los descuentos superiores requieren autorización de dirección comercial."}`',
  ],
  "en-US": [
    "Creates a pending proposal to create, update, or deprecate a business rule without modifying the canon or ledger.",
    "Use it when the person asks to change memory or when you detect a gap; do not use it to edit rules directly or to approve or reject.",
    "Write `title`, `body`, and `rationale` in business language: what must be met, for whom, scope, limits, and exceptions; include technical terms only when essential to understand or apply the rule, and do not describe the implementation (endpoints, tables, classes, frameworks, or files).",
    "If the person did not provide a technical detail, do not invent it; if a technical term is essential, explain it in business language.",
    "Then call `review_proposal`, show the summary and diff to the person, and ask for confirmation before approving or rejecting.",
    'Example: `{"kind":"create","rule_id":"REG-DESC-001","title":"Maximum discount per order","owner":"Sales","body":"Manual discounts may not exceed 15% of the subtotal; higher discounts require authorization from commercial management."}`',
  ],
};

export const EXPECTED_LANGUAGE_NEXT_STEP: Readonly<Record<Locale, string>> = {
  es: "Si hay términos técnicos innecesarios, pide a la persona que confirme o corrija la propuesta antes de aprobar.",
  "en-US":
    "If there are unnecessary technical terms, ask the person to confirm or correct the proposal before approving.",
};

export const TECH_TITLE = "Añadir endpoint de descuentos";
export const TECH_BODY =
  "Añadir endpoint `POST /api/descuentos` que valide el payload con Zod y persista en la tabla `discounts`; el frontend mostrará un toast si falla. Ver src/descuentos.ts y https://ejemplo.com/especificacion; usar discountService con discount_limit.";
export const TECH_RATIONALE = "El frontend necesita el endpoint para validar el payload.";

export const CLEAN_TITLE = "Facturación de pedidos internacionales";
export const CLEAN_RATIONALE = "Reemplaza el control manual descrito en el ticket OPS-482.";
export const CLEAN_BODY =
  "Los pedidos con destino internacional se facturan en la moneda acordada con el cliente y solo se emiten cuando el pago esté confirmado. El usuario recibe la factura en su cuenta.";

export function schemaOf(tool: ListedTool): SchemaShape {
  return tool.inputSchema as SchemaShape;
}

export function withoutDescriptions(value: unknown): unknown {
  if (Array.isArray(value)) {
    return value.map((item) => withoutDescriptions(item));
  }
  if (typeof value === "object" && value !== null) {
    return Object.fromEntries(
      Object.entries(value)
        .filter(([key]) => key !== "description")
        .map(([key, nested]) => [key, withoutDescriptions(nested)]),
    );
  }
  return value;
}

export function hasWarning(
  warnings: readonly ProposalLanguageWarning[],
  code: string,
  field: string,
  term: string,
): boolean {
  return warnings.some((warning) => warning.code === code && warning.field === field && warning.term === term);
}
