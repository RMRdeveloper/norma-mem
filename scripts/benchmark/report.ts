import type { RunManifest } from "./manifest-schema.ts";
import { isRecord } from "./validation-types.ts";

function cell(value: unknown): string {
  return String(value).replaceAll("|", "\\|").replaceAll(/\r?\n/gu, " ");
}

function table(headers: readonly string[], rows: readonly (readonly unknown[])[]): string {
  const lines = [
    `| ${headers.map((header) => cell(header)).join(" | ")} |`,
    `| ${headers.map(() => "---").join(" | ")} |`,
  ];
  for (const row of rows) {
    lines.push(`| ${row.map((value) => cell(value)).join(" | ")} |`);
  }
  return lines.join("\n");
}

function reportHeader(manifest: RunManifest): string {
  return [
    `# Informe de corrida ${manifest.run_id}`,
    "",
    `- Bloque: \`${manifest.block}\``,
    `- Modo: \`${manifest.mode}\` · dev: \`${String(manifest.dev)}\` · split de datos: \`${manifest.dataset_split}\``,
    `- Evidencia elegible M5: \`${String(manifest.evidence_eligible)}\` · usuario simulado: \`${String(manifest.simulated_user)}\``,
    `- Estado: \`${manifest.status}\``,
    `- Snapshot: \`${manifest.snapshot_id ?? "ninguno"}\` · commit: \`${manifest.git_commit}\``,
    `- Binario: \`${manifest.binary_name}\` · versión: \`${manifest.binary_version}\` · SHA-256: \`${manifest.binary_sha256}\` · origen: \`${manifest.binary_source}\``,
    `- Inicio: ${manifest.date_started} · fin: ${manifest.date_finished}`,
    `- Operador: ${manifest.operator}`,
    "",
    "## Gate",
    "",
    `- Resultado: **${manifest.gate.pass ? "PASS" : "FAIL"}**`,
    ...(manifest.gate.failures.length === 0
      ? ["- Sin fallos."]
      : manifest.gate.failures.map((failure) => `- Fallo: ${failure}`)),
    "",
    "## Límites declarados",
    "",
    ...(manifest.limitations.length === 0 ? ["- Ninguno."] : manifest.limitations.map((item) => `- ${item}`)),
    "",
  ].join("\n");
}

function latencyTableSection(results: Record<string, unknown>, manifest: RunManifest): string {
  const latencyRows: unknown[][] = [];
  const latency = isRecord(results["latency"]) ? results["latency"] : {};
  for (const combo of Array.isArray(latency["combinations"]) ? latency["combinations"] : []) {
    if (isRecord(combo)) {
      latencyRows.push([
        combo["interface"],
        combo["command"],
        combo["locale"],
        combo["queries_count"],
        combo["warmups"],
        combo["n"],
        combo["p95_ms"],
        Array.isArray(combo["errors"]) ? combo["errors"].length : "",
      ]);
    }
  }
  return [
    "## Latencia (fixture latency-100)",
    "",
    table(["interfaz", "comando", "locale", "consultas", "warmups", "n", "p95 ms", "errores"], latencyRows),
    "",
    `- Semilla de orden aleatorio: ${String(manifest.seed ?? "n/a")}`,
    `- Resumen por locale/variante: \`${JSON.stringify(results["aggregates"] ?? {})}\``,
    "",
  ].join("\n");
}

function searchSection(results: Record<string, unknown>, manifest: RunManifest): string {
  const rows: unknown[][] = [];
  for (const item of Array.isArray(results["queries"]) ? results["queries"] : []) {
    if (!isRecord(item)) {
      continue;
    }
    const variants = isRecord(item["variants"]) ? item["variants"] : {};
    const cli = isRecord(variants["cli_search"]) ? variants["cli_search"] : {};
    const ids = Array.isArray(cli["ids"]) ? (cli["ids"] as unknown[]).join(",") : "";
    rows.push([
      item["query_id"],
      item["locale"],
      item["type"],
      item["split"],
      Array.isArray(item["expected_ids"]) ? (item["expected_ids"] as unknown[]).join(",") : "",
      ids || "(vacío)",
      isRecord(item["top3"]) ? JSON.stringify(item["top3"]) : "",
    ]);
  }
  return [
    "## Resultados de búsqueda",
    "",
    table(
      ["query_id", "locale", "tipo", "split", "expected_ids", "IDs CLI search (pasada determinista)", "Top-3"],
      rows,
    ),
    "",
    latencyTableSection(results, manifest),
  ].join("\n");
}

