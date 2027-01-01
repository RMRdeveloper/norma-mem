import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

import { APP_NAME, APP_VERSION } from "#core/types.ts";

test("package.json matches the package identity", () => {
  const manifest: unknown = JSON.parse(readFileSync(new URL("../package.json", import.meta.url), "utf8"));
  if (typeof manifest !== "object" || manifest === null) {
    throw new Error("package.json is not an object");
  }
  assert.equal("name" in manifest ? manifest.name : undefined, "norma-mem");
  assert.equal("version" in manifest ? manifest.version : undefined, APP_VERSION);
  assert.equal(APP_NAME, "norma");
});
