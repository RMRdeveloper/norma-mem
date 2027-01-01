import assert from "node:assert/strict";
import test from "node:test";

import { ERROR_CODES, ISSUE_CODES, SUPPORTED_LOCALES } from "#core/types.ts";
import { getMessages } from "#i18n/index.ts";
import { ERROR_MESSAGE_KEY_BY_CODE, ISSUE_MESSAGE_KEY_BY_CODE } from "#i18n/types.ts";

import { jsonShape } from "./cli-helpers.ts";
import { assertLocaleInvariantHashes, assertStableKeysAndCodes } from "./i18n-f7-flow-steps.ts";
import {
  assertInvalidConfigLocale,
  assertInvalidEnvLocale,
  assertInvalidLangUsage,
  assertLocalePrecedence,
  assertTemplatesMatchAcrossAdapters,
} from "./i18n-f7-steps.ts";

test("catalogs keep structural parity and map every error and issue code in both locales", () => {
  assert.deepEqual(jsonShape(getMessages("en-US")), jsonShape(getMessages("es")));
  assert.deepEqual(Object.keys(ERROR_MESSAGE_KEY_BY_CODE).toSorted(), Object.values(ERROR_CODES).toSorted());
  assert.deepEqual(Object.keys(ISSUE_MESSAGE_KEY_BY_CODE).toSorted(), Object.values(ISSUE_CODES).toSorted());
  for (const locale of SUPPORTED_LOCALES) {
    const messages = getMessages(locale);
    for (const code of Object.values(ERROR_CODES)) {
      const text = messages.errors[ERROR_MESSAGE_KEY_BY_CODE[code]]({});
      assert.ok(text.trim().length > 0, `${locale}:${code}`);
    }
    for (const code of Object.values(ISSUE_CODES)) {
      const text = messages.issues[ISSUE_MESSAGE_KEY_BY_CODE[code]]({});
      assert.ok(text.trim().length > 0, `${locale}:${code}`);
    }
  }
});

test("CLI and MCP initialization generate identical localized templates on disk", async () => {
  await assertTemplatesMatchAcrossAdapters("es");
  await assertTemplatesMatchAcrossAdapters("en-US");
});

test("invalid --lang is a localized usage error for CLI commands and norma mcp", () => {
  assertInvalidLangUsage();
});

test("invalid config.locale yields config_invalida in CLI and MCP with identical keys", async () => {
  await assertInvalidConfigLocale();
});

test("invalid NORMA_LANG warns once in CLI and MCP without contaminating output", async () => {
  await assertInvalidEnvLocale();
});

test("locale precedence flag over NORMA_LANG over config.locale holds in CLI and MCP", async () => {
  await assertLocalePrecedence();
});

test("CLI and MCP keep identical JSON keys and codes across locales for drift reports", async () => {
  await assertStableKeysAndCodes();
});

test("reading in either locale and switching locale leave rule, proposal and ledger hashes unchanged", async () => {
  await assertLocaleInvariantHashes();
});
