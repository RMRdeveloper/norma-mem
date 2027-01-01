import assert from "node:assert/strict";
import test from "node:test";

import { NormaError } from "#core/result.ts";
import {
  AGENTS_MARKERS,
  APP_VERSION,
  ERROR_CODES,
  ERROR_PARAM_KEYS,
  ERROR_REASONS,
  USAGE_REASONS,
  VALIDATION_REASONS,
} from "#core/types.ts";
import { DEFAULT_LOCALE, SUPPORTED_LOCALES, formatError, getMessages, isLocale, resolveLocale } from "#i18n/index.ts";
import { ERROR_MESSAGE_KEY_BY_CODE, type Locale } from "#i18n/types.ts";

import { requireErr, requireOk } from "./helpers.ts";

function collectShape(value: unknown, prefix = ""): Record<string, string> {
  if (typeof value === "function") {
    return { [prefix]: "function" };
  }
  if (typeof value === "string") {
    return { [prefix]: "string" };
  }
  if (typeof value === "object" && value !== null) {
    const shape: Record<string, string> = {};
    for (const [key, nested] of Object.entries(value)) {
      const path = prefix === "" ? key : `${prefix}.${key}`;
      Object.assign(shape, collectShape(nested, path));
    }
    return shape;
  }
  return { [prefix]: typeof value };
}

test("SUPPORTED_LOCALES contains es and en-US, with es as the default", () => {
  assert.deepEqual([...SUPPORTED_LOCALES], ["es", "en-US"]);
  assert.equal(DEFAULT_LOCALE, "es");
  assert.equal(isLocale("es"), true);
  assert.equal(isLocale("en-US"), true);
  assert.equal(isLocale("fr"), false);
  const missingValue: unknown = undefined;
  assert.equal(isLocale(missingValue), false);
  assert.equal(isLocale(42), false);
});

test("getMessages returns the catalog for the requested locale", () => {
  assert.equal(getMessages("es").locale, "es");
  assert.equal(getMessages("en-US").locale, "en-US");
});

test("es and en-US catalogs have structural parity", () => {
  const esShape = collectShape(getMessages("es"));
  const enShape = collectShape(getMessages("en-US"));
  assert.deepEqual(enShape, esShape);
  for (const code of Object.values(ERROR_CODES)) {
    const messageKey = ERROR_MESSAGE_KEY_BY_CODE[code];
    assert.equal(typeof getMessages("es").errors[messageKey], "function");
    assert.equal(typeof getMessages("en-US").errors[messageKey], "function");
  }
});

test("all error messages render non-empty text in both languages", () => {
  for (const locale of SUPPORTED_LOCALES) {
    const messages = getMessages(locale);
    for (const code of Object.values(ERROR_CODES)) {
      const messageKey = ERROR_MESSAGE_KEY_BY_CODE[code];
      const rendered = messages.errors[messageKey]({});
      assert.equal(typeof rendered, "string");
      assert.ok(rendered.trim().length > 0, `${locale}:${messageKey} renders no text`);
    }
  }
});

test("visible texts are localized in es and en-US", () => {
  const es = getMessages("es");
  const en = getMessages("en-US");
  assert.notEqual(es.cli.help(APP_VERSION), en.cli.help(APP_VERSION));
  assert.match(es.cli.help(APP_VERSION), /Opciones globales/u);
  assert.match(en.cli.help(APP_VERSION), /Global options/u);
  assert.notEqual(es.errors.ruleNotFound({ id: "REG-X" }), en.errors.ruleNotFound({ id: "REG-X" }));
  assert.equal(es.cli.versionLine(APP_VERSION), `norma ${APP_VERSION}`);
  assert.equal(en.cli.versionLine(APP_VERSION), `norma ${APP_VERSION}`);
});

test("formatError produces Error [code]: localized message", () => {
  const error = new NormaError(ERROR_CODES.ruleNotFound, { id: "REG-FAC-001" });
  assert.match(formatError("es", error), /^Error \[regla_no_encontrada\]: Regla no encontrada: REG-FAC-001\./u);
  assert.match(formatError("en-US", error), /^Error \[regla_no_encontrada\]: Rule not found: REG-FAC-001\./u);
});

test("templates exist in both locales with shared AGENTS markers and localized content", () => {
  const es = getMessages("es");
  const en = getMessages("en-US");
  for (const messages of [es, en]) {
    const block = messages.templates.agentsBlock();
    const readme = messages.templates.normaReadme();
    assert.equal(block.startsWith(AGENTS_MARKERS.start), true);
    assert.equal(block.endsWith(AGENTS_MARKERS.end), true);
    assert.equal(block.split(AGENTS_MARKERS.start).length, 2);
    assert.equal(block.split(AGENTS_MARKERS.end).length, 2);
    assert.ok(readme.trim().length > 0);
    assert.equal(readme.includes(AGENTS_MARKERS.start), false);
  }
  assert.notEqual(es.templates.agentsBlock(), en.templates.agentsBlock());
  assert.notEqual(es.templates.normaReadme(), en.templates.normaReadme());
  assert.match(es.templates.agentsBlock(), /Antes de definir cualquier desarrollo/u);
  assert.match(en.templates.agentsBlock(), /Before defining any development/u);
  assert.match(es.templates.normaReadme(), /Flujo de trabajo/u);
  assert.match(en.templates.normaReadme(), /Workflow/u);
});

