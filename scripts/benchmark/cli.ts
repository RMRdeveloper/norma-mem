import {
  flagString,
  noExtraPositionals,
  parseArgs,
  printJson,
  requireBlock,
  requireFlag,
  USAGE,
  writeErr,
  writeOut,
  type ParsedArgs,
} from "./cli-args.ts";
import { prepareDsh } from "./dsh-prep.ts";
import { isBenchmarkError, usageError } from "./errors.ts";
import { finalizeDsh } from "./finalize.ts";
import { runDeterministic } from "./run-deterministic.ts";
import { snapshotInit } from "./snapshots.ts";
import type { DshBlock } from "./types.ts";
import { validateAllData } from "./validate-data.ts";

const BLOCKS = new Set(["search", "integrity", "agents", "mcp-tools", "proposal-language", "fluency", "all"]);
const DSH_BLOCKS = new Set<DshBlock>(["agents", "mcp-tools", "proposal-language", "fluency"]);

function handleValidate(parsed: ReturnType<typeof parseArgs>): number {
  noExtraPositionals(parsed, ["validate-data"]);
  const block = flagString(parsed.flags, "block");
  if (block !== undefined && !BLOCKS.has(block)) {
    throw usageError(`Unsupported --block ${block}`);
  }
  const report = validateAllData();
  if (parsed.flags["json"] === true) {
    printJson(report);
  } else {
    writeOut(`validate-data: ${report.ok ? "OK" : "FAIL"} (${String(report.errors.length)} errors)`);
    for (const error of report.errors) {
      writeOut(`${error.file}${error.path === "" ? "" : ` [${error.path}]`}: ${error.message}`);
    }
    writeOut(`counts: ${JSON.stringify(report.counts)}`);
  }
  return report.ok ? 0 : 1;
}

function handleSnapshot(parsed: ParsedArgs): number {
  noExtraPositionals(parsed, ["snapshot", "init"]);
  const commit = requireFlag(parsed.flags, "commit");
  const linuxBinary = requireFlag(parsed.flags, "linux-binary");
  const windowsBinary = flagString(parsed.flags, "windows-binary");
  const runsDir = flagString(parsed.flags, "runs-dir");
  const result = snapshotInit({
    commit,
    linuxBinary,
    ...(windowsBinary === undefined ? {} : { windowsBinary }),
    ...(runsDir === undefined ? {} : { runsDir }),
  });
  if (parsed.flags["json"] === true) {
    printJson({
      snapshot_id: result.snapshotId,
      snapshot_dir: result.snapshotDir,
      master_manifest: result.masterManifest,
    });
  } else {
    writeOut(`snapshot_id=${result.snapshotId}`);
    writeOut(`snapshot_dir=${result.snapshotDir}`);
  }
  return 0;
}

async function handleRun(parsed: ParsedArgs): Promise<number> {
  noExtraPositionals(parsed, ["run"]);
  const block = requireBlock(parsed.flags, new Set(["search", "integrity", "proposal-language"]));
  const dev = parsed.flags["dev"] === true;
  const goldenOnly = parsed.flags["golden-only"] === true;
  const snapshotId = flagString(parsed.flags, "snapshot-id");
  const binaryArg = flagString(parsed.flags, "binary");
  const runsDir = flagString(parsed.flags, "runs-dir");
  const runId = flagString(parsed.flags, "run-id");
  const operator = flagString(parsed.flags, "operator");
  const result = await runDeterministic({
    block: block as "search" | "integrity" | "proposal-language",
    dev,
    goldenOnly,
    ...(snapshotId === undefined ? {} : { snapshotId }),
    ...(binaryArg === undefined ? {} : { binaryArg }),
    ...(runsDir === undefined ? {} : { runsDir }),
    ...(runId === undefined ? {} : { runId }),
    ...(operator === undefined ? {} : { operator }),
  });
  if (parsed.flags["json"] === true) {
    printJson({
      exit_code: result.exitCode,
      run_id: result.runId,
      run_dir: result.runDir,
      manifest: result.manifest,
      gate: result.results["gate"],
    });
  } else {
    writeOut(`run_id=${result.runId}`);
    writeOut(`run_dir=${result.runDir}`);
    writeOut(`gate=${result.manifest.gate.pass ? "PASS" : "FAIL"}`);
    for (const failure of result.manifest.gate.failures) {
      writeOut(`failure=${failure}`);
    }
  }
  return result.exitCode;
}

