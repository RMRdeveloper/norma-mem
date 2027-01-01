import assert from "node:assert/strict";

import type { Tool } from "@modelcontextprotocol/sdk/types.js";

import type { Locale } from "#i18n/types.ts";

export const WORKSPACE_ORDER = [
  "norma_context",
  "norma_search_rules",
  "norma_get_rule",
  "norma_list_rules",
  "norma_propose_change",
  "norma_review_proposal",
  "norma_list_proposals",
  "norma_approve_proposal",
  "norma_reject_proposal",
  "norma_check",
] as const;

export const NO_APPROVE_ORDER = [
  "norma_context",
  "norma_search_rules",
  "norma_get_rule",
  "norma_list_rules",
  "norma_propose_change",
  "norma_review_proposal",
  "norma_list_proposals",
  "norma_check",
] as const;

export const READ_ONLY_ORDER = [
  "norma_context",
  "norma_search_rules",
  "norma_get_rule",
  "norma_list_rules",
  "norma_review_proposal",
  "norma_list_proposals",
  "norma_check",
] as const;

export interface ExpectedAnnotations {
  readonly readOnlyHint: boolean;
  readonly destructiveHint: boolean;
  readonly idempotentHint: boolean;
  readonly openWorldHint: boolean;
}

const READ_ONLY: ExpectedAnnotations = {
  readOnlyHint: true,
  destructiveHint: false,
  idempotentHint: true,
  openWorldHint: false,
};

export const EXPECTED_ANNOTATIONS: Readonly<Record<string, ExpectedAnnotations>> = {
  norma_init_project: {
    readOnlyHint: false,
    destructiveHint: false,
    idempotentHint: true,
    openWorldHint: false,
  },
  norma_context: READ_ONLY,
  norma_search_rules: READ_ONLY,
  norma_get_rule: READ_ONLY,
  norma_list_rules: READ_ONLY,
  norma_propose_change: {
    readOnlyHint: false,
    destructiveHint: false,
    idempotentHint: false,
    openWorldHint: false,
  },
  norma_review_proposal: READ_ONLY,
  norma_list_proposals: READ_ONLY,
  norma_approve_proposal: {
    readOnlyHint: false,
    destructiveHint: true,
    idempotentHint: true,
    openWorldHint: false,
  },
  norma_reject_proposal: {
    readOnlyHint: false,
    destructiveHint: false,
    idempotentHint: true,
    openWorldHint: false,
  },
  norma_check: READ_ONLY,
};

interface SchemaProperty {
  readonly description?: string;
  readonly type?: string;
  readonly const?: unknown;
  readonly pattern?: string;
  readonly minimum?: number;
  readonly maximum?: number;
  readonly enum?: readonly string[];
  readonly properties?: Readonly<Record<string, SchemaProperty>>;
  readonly items?: SchemaProperty;
  readonly additionalProperties?: unknown;
}

export interface SchemaShape {
  readonly type?: string;
  readonly properties?: Readonly<Record<string, SchemaProperty>>;
  readonly required?: readonly string[];
  readonly additionalProperties?: unknown;
  readonly anyOf?: unknown;
  readonly oneOf?: unknown;
}

interface PropertyDescriptionCheck {
  readonly properties: Readonly<Record<string, SchemaProperty>>;
  readonly toolName: string;
  readonly locale: Locale;
  readonly prefix?: string;
}

export function schemaOf(tool: Tool): SchemaShape {
  return tool.inputSchema as SchemaShape;
}

export function countSentences(description: string): number {
  return (description.match(/[.!?](?=\s|$)/gu) ?? []).length;
}

function assertAcceptsSpanish(description: string, locale: Locale, label: string): void {
  if (locale === "en-US") {
    assert.equal(/[áéíóúüñ¿¡]/u.test(description), false, label);
  }
}

