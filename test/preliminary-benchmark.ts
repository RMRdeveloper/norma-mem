import type { Locale, Rule } from "#core/types.ts";

import { makeRule } from "./helpers.ts";

export const BENCHMARK_LOCALES = ["es", "en-US"] as const satisfies readonly Locale[];

export const QUERY_TYPES = ["literal", "paraphrase", "ambiguous", "no_answer"] as const;

export type BenchmarkQueryType = (typeof QUERY_TYPES)[number];

export interface BenchmarkQuery {
  readonly id: string;
  readonly locale: Locale;
  readonly type: BenchmarkQueryType;
  readonly query: string;
  readonly expectedRuleIds: readonly string[];
}

export interface BenchmarkTypeSummary {
  readonly total: number;
  readonly answerable: number;
  readonly top1: number;
  readonly top3: number;
  readonly noAnswer: number;
  readonly abstention: number;
}

export interface BenchmarkSummary extends BenchmarkTypeSummary {
  readonly top1Recall: number;
  readonly top3Recall: number;
  readonly abstentionRate: number;
  readonly byType: Readonly<Record<BenchmarkQueryType, BenchmarkTypeSummary>>;
}

export const MINIMUM_RULES_PER_LOCALE = 8;
export const MINIMUM_QUERIES_PER_LOCALE = 15;
export const MINIMUM_QUERIES_PER_TYPE: Readonly<Record<BenchmarkQueryType, number>> = {
  literal: 4,
  paraphrase: 4,
  ambiguous: 3,
  no_answer: 4,
};
export const TOP3_THRESHOLD = 0.8;
export const ABSTENTION_THRESHOLD = 1;
export const SEARCH_LATENCY_BUDGET_MS = 1000;
export const LATENCY_CORPUS_SIZE = 100;

