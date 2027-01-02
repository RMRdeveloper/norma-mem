import type { OverlayEntry, ResolvedFixture } from "./types.ts";

export interface PrepareDshOptions {
  readonly block: "agents" | "mcp-tools" | "proposal-language" | "fluency";
  readonly snapshotId: string;
  readonly runId: string;
  readonly modelsFile: string;
  readonly split: "dev" | "all";
  readonly runsDir?: string;
  readonly officialRunsDir?: string;
  readonly operator?: string;
}

export interface TaskScript {
  readonly task_id: string;
  readonly rep: number;
  readonly locale: string;
  readonly fixture: string;
  readonly cwd: string;
  readonly overlay: OverlayEntry;
  readonly script: Readonly<Record<string, unknown>>;
  readonly metadata: Readonly<Record<string, unknown>>;
  readonly project?: string;
  readonly expected_root_relative: ".";
}

export interface PrepareDshResult {
  readonly runDir: string;
  readonly skeletonPath: string;
  readonly fixtureResolvedPath: string;
  readonly tasks: readonly TaskScript[];
  readonly manifest: Readonly<Record<string, unknown>>;
}

export interface WorkspaceRecord {
  readonly fixtureResolved: Record<string, unknown>;
  readonly workspaceSha256: string;
  readonly rendered: unknown;
}

export interface TemplateCache {
  readonly templates: Map<string, ResolvedFixture>;
}

export interface PreparedCollection {
  readonly fixtureEntries: Record<string, unknown>[];
  readonly promptsSha: Record<string, string>;
  readonly preparedTasks: Record<string, unknown>[];
  readonly usedOverlays: readonly import("./types.ts").OverlayEntry[];
}