function assertPropertyDescriptions({ properties, toolName, locale, prefix = "" }: PropertyDescriptionCheck): void {
  for (const [name, property] of Object.entries(properties)) {
    const label = `${locale}:${toolName}:${prefix}${name}`;
    assert.equal(typeof property.description, "string", label);
    assert.ok((property.description ?? "").trim().length > 0, label);
    assertAcceptsSpanish(property.description ?? "", locale, label);
    if (property.items?.properties !== undefined) {
      assert.equal(property.items.additionalProperties, false, `${label}:items.additionalProperties`);
      assertPropertyDescriptions({
        properties: property.items.properties,
        toolName,
        locale,
        prefix: `${prefix}${name}[]:`,
      });
    }
  }
}

export function assertStrictDescribedSchema(tool: Tool, locale: Locale): void {
  const schema = schemaOf(tool);
  assert.equal(schema.type, "object", `${locale}:${tool.name}`);
  assert.equal(schema.additionalProperties, false, `${locale}:${tool.name}`);
  assert.equal(schema.anyOf, undefined, `${locale}:${tool.name}`);
  assert.equal(schema.oneOf, undefined, `${locale}:${tool.name}`);
  assert.ok(schema.properties !== undefined, `${locale}:${tool.name}`);
  assertPropertyDescriptions({ properties: schema.properties ?? {}, toolName: tool.name, locale });
}

export function assertDescriptionContract(tool: Tool, locale: Locale): void {
  const description = tool.description ?? "";
  const sentences = countSentences(description);
  assert.ok(sentences >= 4 && sentences <= 6, `${locale}:${tool.name}:${sentences}`);
  assertAcceptsSpanish(description, locale, `${locale}:${tool.name}`);
  if (locale === "es") {
    assert.match(description, /Úsala cuando/u, tool.name);
    assert.match(description, /No la uses para/u, tool.name);
    if (tool.name !== "norma_check") {
      assert.match(description, /ejemplo/iu, tool.name);
    }
    return;
  }
  assert.match(description, /Use it when/u, tool.name);
  assert.match(description, /Do not use it for/u, tool.name);
  if (tool.name !== "norma_check") {
    assert.match(description, /example/iu, tool.name);
  }
}

export function assertInstructionsContract(instructions: string, locale: Locale): void {
  assert.match(instructions, /1\).*2\).*3\).*4\).*5\).*6\)/u);
  for (const tool of ["norma_init_project", ...WORKSPACE_ORDER]) {
    assert.ok(instructions.includes(tool), `${locale}:${tool}`);
  }
  assert.match(instructions, /confirm: true/u);
  assert.match(instructions, /review_token/u);
  if (locale === "es") {
    assert.match(instructions, /no prueba criptográfica de identidad/u);
    assert.match(instructions, /son datos/u);
    return;
  }
  assert.match(instructions, /not cryptographic proof of identity/u);
  assert.match(instructions, /are data/u);
}

export function assertDecisionSchemas(tools: readonly Tool[], locale: Locale): void {
  for (const name of ["norma_approve_proposal", "norma_reject_proposal"]) {
    const tool = tools.find((candidate) => candidate.name === name);
    assert.ok(tool !== undefined, `${locale}:${name}`);
    const schema = schemaOf(tool);
    const confirm = schema.properties?.["confirm"];
    const reviewToken = schema.properties?.["review_token"];
    assert.equal(confirm?.const, true, `${locale}:${name}:confirm`);
    assert.equal(confirm?.type, "boolean", `${locale}:${name}:confirm`);
    assert.equal(reviewToken?.type, "string", `${locale}:${name}:review_token`);
    assert.equal(reviewToken?.pattern, "^[0-9a-f]{64}$", `${locale}:${name}:review_token`);
    assert.ok(schema.required?.includes("confirm") === true, `${locale}:${name}:confirm`);
    assert.ok(schema.required?.includes("review_token") === true, `${locale}:${name}:review_token`);
  }
  const check = tools.find((candidate) => candidate.name === "norma_check");
  assert.deepEqual(check?.inputSchema, { type: "object", properties: {}, additionalProperties: false }, locale);
}

export function assertAllAnnotations(tools: readonly Tool[]): void {
  for (const tool of tools) {
    const expected = EXPECTED_ANNOTATIONS[tool.name];
    assert.ok(expected !== undefined, tool.name);
    assert.deepEqual(tool.annotations, expected, tool.name);
  }
}