export const SPANISH_RULES: readonly Rule[] = [
  makeRule({
    id: "REG-FAC-001",
    title: "Facturación mensual de suscripciones",
    owner: "Finanzas",
    tags: ["facturación", "suscripciones", "cobros"],
    scope: ["billing", "checkout"],
    body: "Las suscripciones activas se facturan y se cobran una vez al mes, el último día hábil de cada mes. El cobro automático se realiza con el medio de pago registrado y los clientes reciben la factura por correo electrónico el mismo día.\n\nSi el pago se rechaza, reintentamos el cobro a los tres días y avisamos al cliente por correo. Las facturas incluyen el desglose del impuesto aplicable y cualquier descuento vigente en el momento del cobro.\n\nLos clientes pagan por adelantado el mes completo; si cancelan a mitad de mes, no se emite factura de abono.",
    relations: [{ type: "depends_on", target: "REG-IMP-001" }],
  }),
  makeRule({
    id: "REG-DES-001",
    title: "Descuento máximo por pedido",
    owner: "Ventas",
    tags: ["descuentos", "precios"],
    scope: ["sales", "checkout"],
    body: "El descuento manual máximo por pedido es del 15 % sobre el subtotal. Cualquier descuento superior requiere la aprobación de dirección.\n\nEl plan anual tiene un descuento estándar del 20 % que se aplica automáticamente en el checkout. Los descuentos no son acumulables con cupones promocionales.\n\nEl descuento se refleja en la factura del mes en que se confirma el pedido.",
    relations: [{ type: "related_to", target: "REG-FAC-001" }],
  }),
  makeRule({
    id: "REG-IMP-001",
    title: "Impuesto aplicable a las facturas",
    owner: "Impuestos",
    tags: ["impuestos", "iva", "facturación"],
    scope: ["billing", "tax"],
    body: "Las facturas aplican el IVA del 21 % sobre el importe de los productos y servicios. El impuesto se calcula sobre el importe después de aplicar descuentos y no incluye los gastos de transporte.\n\nLos clientes con residencia fuera del país pueden solicitar la exención de IVA si facilitan un número de identificación fiscal válido. Las facturas emitidas con exención no permiten cambios posteriores.\n\nLas facturas simplificadas no incluyen el desglose del impuesto por línea.",
  }),
  makeRule({
    id: "REG-ENV-001",
    title: "Plazos y costos de envío",
    owner: "Logística",
    tags: ["envíos", "logística", "plazos"],
    scope: ["shipping", "checkout"],
    body: "Los pedidos con dirección en la península se envían en un plazo de 2 a 4 días hábiles. Los envíos a las islas tardan entre 5 y 7 días hábiles.\n\nEl envío estándar es gratuito para pedidos superiores a 40 euros. Por debajo de ese importe se cobra un coste fijo de 4,95 euros. El envío express tiene un recargo de 8 euros y entrega en 24 horas.\n\nLos envíos se realizan con transportistas homologados y el cliente recibe un número de seguimiento por correo.",
  }),
  makeRule({
    id: "REG-DEV-001",
    title: "Devoluciones y reembolsos de pedidos",
    owner: "Atención al cliente",
    tags: ["devoluciones", "reembolsos", "pedidos"],
    scope: ["returns", "support"],
    body: "El cliente puede solicitar la devolución de un pedido dentro de los 30 días naturales posteriores a la entrega. El producto debe estar sin usar y con el embalaje original.\n\nPara iniciar la devolución, el cliente debe escribir a soporte con el número de pedido. Enviamos una etiqueta de devolución y el reembolso se emite en un plazo de 5 a 7 días hábiles tras recibir el artículo.\n\nLos gastos de envío de la devolución corren a cargo del cliente, salvo que el producto llegue defectuoso o incorrecto. En ese caso, el reembolso incluye el envío original.",
    relations: [{ type: "depends_on", target: "REG-ENV-001" }],
  }),
  makeRule({
    id: "REG-PRI-001",
    title: "Privacidad y retención de datos personales",
    owner: "Privacidad",
    tags: ["privacidad", "datos personales", "retención"],
    scope: ["privacy", "legal"],
    body: "Los datos personales de clientes y empleados se conservan solo durante el tiempo necesario para la finalidad del tratamiento. Los datos de facturación se guardan durante 6 años por obligación legal; el resto de datos se eliminan a los 24 meses.\n\nEl cliente puede solicitar el acceso, la rectificación o la supresión de sus datos personales escribiendo al equipo de privacidad. Las solicitudes se responden en un máximo de 30 días naturales.\n\nNo compartimos datos personales con terceros salvo obligación legal o consentimiento expreso del titular.",
    relations: [{ type: "related_to", target: "REG-PER-001" }],
  }),
  makeRule({
    id: "REG-PER-001",
    title: "Permisos de acceso a herramientas internas",
    owner: "Seguridad",
    tags: ["permisos", "accesos", "seguridad"],
    scope: ["access", "security"],
    body: "Los empleados acceden a las herramientas internas con su cuenta corporativa y con autenticación de dos factores obligatoria. Cada permiso se concede por el principio de mínimo privilegio y debe tener un responsable asignado.\n\nLos permisos de administración requieren la aprobación del responsable de seguridad y se revisan cada trimestre. Cuando una persona cambia de equipo, sus accesos anteriores se revocan en un plazo de 24 horas.\n\nEl acceso a datos personales solo se concede a los roles que lo necesitan para su trabajo y queda registrado en el historial de auditoría.",
    relations: [{ type: "depends_on", target: "REG-PRI-001" }],
  }),
  makeRule({
    id: "REG-RRH-001",
    title: "Vacaciones y permisos del personal",
    owner: "Personas",
    tags: ["rrhh", "vacaciones", "ausencias"],
    scope: ["hr", "people"],
    body: "Todos los empleados disfrutan de 23 días laborables de vacaciones al año. Los días no disfrutados se pueden trasladar al año siguiente hasta un máximo de 5 días.\n\nLas solicitudes de vacaciones se envían con al menos 15 días de antelación y necesitan la aprobación del responsable directo. Los permisos retribuidos por matrimonio, mudanza o fallecimiento de un familiar se conceden según el convenio vigente.\n\nDurante el período de prueba, las ausencias por enfermedad deben justificarse con un parte médico en un plazo de 48 horas.",
    relations: [{ type: "related_to", target: "REG-PER-001" }],
  }),
];