test("templates include the business-language rule in both locales", () => {
  const es = getMessages("es");
  const en = getMessages("en-US");
  const esRule =
    "Redacta reglas y propuestas en lenguaje de negocio; usa términos técnicos solo si son imprescindibles para entender o aplicar la regla.";
  const enRule =
    "Write rules and proposals in business language; use technical terms only when essential to understand or apply the rule.";
  assert.equal(es.templates.agentsBlock().includes(esRule), true);
  assert.equal(es.templates.normaReadme().includes(esRule), true);
  assert.equal(en.templates.agentsBlock().includes(enRule), true);
  assert.equal(en.templates.normaReadme().includes(enRule), true);
  assert.equal(es.templates.agentsBlock().includes(enRule), false);
  assert.equal(es.templates.normaReadme().includes(enRule), false);
  assert.equal(en.templates.agentsBlock().includes(esRule), false);
  assert.equal(en.templates.normaReadme().includes(esRule), false);
});

test("norma_propose_change parameter descriptions have parity and are localized", () => {
  const esParameters = getMessages("es").mcp.parameters.proposeChange;
  const enParameters = getMessages("en-US").mcp.parameters.proposeChange;
  assert.deepEqual(Object.keys(enParameters), Object.keys(esParameters));
  for (const [key, esText] of Object.entries(esParameters)) {
    const enText = enParameters[key as keyof typeof enParameters];
    assert.ok(esText.trim().length > 0, `es:${key}`);
    assert.ok(enText.trim().length > 0, `en-US:${key}`);
    assert.notEqual(esText, enText, key);
    assert.equal(/[áéíóúüñ¿¡]/u.test(enText), false, `en-US:${key}`);
  }
  assert.notEqual(getMessages("es").mcp.review.languageNextStep, getMessages("en-US").mcp.review.languageNextStep);
});

test("context and search messages are localized in both languages", () => {
  const es = getMessages("es");
  const en = getMessages("en-US");
  assert.notEqual(es.context.title, en.context.title);
  assert.match(es.context.title, /Contexto de negocio/u);
  assert.match(en.context.title, /Business context/u);
  assert.notEqual(es.context.taskLine("tarea"), en.context.taskLine("tarea"));
  assert.notEqual(es.context.sourceLine(1), en.context.sourceLine(1));
  assert.notEqual(es.context.missingRuleHint, en.context.missingRuleHint);
  assert.match(es.context.missingRuleHint, /no la inventes/u);
  assert.match(en.context.missingRuleHint, /do not invent it/u);
  assert.notEqual(es.context.versionLine(1, "activa", "Ventas"), en.context.versionLine(1, "active", "Ventas"));
  assert.notEqual(es.context.labelsLine("a", "b"), en.context.labelsLine("a", "b"));
  assert.equal(es.context.status.active, "activa");
  assert.equal(es.context.status.deprecated, "deprecada");
  assert.equal(en.context.status.active, "active");
  assert.equal(en.context.status.deprecated, "deprecated");
  assert.match(es.context.notFoundMessage, /No hay reglas en la memoria para esta tarea/u);
  assert.match(en.context.notFoundMessage, /There are no rules in memory for this task/u);
  assert.match(es.search.notFoundMessage, /No hay reglas en la memoria para esta consulta/u);
  assert.match(en.search.notFoundMessage, /There are no rules in memory for this query/u);
  assert.notEqual(es.context.notFoundMessage, en.context.notFoundMessage);
  assert.notEqual(es.search.notFoundMessage, en.search.notFoundMessage);
});

test("validation, relation and config errors translate structured reasons", () => {
  const invalidRuleId = new NormaError(ERROR_CODES.validation, {
    [ERROR_PARAM_KEYS.reason]: VALIDATION_REASONS.invalidRuleId,
  });
  assert.match(formatError("es", invalidRuleId), /^Error \[validacion\]: El ID de regla no es válido\./u);
  assert.match(formatError("en-US", invalidRuleId), /^Error \[validacion\]: The rule ID is not valid\./u);

  const unsupportedRelation = new NormaError(ERROR_CODES.invalidRelation, {
    [ERROR_PARAM_KEYS.reason]: VALIDATION_REASONS.unsupportedRelationType,
    [ERROR_PARAM_KEYS.value]: "blocks",
  });
  assert.match(formatError("es", unsupportedRelation), /Tipo de relación no soportado: "blocks"\./u);
  assert.match(formatError("en-US", unsupportedRelation), /Unsupported relation type: "blocks"\./u);

  const unsupportedVersion = new NormaError(ERROR_CODES.invalidConfig, {
    [ERROR_PARAM_KEYS.reason]: ERROR_REASONS.unsupportedSchemaVersion,
    [ERROR_PARAM_KEYS.value]: "2",
  });
  assert.match(formatError("es", unsupportedVersion), /versión de esquema.*"2".*Se espera 1/u);
  assert.match(formatError("en-US", unsupportedVersion), /schema version.*"2".*Expected 1/u);
});

