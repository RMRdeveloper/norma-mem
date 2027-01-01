import assert from "node:assert/strict";
import { mkdirSync } from "node:fs";
import { join } from "node:path";
import test from "node:test";

import {
  createCliWorkspace,
  jsonShape,
  makeCliWorkspace,
  parseJson,
  readText,
  runNorma,
  seedRuleWithCli,
  workspacePath,
  writeText,
} from "./cli-helpers.ts";
import { cleanEnv } from "./helpers.ts";

interface SearchResults {
  readonly results: readonly { readonly id: string }[];
}

function seedDiscountRule(root: string): void {
  seedRuleWithCli(root, {
    id: "REG-DESC-001",
    title: "Descuento máximo por pedido",
    owner: "Ventas",
    tags: "descuentos",
    body: "El descuento manual máximo es del 15 %.",
  });
}

test("workspace commands resolve from child directories, --root and NORMA_ROOT and fail outside", () => {
  const fixture = createCliWorkspace("es");
  const outside = makeCliWorkspace();
  try {
    seedDiscountRule(fixture.root);
    const child = workspacePath(fixture.root, "api", "src");
    mkdirSync(child, { recursive: true });
    const fromChild = runNorma(["search", "descuento", "--json"], { cwd: child });
    assert.equal(fromChild.status, 0, fromChild.stderr);
    assert.equal(parseJson<SearchResults>(fromChild.stdout).results[0]?.id, "REG-DESC-001");

    const fromOutside = runNorma(["search", "descuento", "--json", "--root", fixture.root], { cwd: outside.root });
    assert.equal(fromOutside.status, 0, fromOutside.stderr);
    assert.equal(parseJson<SearchResults>(fromOutside.stdout).results[0]?.id, "REG-DESC-001");

    const fromEnv = runNorma(["search", "descuento", "--json"], {
      cwd: outside.root,
      env: cleanEnv({ NORMA_ROOT: fixture.root }),
    });
    assert.equal(fromEnv.status, 0, fromEnv.stderr);
    assert.equal(parseJson<SearchResults>(fromEnv.stdout).results.length, 1);

    const flagWins = runNorma(["search", "descuento", "--json", "--root", fixture.root], {
      cwd: outside.root,
      env: cleanEnv({ NORMA_ROOT: join(outside.root, "missing") }),
    });
    assert.equal(flagWins.status, 0, flagWins.stderr);

    const missingHuman = runNorma(["check"], { cwd: outside.root });
    assert.equal(missingHuman.status, 1);
    assert.equal(missingHuman.stdout, "");
    assert.match(missingHuman.stderr, /^Error \[sin_proyecto\]: /u);
    const missingJson = runNorma(["check", "--json"], { cwd: outside.root });
    assert.equal(missingJson.status, 1);
    assert.equal(missingJson.stdout, "");
    assert.match(missingJson.stderr, /^Error \[sin_proyecto\]: /u);
  } finally {
    fixture.cleanup();
    outside.cleanup();
  }
});

test("locale precedence follows flag, NORMA_LANG, config.locale and default with warnings on stderr", () => {
  const fixture = createCliWorkspace("en-US");
  const spanish = createCliWorkspace("es");
  try {
    seedDiscountRule(fixture.root);
    seedDiscountRule(spanish.root);
    const defaultShow = runNorma(["show", "REG-DESC-001"], { cwd: fixture.root });
    assert.equal(defaultShow.status, 0, defaultShow.stderr);
    assert.equal(defaultShow.stdout.includes("Status: active"), true);
    assert.equal(defaultShow.stderr, "");

    const flagShow = runNorma(["show", "REG-DESC-001", "--lang", "es"], { cwd: fixture.root });
    assert.equal(flagShow.status, 0, flagShow.stderr);
    assert.equal(flagShow.stdout.includes("Estado: activa"), true);

    const envShow = runNorma(["show", "REG-DESC-001"], {
      cwd: fixture.root,
      env: cleanEnv({ NORMA_LANG: "es" }),
    });
    assert.equal(envShow.status, 0, envShow.stderr);
    assert.equal(envShow.stdout.includes("Estado: activa"), true);

    const flagOverridesEnv = runNorma(["show", "REG-DESC-001", "--lang", "es"], {
      cwd: fixture.root,
      env: cleanEnv({ NORMA_LANG: "fr" }),
    });
    assert.equal(flagOverridesEnv.status, 0, flagOverridesEnv.stderr);
    assert.equal(flagOverridesEnv.stderr, "");
    assert.equal(flagOverridesEnv.stdout.includes("Estado: activa"), true);

    const invalidEnv = runNorma(["show", "REG-DESC-001"], {
      cwd: fixture.root,
      env: cleanEnv({ NORMA_LANG: "fr" }),
    });
    assert.equal(invalidEnv.status, 0, invalidEnv.stderr);
    assert.equal(invalidEnv.stdout.includes("Status: active"), true);
    assert.match(invalidEnv.stderr, /^Warning: NORMA_LANG="fr" is not supported; using locale "en-US"\./u);

    const spanishDefault = runNorma(["show", "REG-DESC-001"], { cwd: spanish.root });
    assert.equal(spanishDefault.status, 0, spanishDefault.stderr);
    assert.equal(spanishDefault.stdout.includes("Estado: activa"), true);
  } finally {
    fixture.cleanup();
    spanish.cleanup();
  }
});

