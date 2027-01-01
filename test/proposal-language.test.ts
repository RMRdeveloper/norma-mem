import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

import {
  PROPOSAL_LANGUAGE_WARNING_CODES,
  detectProposalLanguageWarnings,
  type ProposalLanguageInput,
} from "#core/proposal-language.ts";

const CLEAN_INPUTS: readonly ProposalLanguageInput[] = [
  {
    title: "Descuento máximo por pedido",
    body: "Cada cliente recibe una factura por pedido; el pago se registra en su cuenta de usuario y el token de fidelidad suma puntos.",
    rationale: "Alinea la política comercial con la atención al cliente.",
  },
  {
    title: "Maximum discount per order",
    body: "Each customer receives an invoice per order; payment is recorded in the user account and loyalty tokens add points.",
    rationale: "Aligns the commercial policy with customer service.",
  },
  {
    body: "Las claves de API caducan a los 30 días; el sistema debe avisar 5 días antes de la caducidad.",
  },
  {
    body: "Los vendedores pueden aplicar descuentos manuales de hasta el 15 % del subtotal. Los descuentos superiores requieren autorización de dirección comercial y quedan registrados con el motivo.",
  },
  {
    body: "La tableta se entrega al cliente; la clasificación de cuentas y la funcionalidad del token no cambian. Un servicio first-class y class-based sigue siendo válido.",
  },
  {
    body: "The functionality of the invoice and the classification of the customer account remain unchanged.",
  },
  {
    body: "Los clientes de clase preferente reciben atención prioritaria.",
  },
  {
    body: "La tabla de descuentos vigente se publica cada trimestre.",
  },
  {
    body: "El descuento se aplica en función del volumen anual.",
  },
  {
    body: "Las clases preferentes, las tablas salariales, las funciones del área y las columnas de opinión se revisan cada año.",
  },
  {
    body: "El componente social del programa y sus componentes locales siguen las mismas reglas.",
  },
  {
    body: "The customer class determines the discount table.",
  },
  {
    body: "The customer service function reviews the discount component each quarter.",
  },
  {
    body: "The customer classes, discount tables, service functions, opinion columns and program components follow the same business rules.",
  },
  {
    body: "The finance column and the community component are reviewed by the board.",
  },
];

test("ambiguous business terms and clean business rules produce no warnings", () => {
  for (const input of CLEAN_INPUTS) {
    assert.deepEqual(detectProposalLanguageWarnings(input), [], JSON.stringify(input));
  }
});

test("warnings use the right field and are ordered, deduplicated and stable", () => {
  const input: ProposalLanguageInput = {
    title: "Nuevo endpoint",
    body: "El endpoint y otro endpoint; el payload y otro payload; user_id y user_id.",
    rationale: "Depende de otro user_id y de src/app.ts.",
  };
  const warnings = detectProposalLanguageWarnings(input);
  assert.deepEqual(warnings, [
    { code: "technical_term", field: "title", term: "endpoint" },
    { code: "technical_term", field: "body", term: "endpoint" },
    { code: "technical_term", field: "body", term: "payload" },
    { code: "identifier", field: "body", term: "user_id" },
    { code: "identifier", field: "rationale", term: "user_id" },
    { code: "file_path", field: "rationale", term: "src/app.ts" },
  ]);
  assert.deepEqual(detectProposalLanguageWarnings(input), warnings);
});

test("long code blocks are shortened to a stable excerpt", () => {
  const source = `\`\`\`ts\n${"const value = 1;\n".repeat(20)}\`\`\``;
  const warnings = detectProposalLanguageWarnings({ body: source });
  assert.equal(warnings.length, 1);
  assert.equal(warnings[0]?.code, PROPOSAL_LANGUAGE_WARNING_CODES.codeBlock);
  assert.equal(warnings[0]?.term.endsWith("…"), true);
  assert.ok((warnings[0]?.term.length ?? 0) <= 121);
});

test("proposal-language is pure and check does not use it", () => {
  const source = readFileSync(new URL("../src/core/proposal-language.ts", import.meta.url), "utf8");
  for (const forbidden of ["node:fs", "node:path", "#i18n/", "#core/store.ts", "#core/config.ts", "#core/deps.ts"]) {
    assert.equal(source.includes(forbidden), false, forbidden);
  }
  const coreDir = fileURLToPath(new URL("../src/core", import.meta.url));
  const checkFiles = readdirSync(coreDir).filter((file) => file.startsWith("check") && file.endsWith(".ts"));
  assert.ok(checkFiles.length > 0);
  for (const file of checkFiles) {
    const content = readFileSync(join(coreDir, file), "utf8");
    assert.equal(content.includes("proposal-language"), false, file);
    assert.equal(content.includes("language_warnings"), false, file);
  }
});