async function handlePrepareDsh(parsed: ParsedArgs): Promise<number> {
  noExtraPositionals(parsed, ["prepare-dsh"]);
  const block = requireBlock(parsed.flags, DSH_BLOCKS) as DshBlock;
  const snapshotId = requireFlag(parsed.flags, "snapshot-id");
  const runId = requireFlag(parsed.flags, "run-id");
  const modelsFile = requireFlag(parsed.flags, "models");
  const splitRaw = flagString(parsed.flags, "split") ?? "all";
  if (splitRaw !== "dev" && splitRaw !== "all") {
    throw usageError("--split must be dev or all");
  }
  const runsDir = flagString(parsed.flags, "runs-dir");
  const result = await prepareDsh({
    block,
    snapshotId,
    runId,
    modelsFile,
    split: splitRaw,
    ...(runsDir === undefined ? {} : { runsDir }),
  });
  if (parsed.flags["json"] === true) {
    printJson({
      run_dir: result.runDir,
      skeleton: result.skeletonPath,
      fixture_resolved: result.fixtureResolvedPath,
      tasks: result.tasks.length,
    });
  } else {
    writeOut(`run_dir=${result.runDir}`);
    writeOut(`skeleton=${result.skeletonPath}`);
    writeOut(`fixture_resolved=${result.fixtureResolvedPath}`);
    writeOut(`tasks=${String(result.tasks.length)}`);
  }
  return 0;
}

async function handleFinalizeDsh(parsed: ParsedArgs): Promise<number> {
  noExtraPositionals(parsed, ["finalize-dsh"]);
  const block = requireBlock(parsed.flags, DSH_BLOCKS) as DshBlock;
  const runId = requireFlag(parsed.flags, "run-id");
  const transcripts = requireFlag(parsed.flags, "transcripts");
  const rubricScores = requireFlag(parsed.flags, "rubric-scores");
  const results = flagString(parsed.flags, "results");
  const runsDir = flagString(parsed.flags, "runs-dir");
  const result = await finalizeDsh({
    block,
    runId,
    transcripts,
    rubricScores,
    ...(results === undefined ? {} : { results }),
    ...(runsDir === undefined ? {} : { runsDir }),
  });
  if (parsed.flags["json"] === true) {
    printJson({ run_dir: result.runDir, report_path: result.reportPath, rubric_summary: result.rubricSummary });
  } else {
    writeOut(`run_dir=${result.runDir}`);
    writeOut(`report_path=${result.reportPath}`);
    writeOut(`rubric_entries=${String(result.rubricSummary.entries)}`);
  }
  return 0;
}

function dispatch(argv: readonly string[]): number | Promise<number> {
  if (argv.length === 0 || argv.includes("--help") || argv[0] === "help") {
    writeOut(USAGE);
    return 0;
  }
  const parsed = parseArgs(argv);
  const command = parsed.positionals[0];
  if (command === "validate-data") {
    return handleValidate(parsed);
  }
  if (command === "snapshot") {
    return handleSnapshot(parsed);
  }
  if (command === "run") {
    return handleRun(parsed);
  }
  if (command === "prepare-dsh") {
    return handlePrepareDsh(parsed);
  }
  if (command === "finalize-dsh") {
    return handleFinalizeDsh(parsed);
  }
  throw usageError(`Unknown command ${command ?? ""}`);
}

export async function main(argv: readonly string[] = process.argv.slice(2)): Promise<number> {
  try {
    return await dispatch(argv);
  } catch (error) {
    if (isBenchmarkError(error)) {
      writeErr(`Error [${error.code}]: ${error.message}`);
      if (error.details !== null) {
        writeErr(JSON.stringify(error.details));
      }
      return error.exitCode;
    }
    writeErr(`Error [interno]: ${error instanceof Error ? error.message : String(error)}`);
    return 1;
  }
}