test("invalid config.locale reports config_invalida while check returns it as a report issue", () => {
  const spanish = createCliWorkspace("es");
  try {
    seedDiscountRule(spanish.root);
    const configPath = workspacePath(spanish.root, "norma", "config.json");
    writeText(configPath, `${JSON.stringify({ schema_version: 1, locale: "fr" })}\n`);
    const invalidConfig = runNorma(["show", "REG-DESC-001"], { cwd: spanish.root });
    assert.equal(invalidConfig.status, 1);
    assert.equal(invalidConfig.stdout, "");
    assert.match(invalidConfig.stderr, /^Error \[config_invalida\]: .*"fr"/u);
    const checkInvalidConfig = runNorma(["check", "--json"], { cwd: spanish.root });
    assert.equal(checkInvalidConfig.status, 1);
    const report = parseJson<{ readonly ok: boolean; readonly errors: readonly { readonly code: string }[] }>(
      checkInvalidConfig.stdout,
    );
    assert.equal(report.ok, false);
    assert.deepEqual(
      report.errors.map((issue) => issue.code),
      ["config_invalida"],
    );
    assert.equal(readText(configPath).includes('"fr"'), true);
  } finally {
    spanish.cleanup();
  }
});

function runJsonBoth(root: string, args: readonly string[]): { readonly es: unknown; readonly en: unknown } {
  const spanish = runNorma([...args, "--lang", "es"], { cwd: root });
  const english = runNorma([...args, "--lang", "en-US"], { cwd: root });
  assert.equal(spanish.status, 0, spanish.stderr);
  assert.equal(english.status, 0, english.stderr);
  assert.equal(spanish.stderr, "");
  assert.equal(english.stderr, "");
  const es = parseJson<unknown>(spanish.stdout);
  const en = parseJson<unknown>(english.stdout);
  assert.deepEqual(jsonShape(en), jsonShape(es), args.join(" "));
  return { es, en };
}

test("--json commands keep identical keys in es and en-US while localizing readable text", () => {
  const fixture = createCliWorkspace("es");
  const root = fixture.root;
  try {
    seedDiscountRule(root);
    seedRuleWithCli(root, {
      id: "REG-FAC-001",
      title: "Facturación mensual",
      owner: "Finanzas",
      body: "Las facturas se emiten el último día hábil.",
    });
    const proposed = runNorma(
      ["propose", "--kind", "update", "--id", "REG-DESC-001", "--body", "El descuento manual máximo es del 20 %."],
      { cwd: root },
    );
    assert.equal(proposed.status, 0, proposed.stderr);
    const readOnlyCommands: readonly (readonly string[])[] = [
      ["check", "--json"],
      ["search", "descuento", "--json"],
      ["show", "REG-DESC-001", "--json"],
      ["list", "--json"],
      ["context", "descuento", "--json"],
      ["review", "--json"],
    ];
    for (const command of readOnlyCommands) {
      runJsonBoth(root, command);
    }
    const review = runJsonBoth(root, ["review", "P-0003", "--json"]);
    const reviewEs = review.es as { readonly diff: string };
    const reviewEn = review.en as { readonly diff: string };
    assert.equal(reviewEs.diff.includes("--- actual"), true);
    assert.equal(reviewEn.diff.includes("--- current"), true);
    assert.notEqual(reviewEs.diff, reviewEn.diff);
    const context = runJsonBoth(root, ["context", "descuento", "--json"]);
    const contextEs = context.es as { readonly markdown: string; readonly not_found: boolean };
    const contextEn = context.en as { readonly markdown: string; readonly not_found: boolean };
    assert.equal(contextEs.not_found, false);
    assert.equal(contextEn.not_found, false);
    assert.notEqual(contextEs.markdown, contextEn.markdown);
    assert.equal(runNorma(["check"], { cwd: root }).stdout.includes("Sin errores ni avisos."), true);
    assert.equal(runNorma(["check", "--lang", "en-US"], { cwd: root }).stdout.includes("No errors or warnings."), true);
  } finally {
    fixture.cleanup();
  }
});
