import assert from "node:assert/strict";
import test from "node:test";

import {
  DEFAULT_CONTEXT_LIMIT,
  buildContext,
  buildContextFromRules,
  renderContextMarkdown,
  selectContextRules,
} from "#core/context.ts";
import { ruleToMarkdown } from "#core/rules.ts";
import { searchRules } from "#core/search.ts";
import { getMessages } from "#i18n/index.ts";

import { makeRule, makeWorkspace, requireOk, seedRule } from "./helpers.ts";

const SPANISH_RULE = makeRule({
  id: "REG-DESC-001",
  title: "Descuento máximo por pedido",
  version: 1,
  owner: "Ventas",
  tags: ["descuentos"],
  scope: ["ventas"],
  body: "El descuento manual máximo por pedido es del 15 % sobre el subtotal.\n\nRequiere aprobación de dirección.",
});

const ENGLISH_RULE = makeRule({
  id: "REG-DISC-001",
  title: "Maximum manual discount",
  version: 2,
  owner: "Sales",
  tags: ["discounts"],
  scope: ["sales"],
  body: "The maximum manual discount per order is 15% of the subtotal.\n\nIt requires management approval.",
});

test("context renders the documented Spanish markdown with localized headers", () => {
  const result = buildContextFromRules({
    rules: [SPANISH_RULE],
    task: "descuento maximo",
    messages: getMessages("es").context,
  });
  assert.equal(result.task, "descuento maximo");
  assert.equal(result.notFound, false);
  assert.equal(result.results.length, 1);
  assert.equal(result.results[0]?.rule, SPANISH_RULE);
  assert.equal(result.results[0]?.path, "norma/rules/REG-DESC-001.md");
  assert.equal(typeof result.results[0]?.score, "number");
  const expected = [
    "# Contexto de negocio (Norma)",
    "",
    "Tarea: descuento maximo",
    "Fuente: norma/rules/ · Reglas activas relevantes: 1",
    "",
    "> Si falta una regla aplicable, no la inventes: búscala con `norma search` o pregunta al usuario.",
    "",
    "## [REG-DESC-001] Descuento máximo por pedido",
    "- Versión: 1 · Estado: activa · Responsable: Ventas",
    "- Etiquetas: descuentos · Ámbito: ventas",
    "",
    SPANISH_RULE.body,
  ].join("\n");
  assert.equal(result.markdown, expected);
});

test("context localizes headers in en-US without translating rule bodies", () => {
  const result = buildContextFromRules({
    rules: [SPANISH_RULE],
    task: "descuento maximo",
    messages: getMessages("en-US").context,
  });
  assert.equal(result.results.length, 1);
  assert.equal(result.results[0]?.rule, SPANISH_RULE);
  const expected = [
    "# Business context (Norma)",
    "",
    "Task: descuento maximo",
    "Source: norma/rules/ · Relevant active rules: 1",
    "",
    "> If an applicable rule is missing, do not invent it: search with `norma search` or ask the user.",
    "",
    "## [REG-DESC-001] Descuento máximo por pedido",
    "- Version: 1 · Status: active · Owner: Ventas",
    "- Tags: descuentos · Scope: ventas",
    "",
    SPANISH_RULE.body,
  ].join("\n");
  assert.equal(result.markdown, expected);
  assert.equal(result.markdown.includes("Contexto de negocio"), false);
  assert.equal(result.markdown.includes("Versión:"), false);
});

test("context keeps English rule bodies unchanged under the Spanish interface", () => {
  const result = buildContextFromRules({
    rules: [ENGLISH_RULE],
    task: "discount",
    messages: getMessages("es").context,
  });
  assert.equal(result.results.length, 1);
  assert.equal(result.results[0]?.rule, ENGLISH_RULE);
  assert.equal(result.markdown.includes(ENGLISH_RULE.body), true);
  assert.equal(result.markdown.includes("## [REG-DISC-001] Maximum manual discount"), true);
  assert.equal(result.markdown.includes("- Versión: 2 · Estado: activa · Responsable: Sales"), true);
  assert.equal(result.markdown.includes("- Etiquetas: discounts · Ámbito: sales"), true);
  assert.equal(result.markdown.includes("Business context"), false);
});

test("context renders a placeholder for rules without tags or scope", () => {
  const bare = makeRule({ id: "REG-BARE-001", title: "Regla sin etiquetas", body: "Cuerpo mínimo sobre facturación." });
  const spanish = buildContextFromRules({
    rules: [bare],
    task: "facturacion",
    messages: getMessages("es").context,
  });
  assert.equal(spanish.markdown.includes("- Etiquetas: — · Ámbito: —"), true);
  const english = buildContextFromRules({
    rules: [bare],
    task: "facturacion",
    messages: getMessages("en-US").context,
  });
  assert.equal(english.markdown.includes("- Tags: — · Scope: —"), true);
  assert.equal(english.markdown.includes(bare.body), true);
});

test("context reports not_found with an actionable localized message in both languages", () => {
  const spanish = buildContextFromRules({
    rules: [SPANISH_RULE, ENGLISH_RULE],
    task: "vacaciones en Argentina",
    messages: getMessages("es").context,
  });
  assert.equal(spanish.results.length, 0);
  assert.equal(spanish.notFound, true);
  assert.equal(
    spanish.markdown,
    [
      "# Contexto de negocio (Norma)",
      "",
      "Tarea: vacaciones en Argentina",
      "",
      "No hay reglas en la memoria para esta tarea. No inventes reglas de negocio: pregunta al usuario o crea una propuesta.",
    ].join("\n"),
  );

  const english = buildContextFromRules({
    rules: [SPANISH_RULE, ENGLISH_RULE],
    task: "vacation in Argentina",
    messages: getMessages("en-US").context,
  });
  assert.equal(english.results.length, 0);
  assert.equal(english.notFound, true);
  assert.equal(
    english.markdown,
    [
      "# Business context (Norma)",
      "",
      "Task: vacation in Argentina",
      "",
      "There are no rules in memory for this task. Do not invent business rules: ask the user or create a proposal.",
    ].join("\n"),
  );

  const empty = buildContextFromRules({
    rules: [],
    task: "facturacion",
    messages: getMessages("es").context,
  });
  assert.equal(empty.notFound, true);
  assert.equal(empty.markdown.includes("No hay reglas en la memoria para esta tarea."), true);
});

