import assert from "node:assert/strict";
import test from "node:test";

import { NormaError, err, ok } from "#core/result.ts";
import { APP_NAME, APP_VERSION, ERROR_CODES } from "#core/types.ts";

import { requireErr, requireOk } from "./helpers.ts";

test("ok and err build discriminated results", () => {
  const success = ok(42);
  assert.equal(success.ok, true);
  assert.equal(requireOk(success), 42);

  const failure = err(new NormaError(ERROR_CODES.validation, { detail: "invalid value" }));
  assert.equal(failure.ok, false);
  const error = requireErr(failure);
  assert.equal(error.code, ERROR_CODES.validation);
  assert.deepEqual(error.params, { detail: "invalid value" });
});

test("NormaError keeps code, params, name and cause", () => {
  const cause = new Error("base failure");
  const error = new NormaError(ERROR_CODES.internal, { detail: "boom" }, { cause });
  assert.ok(error instanceof Error);
  assert.equal(error.name, "NormaError");
  assert.equal(error.message, "interno");
  assert.equal(error.code, ERROR_CODES.internal);
  assert.deepEqual(error.params, { detail: "boom" });
  assert.equal(error.cause, cause);
});

test("base constants and error codes are stable", () => {
  assert.equal(APP_NAME, "norma");
  assert.equal(APP_VERSION, "0.1.1");
  assert.equal(Object.keys(ERROR_CODES).length, 20);
  assert.equal(ERROR_CODES.usage, "uso");
  assert.equal(ERROR_CODES.confirmationRequired, "confirmacion_requerida");
  assert.equal(ERROR_CODES.revisionRequired, "revision_requerida");
});