function integritySection(results: Record<string, unknown>): string {
  const rows: unknown[][] = [];
  for (const item of Array.isArray(results["cases"]) ? results["cases"] : []) {
    if (!isRecord(item)) {
      continue;
    }
    const failed = (Array.isArray(item["assertions"]) ? item["assertions"] : [])
      .filter((assertion) => isRecord(assertion) && assertion["pass"] !== true)
      .map((assertion) => (isRecord(assertion) ? assertion["name"] : ""));
    rows.push([
      item["id"],
      item["kind"],
      item["pass"],
      failed.length === 0 ? "OK" : failed.join(","),
      JSON.stringify(item["leftovers"] ?? {}),
      item["duration_ms"],
    ]);
  }
  const lines = ["## Casos de integridad", "", table(["id", "kind", "pass", "fallos", "restos", "ms"], rows), ""];
  const repetitions: string[] = [];
  for (const item of Array.isArray(results["cases"]) ? results["cases"] : []) {
    if (isRecord(item) && Array.isArray(item["repetitions"])) {
      for (const rep of item["repetitions"]) {
        if (isRecord(rep)) {
          repetitions.push(
            `- ${String(item["id"])} rep ${String(rep["rep"])}: pass=${String(rep["pass"])}, orden=${JSON.stringify(rep["completion_order"] ?? [])}`,
          );
        }
      }
    }
  }
  if (repetitions.length > 0) {
    lines.push("## Repeticiones", "", ...repetitions, "");
  }
  return lines.join("\n");
}

function goldenSection(results: Record<string, unknown>): string {
  const rows: unknown[][] = [];
  for (const sample of Array.isArray(results["samples"]) ? results["samples"] : []) {
    if (isRecord(sample)) {
      rows.push([
        sample["id"],
        sample["locale"],
        sample["kind"],
        sample["expected_codes"],
        sample["warnings"],
        sample["missing_expected"],
        sample["unexpected_warnings"],
      ]);
    }
  }
  return [
    "## Golden set del detector",
    "",
    `- Muestras: ${String(results["samples_total"] ?? "")} · avisos totales: ${String(results["warnings_totales"] ?? "")} · falsos positivos: ${String(results["falsos_positivos"] ?? "")} · tasa FP: ${String(results["fp_rate"] ?? "")} · FP ambiguos: ${String(results["ambiguous_false_positives"] ?? "")}`,
    "",
    table(["id", "locale", "kind", "expected_codes", "warnings", "missing_expected", "unexpected_warnings"], rows),
    "",
  ].join("\n");
}

function dshSection(results: Record<string, unknown>): string {
  const rows: unknown[][] = [];
  for (const task of Array.isArray(results["tasks"]) ? results["tasks"] : []) {
    if (isRecord(task)) {
      rows.push([
        task["task_id"],
        task["rep"],
        task["pass"],
        task["status"] ?? "",
        JSON.stringify(task["criteria"] ?? {}),
      ]);
    }
  }
  const lines = ["## Tareas DSH", ""];
  if (rows.length > 0) {
    lines.push(table(["task_id", "rep", "pass", "estado", "criterios"], rows), "");
  } else {
    lines.push(`- Resultados sin detalle de tareas; claves: ${Object.keys(results).join(", ")}`, "");
  }
  return lines.join("\n");
}

export function generateReportMarkdown(input: { readonly manifest: RunManifest; readonly results: unknown }): string {
  const results = isRecord(input.results) ? input.results : {};
  const base = reportHeader(input.manifest);
  if (input.manifest.block === "search") {
    return `${base}${searchSection(results, input.manifest)}`;
  }
  if (input.manifest.block === "integrity") {
    return `${base}${integritySection(results)}`;
  }
  if (input.manifest.mode === "golden_only") {
    return `${base}${goldenSection(results)}`;
  }
  return `${base}${dshSection(results)}`;
}
