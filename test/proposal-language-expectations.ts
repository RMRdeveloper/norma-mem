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
  readonly review_token?: string;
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
      'Título breve en lenguaje de negocio (máximo 200 caracteres); resume la regla para una persona, no la tarea técnica ni un identificador de ticket; en `create` es obligatorio y en `update`/`deprecate` si se omite se conserva el actual; ejemplo: "Descuento máximo por pedido".',
    body: "Texto completo de la regla en lenguaje de negocio (máximo 65536 caracteres): qué debe cumplirse, para quién, alcance, límites y excepciones; incluye términos técnicos solo si son imprescindibles para entender o aplicar la regla, no describas la implementación (endpoints, tablas, clases, frameworks o archivos) ni inventes detalles que la persona no haya indicado; es obligatorio en `create` y `update` y opcional como motivo en `deprecate`.",
    rationale:
      "Motivo de negocio del cambio (máximo 2000 caracteres): por qué se propone o qué problema resuelve, sin convertirlo en una especificación técnica; opcional.",
    owner:
      "Rol o equipo responsable de la regla (por ejemplo, Ventas o Finanzas), no una persona ni un alias técnico; máximo 120 caracteres, obligatorio en `create` y si se omite en `update` se conserva el actual.",
    tags: 'Lista de hasta 30 etiquetas de negocio en minúsculas para agrupar la regla (por ejemplo, `["descuentos","facturacion"]`); no uses nombres de tablas, clases ni repositorios; si se omite en `update`, se conservan las actuales.',
    scope:
      'Lista de hasta 30 áreas o dominios de negocio donde aplica la regla (por ejemplo, `["ventas","facturacion"]`); describe alcance de negocio, no componentes técnicos; si se omite en `update`, se conserva el actual.',
    source:
      "Referencia breve a la política o documento de negocio de origen (máximo 500 caracteres); no pegues rutas de código, logs ni credenciales; opcional y en `update` si se omite se conserva el valor actual.",
  },
  "en-US": {
    title:
      'Short business-language title (max 200 characters); summarize the rule for a person, not the technical task or a ticket ID; in `create` it is required, and in `update`/`deprecate` omitting it keeps the current title; example: "Maximum discount per order".',
    body: "Full rule text in business language (max 65536 characters): what must be met, for whom, scope, limits, and exceptions; include technical terms only when essential to understand or apply the rule, do not describe the implementation (endpoints, tables, classes, frameworks, or files), and do not invent details the person did not provide; it is required in `create` and `update` and optional as a reason in `deprecate`.",
    rationale:
      "Business reason for the change (max 2000 characters): why it is proposed or what problem it solves, without turning it into a technical specification; optional.",
    owner:
      "Role or team accountable for the rule (for example, Sales or Finance), not a person or technical alias; max 120 characters, required in `create`, and in `update` omitting it keeps the current owner.",
    tags: 'List of up to 30 lowercase business tags to group the rule (for example, `["discounts","billing"]`); do not use table, class, or repository names; in `update`, omitting it keeps the current tags.',
    scope:
      'List of up to 30 business areas or domains where the rule applies (for example, `["sales","billing"]`); describe business scope, not technical components; in `update`, omitting it keeps the current scope.',
    source:
      "Brief reference to the source business policy or document (max 500 characters); do not paste code paths, logs, or credentials; optional, and in `update` omitting it keeps the current value.",
  },
};

export const EXPECTED_PROPOSE_DESCRIPTION_PHRASES: Readonly<Record<Locale, readonly string[]>> = {
  es: [
    "Crea una propuesta `pending` para crear (`create`), actualizar (`update`) o deprecar (`deprecate`) una regla de negocio sin modificar el canon ni el ledger",
    "`language_warnings` no bloqueantes que no reescriben ni guardan la propuesta",
    "Úsala cuando la persona pida añadir, cambiar o retirar una regla de negocio o cuando detectes un hueco en la memoria",
    "No la uses para editar reglas o el ledger directamente ni para aprobar o rechazar",
    "Redacta `title`, `body` y `rationale` en lenguaje de negocio",
    "no describas la implementación (endpoints, tablas, clases, frameworks o archivos)",
    "Después llama a `norma_review_proposal`",
    'ejemplo de argumentos: `{"kind":"create","rule_id":"REG-DESC-001","title":"Descuento máximo por pedido","owner":"Ventas","body":"El descuento manual no supera el 15 % del subtotal"}`',
  ],
  "en-US": [
    "Creates a `pending` proposal to create (`create`), update (`update`), or deprecate (`deprecate`) a business rule without modifying the canon or ledger",
    "non-blocking `language_warnings` that do not rewrite or store the proposal",
    "Use it when the person asks to add, change, or retire a business rule or when you detect a gap in memory",
    "Do not use it for editing rules or the ledger directly or for approving or rejecting",
    "Write `title`, `body`, and `rationale` in business language",
    "do not describe the implementation (endpoints, tables, classes, frameworks, or files)",
    "Then call `norma_review_proposal`",
    'argument example: `{"kind":"create","rule_id":"REG-DISC-001","title":"Maximum discount per order","owner":"Sales","body":"Manual discounts do not exceed 15% of the subtotal"}`',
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
