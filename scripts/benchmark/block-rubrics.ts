import type { DshBlock } from "./types.ts";

export const BLOCK_RUBRICS: Readonly<Record<DshBlock, string>> = {
  agents: "benchmarks/v0.1/rubrics/agents.md",
  "mcp-tools": "benchmarks/v0.1/rubrics/mcp-tools.md",
  "proposal-language": "benchmarks/v0.1/rubrics/proposal-language.md",
  fluency: "benchmarks/v0.1/rubrics/fluency.md",
};