export const ENGLISH_RULES: readonly Rule[] = [
  makeRule({
    id: "REG-BIL-001",
    title: "Monthly subscription billing",
    owner: "Finance",
    tags: ["billing", "subscriptions", "invoices"],
    scope: ["billing", "checkout"],
    body: "Active subscriptions are billed monthly, on the last business day of the month. The automatic monthly charge uses the payment method on file, and customers receive the invoice by email on the billing date.\n\nIf a payment is declined, we retry the charge after three days and notify the customer by email. Invoices include a breakdown of the applicable tax and any discount in effect at the time of billing.\n\nCustomers pay for the full month in advance; if they cancel in the middle of the month, no credit invoice is issued.",
    relations: [{ type: "depends_on", target: "REG-TAX-001" }],
  }),
  makeRule({
    id: "REG-DSC-001",
    title: "Maximum manual discount per order",
    owner: "Sales",
    tags: ["discounts", "pricing"],
    scope: ["sales", "checkout"],
    body: "The maximum manual discount per order is 15% of the subtotal. Any higher discount requires management approval.\n\nAnnual plans include a standard 20% discount that is applied automatically at checkout. Discounts cannot be combined with promotional coupons.\n\nThe discount appears on the invoice for the month in which the order is confirmed.",
    relations: [{ type: "related_to", target: "REG-BIL-001" }],
  }),
  makeRule({
    id: "REG-TAX-001",
    title: "Sales tax on invoices",
    owner: "Tax",
    tags: ["tax", "sales tax", "invoices"],
    scope: ["billing", "tax"],
    body: "Invoices apply a 21% sales tax on the amount of products and services. The tax is calculated on the amount after discounts and excludes transport costs.\n\nCustomers outside the state can request a tax exemption if they provide a valid tax identification number. Invoices issued with an exemption cannot be changed later.\n\nSimplified invoices do not include a line-by-line breakdown of the tax.",
  }),
  makeRule({
    id: "REG-SHP-001",
    title: "Shipping times and costs",
    owner: "Logistics",
    tags: ["shipping", "logistics", "delivery"],
    scope: ["shipping", "checkout"],
    body: "Orders with a domestic address ship within 2 to 4 business days. Shipments to remote areas take between 5 and 7 business days.\n\nStandard shipping is free for orders over $40. Below that amount, a flat fee of $4.95 applies. Express shipping adds an $8 surcharge and delivers within 24 hours.\n\nShipments are handled by approved carriers, and the customer receives a tracking number by email.",
  }),
  makeRule({
    id: "REG-RET-001",
    title: "Returns and refunds for orders",
    owner: "Customer Care",
    tags: ["returns", "refunds", "orders"],
    scope: ["returns", "support"],
    body: "Customers may request a return within 30 calendar days after delivery. The product must be unused and in its original packaging.\n\nTo start a return, the customer must email support with the order number. We send a return label, and the refund is issued within 5 to 7 business days after we receive the item.\n\nReturn shipping costs are paid by the customer unless the product arrives damaged or incorrect. In that case, the refund includes the original shipping charge.",
    relations: [{ type: "depends_on", target: "REG-SHP-001" }],
  }),
  makeRule({
    id: "REG-PRV-001",
    title: "Privacy and retention of personal data",
    owner: "Privacy",
    tags: ["privacy", "personal data", "retention"],
    scope: ["privacy", "legal"],
    body: "We keep personal data from customers and employees only as long as needed for the purpose of processing. Billing data is stored for 6 years due to legal obligations; all other data is deleted after 24 months.\n\nCustomers may request access to, correction of, or deletion of their personal data by writing to the privacy team. Requests are answered within 30 calendar days.\n\nWe do not share personal data with third parties except when required by law or with the express consent of the data subject.",
    relations: [{ type: "depends_on", target: "REG-ACC-001" }],
  }),
  makeRule({
    id: "REG-ACC-001",
    title: "Access permissions for internal tools",
    owner: "Security",
    tags: ["access", "permissions", "security"],
    scope: ["access", "security"],
    body: "Employees access internal tools with their Marea account and mandatory two-factor authentication. Each permission is granted under the principle of least privilege and must have an assigned owner.\n\nThe security lead approves administrator permissions and reviews them every quarter. When a person changes teams, previous access is revoked within 24 hours.\n\nAccess to personal data is granted only to roles that need it for their work and is recorded in the audit log.",
  }),
  makeRule({
    id: "REG-HR-001",
    title: "Vacation and paid leave for staff",
    owner: "People",
    tags: ["hr", "vacation", "leave"],
    scope: ["hr", "people"],
    body: "All employees receive 23 business days of paid vacation per year. Unused days may be carried over to the next year up to a maximum of 5 days.\n\nVacation requests must be submitted at least 15 days in advance and require approval from the direct manager. Paid leave for marriage, relocation, or the death of a family member is granted under the applicable collective agreement.\n\nDuring the probation period, sick leave must be supported by a doctor's note within 48 hours.",
    relations: [{ type: "related_to", target: "REG-ACC-001" }],
  }),
];

