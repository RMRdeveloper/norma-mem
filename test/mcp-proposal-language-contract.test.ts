import assert from "node:assert/strict";
import test from "node:test";

import type { Locale } from "#i18n/types.ts";

import { makeWorkspace } from "./helpers.ts";
import { connectMcp, listToolDefinitions } from "./mcp-helpers.ts";
import {
  EXPECTED_PARAMETER_DESCRIPTIONS,
  EXPECTED_PROPOSE_DESCRIPTION_PHRASES,
  PROPOSE_CHANGE_PROPERTIES,
  schemaOf,
  withoutDescriptions,
  type ListedTool,
} from "./proposal-language-expectations.ts";

function findProposeTool(tools: readonly ListedTool[]): ListedTool {
  const propose = tools.find((tool) => tool.name === "norma_propose_change");
  assert.ok(propose !== undefined);
  return propose;
}

function assertProposeDescription(locale: Locale, propose: ListedTool): void {
  const description = propose.description ?? "";
  for (const phrase of EXPECTED_PROPOSE_DESCRIPTION_PHRASES[locale]) {
    assert.equal(description.includes(phrase), true, `${locale}: ${phrase}`);
  }
  assert.equal(description.includes("norma_review_proposal"), true);
}

function assertParameterDescriptions(locale: Locale, propose: ListedTool): void {
  const schema = schemaOf(propose);
  assert.equal(schema.type, "object");
  assert.deepEqual(schema.required, ["kind", "rule_id"]);
  assert.deepEqual(Object.keys(schema.properties ?? {}).toSorted(), [...PROPOSE_CHANGE_PROPERTIES]);
  const properties = schema.properties ?? {};
  for (const name of PROPOSE_CHANGE_PROPERTIES) {
    const property = properties[name];
    assert.ok(property !== undefined, `${locale}:${name}`);
    assert.equal(typeof property.description, "string", `${locale}:${name}`);
    assert.ok((property.description ?? "").trim().length > 0, `${locale}:${name}`);
  }
  for (const [name, expected] of Object.entries(EXPECTED_PARAMETER_DESCRIPTIONS[locale])) {
    assert.equal(properties[name]?.description, expected, `${locale}:${name}`);
  }
  const relationProperties = properties["relations"]?.items?.properties;
  assert.ok(relationProperties !== undefined);
  for (const name of ["type", "target"] as const) {
    const description = relationProperties[name]?.description ?? "";
    assert.ok(description.trim().length > 0, `${locale}:relations.${name}`);
  }
  if (locale === "en-US") {
    for (const property of Object.values(properties)) {
      assert.equal(/[áéíóúüñ¿¡]/u.test(property.description ?? ""), false, property.description);
    }
    for (const property of Object.values(relationProperties)) {
      assert.equal(/[áéíóúüñ¿¡]/u.test(property.description ?? ""), false, property.description);
    }
  }
}

function assertLocalizedSchemaParity(esPropose: ListedTool, enPropose: ListedTool): void {
  const esSchema = schemaOf(esPropose);
  const enSchema = schemaOf(enPropose);
  assert.deepEqual(withoutDescriptions(esSchema), withoutDescriptions(enSchema));
  assert.deepEqual(esSchema.properties?.["kind"]?.enum, ["create", "update", "deprecate"]);
  const esProperties = esSchema.properties ?? {};
  const enProperties = enSchema.properties ?? {};
  for (const name of PROPOSE_CHANGE_PROPERTIES) {
    assert.notEqual(esProperties[name]?.description, enProperties[name]?.description, name);
  }
  const esRelationProperties = esProperties["relations"]?.items?.properties ?? {};
  const enRelationProperties = enProperties["relations"]?.items?.properties ?? {};
  assert.notEqual(esRelationProperties["type"]?.description, enRelationProperties["type"]?.description);
  assert.notEqual(esRelationProperties["target"]?.description, enRelationProperties["target"]?.description);
}

test("tools/list publishes localized norma_propose_change descriptions and parameter descriptions", async (t) => {
  const spanish = makeWorkspace({ locale: "es" });
  const english = makeWorkspace({ locale: "en-US" });
  const esSession = await connectMcp({ cwd: spanish.root });
  const enSession = await connectMcp({ cwd: english.root });
  t.after(async () => {
    await esSession.close();
    await enSession.close();
    spanish.cleanup();
    english.cleanup();
  });

  const esPropose = findProposeTool(await listToolDefinitions(esSession));
  const enPropose = findProposeTool(await listToolDefinitions(enSession));
  assertProposeDescription("es", esPropose);
  assertProposeDescription("en-US", enPropose);
  assertParameterDescriptions("es", esPropose);
  assertParameterDescriptions("en-US", enPropose);
  assertLocalizedSchemaParity(esPropose, enPropose);
});