test("context selection uses the search engine, excludes deprecated rules and respects the limit", () => {
  const strong = makeRule({ id: "REG-STRONG-001", title: "Descuento general", body: "Cuerpo general." });
  const medium = makeRule({
    id: "REG-MEDIUM-001",
    title: "Norma general",
    tags: ["descuento"],
    body: "Cuerpo general.",
  });
  const weak = makeRule({ id: "REG-WEAK-001", title: "Norma general", body: "Habla de descuento." });
  const deprecated = makeRule({
    id: "REG-OLD-001",
    title: "Descuento antiguo",
    body: "Cuerpo antiguo.",
    status: "deprecated",
  });
  const rules = [weak, deprecated, medium, strong];
  assert.equal(DEFAULT_CONTEXT_LIMIT, 5);

  const selected = selectContextRules({ rules, task: "descuento" });
  assert.deepEqual(
    selected.map((hit) => hit.rule.id),
    ["REG-STRONG-001", "REG-MEDIUM-001", "REG-WEAK-001"],
  );
  const searchIds = searchRules(rules, "descuento", { limit: 5, includeDeprecated: false }).map((hit) => hit.rule.id);
  assert.deepEqual(
    selected.map((hit) => hit.rule.id),
    searchIds,
  );
  assert.deepEqual(
    selected.map((hit) => hit.path),
    ["norma/rules/REG-STRONG-001.md", "norma/rules/REG-MEDIUM-001.md", "norma/rules/REG-WEAK-001.md"],
  );

  const limited = selectContextRules({ rules, task: "descuento", limit: 1 });
  assert.deepEqual(
    limited.map((hit) => hit.rule.id),
    ["REG-STRONG-001"],
  );
  const limitedResult = buildContextFromRules({
    rules,
    task: "descuento",
    limit: 1,
    messages: getMessages("es").context,
  });
  assert.equal(limitedResult.results.length, 1);
  assert.equal(limitedResult.markdown.includes("## [REG-STRONG-001]"), true);
  assert.equal(limitedResult.markdown.includes("## [REG-MEDIUM-001]"), false);
});

test("context renders multiple selected rules in ranked order", () => {
  const strong = makeRule({ id: "REG-STRONG-001", title: "Descuento general", body: "Cuerpo general." });
  const weak = makeRule({ id: "REG-WEAK-001", title: "Norma general", body: "Habla de descuento." });
  const result = buildContextFromRules({
    rules: [weak, strong],
    task: "descuento",
    messages: getMessages("es").context,
  });
  assert.deepEqual(
    result.results.map((hit) => hit.rule.id),
    ["REG-STRONG-001", "REG-WEAK-001"],
  );
  assert.equal(result.markdown.includes("Reglas activas relevantes: 2"), true);
  const strongIndex = result.markdown.indexOf("## [REG-STRONG-001] Descuento general");
  const weakIndex = result.markdown.indexOf("## [REG-WEAK-001] Norma general");
  assert.ok(strongIndex >= 0);
  assert.ok(weakIndex > strongIndex);
  assert.equal(result.markdown.includes("Cuerpo general.\n\n## [REG-WEAK-001]"), true);
});

test("renderContextMarkdown renders the not_found message for empty results", () => {
  const markdown = renderContextMarkdown({
    task: "sin coincidencias",
    results: [],
    messages: getMessages("en-US").context,
  });
  assert.equal(markdown.includes("There are no rules in memory for this task."), true);
  assert.equal(markdown.includes("Task: sin coincidencias"), true);
});

test("buildContext loads rules from a workspace and does not alter their content", (t) => {
  const fixture = makeWorkspace({ locale: "es" });
  t.after(fixture.cleanup);
  seedRule(fixture.paths, ruleToMarkdown(SPANISH_RULE));
  seedRule(fixture.paths, ruleToMarkdown(ENGLISH_RULE));

  const spanish = requireOk(buildContext(fixture.paths, { task: "descuento", messages: getMessages("es").context }));
  assert.equal(spanish.notFound, false);
  assert.deepEqual(
    spanish.results.map((hit) => hit.rule.id),
    ["REG-DESC-001"],
  );
  assert.equal(spanish.markdown.includes(SPANISH_RULE.body), true);
  assert.equal(spanish.markdown.includes("# Contexto de negocio (Norma)"), true);

  const english = requireOk(buildContext(fixture.paths, { task: "descuento", messages: getMessages("en-US").context }));
  assert.deepEqual(
    english.results.map((hit) => hit.rule.id),
    ["REG-DESC-001"],
  );
  assert.equal(english.markdown.includes(SPANISH_RULE.body), true);
  assert.equal(english.markdown.includes("# Business context (Norma)"), true);
  assert.equal(english.markdown.includes("Contexto de negocio"), false);

  const englishCorpus = requireOk(
    buildContext(fixture.paths, { task: "discount", messages: getMessages("en-US").context }),
  );
  assert.deepEqual(
    englishCorpus.results.map((hit) => hit.rule.id),
    ["REG-DISC-001"],
  );
  assert.equal(englishCorpus.markdown.includes(ENGLISH_RULE.body), true);
});