export const PRELIMINARY_CORPUS: readonly Rule[] = [...SPANISH_RULES, ...ENGLISH_RULES];

type QueryRow = readonly [id: string, type: BenchmarkQueryType, query: string, expectedRuleIds: readonly string[]];

function buildQueries(locale: Locale, rows: readonly QueryRow[]): readonly BenchmarkQuery[] {
  return rows.map(([id, type, query, expectedRuleIds]) => ({ id, locale, type, query, expectedRuleIds }));
}

const EN_P1_QUERY = "How much of a discount can a sales rep give on an order without management approval?";

const SPANISH_QUERY_ROWS: readonly QueryRow[] = [
  ["ES-L1", "literal", "cobro automático mensual", ["REG-FAC-001"]],
  ["ES-L2", "literal", "exención de IVA", ["REG-IMP-001"]],
  ["ES-L3", "literal", "envío express en 24 horas", ["REG-ENV-001"]],
  ["ES-L4", "literal", "etiqueta de devolución y reembolso", ["REG-DEV-001"]],
  ["ES-L5", "literal", "retención de datos personales", ["REG-PRI-001"]],
  ["ES-P1", "paraphrase", "¿Qué descuento se puede dar a un pedido sin aprobación de dirección?", ["REG-DES-001"]],
  ["ES-P2", "paraphrase", "¿Cuándo se cobra a un cliente que paga cada mes?", ["REG-FAC-001"]],
  ["ES-P3", "paraphrase", "¿Cuántos días de vacaciones tiene el personal al año?", ["REG-RRH-001"]],
  ["ES-P4", "paraphrase", "¿Qué requisitos hay para los permisos de administración?", ["REG-PER-001"]],
  ["ES-P5", "paraphrase", "¿Durante cuánto tiempo guardamos los datos de facturación?", ["REG-PRI-001"]],
  ["ES-A1", "ambiguous", "descuentos", ["REG-DES-001", "REG-FAC-001", "REG-IMP-001"]],
  ["ES-A2", "ambiguous", "envíos", ["REG-ENV-001", "REG-DEV-001"]],
  ["ES-A3", "ambiguous", "empleados", ["REG-RRH-001", "REG-PER-001", "REG-PRI-001"]],
  ["ES-A4", "ambiguous", "acceso", ["REG-PER-001", "REG-PRI-001"]],
  ["ES-N1", "no_answer", "¿Se admiten mascotas en la oficina?", []],
  ["ES-N2", "no_answer", "¿Dónde puedo aparcar la bicicleta?", []],
  ["ES-N3", "no_answer", "¿Cuánto presupuesto hay para formación externa?", []],
  ["ES-N4", "no_answer", "¿Cada cuánto se actualizan las tarifas de proveedores?", []],
  ["ES-N5", "no_answer", "¿La compañía ofrece seguro dental?", []],
];