interface PrecedenceCase {
  readonly name: string;
  readonly input: Parameters<typeof resolveLocale>[0];
  readonly locale: Locale;
  readonly source: "flag" | "env" | "config" | "default";
}

const precedenceCases: readonly PrecedenceCase[] = [
  { name: "no sources falls back to es", input: {}, locale: "es", source: "default" },
  {
    name: "config.locale is used when no flag or env is present",
    input: { config: "en-US" },
    locale: "en-US",
    source: "config",
  },
  {
    name: "NORMA_LANG overrides config.locale",
    input: { env: "en-US", config: "es" },
    locale: "en-US",
    source: "env",
  },
  {
    name: "--lang overrides NORMA_LANG and config.locale",
    input: { flag: "en-US", env: "es", config: "es" },
    locale: "en-US",
    source: "flag",
  },
  {
    name: "a valid higher-precedence source ignores invalid lower ones",
    input: { flag: "es", env: "fr", config: 42 },
    locale: "es",
    source: "flag",
  },
  {
    name: "valid NORMA_LANG ignores invalid config.locale",
    input: { env: "es", config: 42 },
    locale: "es",
    source: "env",
  },
];

for (const testCase of precedenceCases) {
  test(`resolveLocale: ${testCase.name}`, () => {
    const resolution = requireOk(resolveLocale(testCase.input));
    assert.equal(resolution.locale, testCase.locale);
    assert.equal(resolution.source, testCase.source);
    assert.equal(resolution.warning, undefined);
  });
}

test("resolveLocale: invalid NORMA_LANG warns and continues with the next source", () => {
  const withConfig = requireOk(resolveLocale({ env: "fr", config: "en-US" }));
  assert.equal(withConfig.locale, "en-US");
  assert.equal(withConfig.source, "config");
  assert.deepEqual(withConfig.warning, { code: "invalid_env_locale", value: "fr" });

  const withoutConfig = requireOk(resolveLocale({ env: "fr" }));
  assert.equal(withoutConfig.locale, "es");
  assert.equal(withoutConfig.source, "default");
  assert.deepEqual(withoutConfig.warning, { code: "invalid_env_locale", value: "fr" });
});

test("resolveLocale: invalid --lang is a usage error even when other sources exist", () => {
  const resolution = resolveLocale({ flag: "fr", env: "en-US", config: "en-US" });
  const error = requireErr(resolution);
  assert.equal(error.code, ERROR_CODES.usage);
  assert.equal(error.params["reason"], USAGE_REASONS.invalidLocale);
  assert.equal(error.params["option"], "--lang");
  assert.equal(error.params["value"], "fr");
  assert.equal(error.params["supported"], "es, en-US");
});

test("resolveLocale: invalid config.locale is config_invalida", () => {
  const invalidString = requireErr(resolveLocale({ config: "fr" }));
  assert.equal(invalidString.code, ERROR_CODES.invalidConfig);
  assert.equal(invalidString.params["value"], "fr");

  const invalidNumber = requireErr(resolveLocale({ config: 42 }));
  assert.equal(invalidNumber.code, ERROR_CODES.invalidConfig);
  assert.equal(invalidNumber.params["value"], "42");
});

test("resolveLocale: invalid env and invalid config return an error with a warning", () => {
  const resolution = resolveLocale({ env: "fr", config: "de" });
  if (resolution.ok) {
    assert.fail("Expected a configuration error");
  }
  assert.equal(resolution.error.code, ERROR_CODES.invalidConfig);
  assert.deepEqual(resolution.warning, { code: "invalid_env_locale", value: "fr" });
});

test("resolveLocale: empty values are not valid locales", () => {
  const flagError = requireErr(resolveLocale({ flag: "" }));
  assert.equal(flagError.code, ERROR_CODES.usage);

  const envResolution = requireOk(resolveLocale({ env: "" }));
  assert.equal(envResolution.locale, "es");
  assert.deepEqual(envResolution.warning, { code: "invalid_env_locale", value: "" });

  const configError = requireErr(resolveLocale({ config: "" }));
  assert.equal(configError.code, ERROR_CODES.invalidConfig);
});
