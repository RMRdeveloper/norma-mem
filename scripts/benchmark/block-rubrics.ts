import { benchmarkDataRelativePath } from "./data.ts";
import type { DshBlock } from "./types.ts";

export const BLOCK_RUBRICS: Readonly<Record<DshBlock, string>> = {
  agents: benchmarkDataRelativePath("rubrics", "agents.md"),
  "mcp-tools": benchmarkDataRelativePath("rubrics", "mcp-tools.md"),
  "proposal-language": benchmarkDataRelativePath("rubrics", "proposal-language.md"),
  fluency: benchmarkDataRelativePath("rubrics", "fluency.md"),
};