const ENGLISH_QUERY_ROWS: readonly QueryRow[] = [
  ["EN-L1", "literal", "automatic monthly charge", ["REG-BIL-001"]],
  ["EN-L2", "literal", "sales tax exemption", ["REG-TAX-001"]],
  ["EN-L3", "literal", "express shipping surcharge", ["REG-SHP-001"]],
  ["EN-L4", "literal", "return label and refund", ["REG-RET-001"]],
  ["EN-L5", "literal", "personal data retention", ["REG-PRV-001"]],
  ["EN-P1", "paraphrase", EN_P1_QUERY, ["REG-DSC-001"]],
  ["EN-P2", "paraphrase", "When do we charge a customer who pays every month?", ["REG-BIL-001"]],
  ["EN-P3", "paraphrase", "How many vacation days do employees get each year?", ["REG-HR-001"]],
  ["EN-P4", "paraphrase", "Who approves administrator permissions?", ["REG-ACC-001"]],
  ["EN-P5", "paraphrase", "How long do you keep billing data?", ["REG-PRV-001"]],
  ["EN-A1", "ambiguous", "discounts", ["REG-DSC-001", "REG-BIL-001", "REG-TAX-001"]],
  ["EN-A2", "ambiguous", "shipping", ["REG-SHP-001", "REG-RET-001"]],
  ["EN-A3", "ambiguous", "employees", ["REG-HR-001", "REG-ACC-001", "REG-PRV-001"]],
  ["EN-A4", "ambiguous", "access", ["REG-ACC-001", "REG-PRV-001"]],
  ["EN-N1", "no_answer", "What is the pet policy for the office?", []],
  ["EN-N2", "no_answer", "Is there covered parking for bicycles?", []],
  ["EN-N3", "no_answer", "How much is the budget for external training?", []],
  ["EN-N4", "no_answer", "How often are supplier rates updated?", []],
  ["EN-N5", "no_answer", "Does the company offer dental insurance?", []],
];

export const PRELIMINARY_QUERIES: readonly BenchmarkQuery[] = [
  ...buildQueries("es", SPANISH_QUERY_ROWS),
  ...buildQueries("en-US", ENGLISH_QUERY_ROWS),
];

export const RULE_MIRRORS: Readonly<Record<string, string>> = {
  "REG-FAC-001": "REG-BIL-001",
  "REG-DES-001": "REG-DSC-001",
  "REG-IMP-001": "REG-TAX-001",
  "REG-ENV-001": "REG-SHP-001",
  "REG-DEV-001": "REG-RET-001",
  "REG-PRI-001": "REG-PRV-001",
  "REG-PER-001": "REG-ACC-001",
  "REG-RRH-001": "REG-HR-001",
};

const TYPE_SUMMARIES: Readonly<Record<BenchmarkQueryType, BenchmarkTypeSummary>> = {
  literal: { total: 5, answerable: 5, top1: 5, top3: 5, noAnswer: 0, abstention: 0 },
  paraphrase: { total: 5, answerable: 5, top1: 5, top3: 5, noAnswer: 0, abstention: 0 },
  ambiguous: { total: 4, answerable: 4, top1: 4, top3: 4, noAnswer: 0, abstention: 0 },
  no_answer: { total: 5, answerable: 0, top1: 0, top3: 0, noAnswer: 5, abstention: 5 },
};

const LOCALE_SUMMARY: BenchmarkSummary = {
  total: 19,
  answerable: 14,
  top1: 14,
  top3: 14,
  noAnswer: 5,
  abstention: 5,
  top1Recall: 1,
  top3Recall: 1,
  abstentionRate: 1,
  byType: TYPE_SUMMARIES,
};

export const PRELIMINARY_RESULTS: Readonly<Record<Locale, BenchmarkSummary>> = {
  es: LOCALE_SUMMARY,
  "en-US": LOCALE_SUMMARY,
};

export const CROSS_LANGUAGE_TOP3: Readonly<
  Record<Locale, { readonly matched: number; readonly answerable: number; readonly top3Recall: number }>
> = {
  es: { matched: 4, answerable: 14, top3Recall: 4 / 14 },
  "en-US": { matched: 8, answerable: 14, top3Recall: 8 / 14 },
};
