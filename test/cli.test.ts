import assert from "node:assert/strict";
import test from "node:test";

import { APP_VERSION } from "#core/types.ts";

import { cleanEnv, runBundle } from "./helpers.ts";

const VERSION_LINE = `norma ${APP_VERSION}`;

test("the bundle answers --version in es and en-US", () => {
  const inSpanish = runBundle(["--version", "--lang", "es"]);
  assert.equal(inSpanish.status, 0);
  assert.equal(inSpanish.stdout, `${VERSION_LINE}\n`);
  assert.equal(inSpanish.stderr, "");

  const inEnglish = runBundle(["--lang=en-US", "--version"]);
  assert.equal(inEnglish.status, 0);
  assert.equal(inEnglish.stdout, `${VERSION_LINE}\n`);
  assert.equal(inEnglish.stderr, "");
});

test("the bundle answers --version in es by default", () => {
  const result = runBundle(["--version"]);
  assert.equal(result.status, 0);
  assert.equal(result.stdout, `${VERSION_LINE}\n`);
  assert.equal(result.stderr, "");
});

test("the bundle shows localized help according to --lang and NORMA_LANG", () => {
  const inSpanish = runBundle(["--help"], cleanEnv());
  assert.equal(inSpanish.status, 0);
  assert.match(inSpanish.stdout, /Opciones globales/u);

  const inEnglish = runBundle(["--help"], cleanEnv({ NORMA_LANG: "en-US" }));
  assert.equal(inEnglish.status, 0);
  assert.match(inEnglish.stdout, /Global options/u);

  const flagWins = runBundle(["--help", "--lang", "es"], cleanEnv({ NORMA_LANG: "en-US" }));
  assert.equal(flagWins.status, 0);
  assert.match(flagWins.stdout, /Opciones globales/u);
});

test("invalid NORMA_LANG warns on stderr and continues in es", () => {
  const result = runBundle(["--version"], cleanEnv({ NORMA_LANG: "fr" }));
  assert.equal(result.status, 0);
  assert.equal(result.stdout, `${VERSION_LINE}\n`);
  assert.match(result.stderr, /^Aviso: NORMA_LANG="fr" no está soportado; se usa el locale "es"\./u);
});

test("invalid --lang exits with code 2 and a localized usage error", () => {
  const result = runBundle(["--lang", "fr", "--version"], cleanEnv());
  assert.equal(result.status, 2);
  assert.equal(result.stdout, "");
  assert.match(result.stderr, /^Error \[uso\]: Valor no soportado para --lang: "fr"\. Usa uno de: es, en-US\./u);
});

test("unknown option exits with code 2", () => {
  const result = runBundle(["--inexistente"], cleanEnv({ NORMA_LANG: "en-US" }));
  assert.equal(result.status, 2);
  assert.equal(result.stdout, "");
  assert.match(result.stderr, /^Error \[uso\]: Unknown option: --inexistente\./u);
});

test("unknown command exits with code 2", () => {
  const result = runBundle(["unknown-command"], cleanEnv());
  assert.equal(result.status, 2);
  assert.match(result.stderr, /^Error \[uso\]: Comando desconocido: unknown-command\./u);
});

test("--lang without a value exits with code 2", () => {
  const result = runBundle(["--version", "--lang"], cleanEnv());
  assert.equal(result.status, 2);
  assert.equal(result.stdout, "");
  assert.match(result.stderr, /La opción --lang requiere un valor\./u);
});

test("no arguments exits with code 2 and a localized message", () => {
  const result = runBundle([], cleanEnv({ NORMA_LANG: "en-US" }));
  assert.equal(result.status, 2);
  assert.equal(result.stdout, "");
  assert.match(result.stderr, /^Error \[uso\]: Missing command\./u);
});
