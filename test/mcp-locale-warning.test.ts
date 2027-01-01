import assert from "node:assert/strict";
import test from "node:test";

import { makeWorkspace } from "./helpers.ts";
import { connectMcp, listToolDefinitions } from "./mcp-helpers.ts";

test("norma mcp warns about an invalid NORMA_LANG once in the active locale without touching stdout", async (t) => {
  const english = makeWorkspace({ locale: "en-US" });
  const spanish = makeWorkspace({ locale: "es" });
  const englishSession = await connectMcp({ cwd: english.root, env: { NORMA_LANG: "fr" } });
  const spanishSession = await connectMcp({ cwd: spanish.root, env: { NORMA_LANG: "fr" } });
  t.after(async () => {
    await englishSession.close();
    await spanishSession.close();
    english.cleanup();
    spanish.cleanup();
  });

  const englishTools = await listToolDefinitions(englishSession);
  assert.equal(englishTools.find((tool) => tool.name === "norma_context")?.title, "Business context");
  assert.match(englishSession.client.getInstructions() ?? "", /business logic memory/u);
  const englishWarning = englishSession.stderr();
  assert.equal(englishWarning, 'Warning: NORMA_LANG="fr" is not supported; using locale "en-US".\n');
  assert.equal(englishWarning.includes("Aviso:"), false);
  assert.equal(englishWarning.includes('locale "es"'), false);

  const spanishTools = await listToolDefinitions(spanishSession);
  assert.equal(spanishTools.find((tool) => tool.name === "norma_context")?.title, "Contexto de negocio");
  assert.equal(spanishSession.stderr(), 'Aviso: NORMA_LANG="fr" no está soportado; se usa el locale "es".\n');
});
