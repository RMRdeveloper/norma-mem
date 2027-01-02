import { loadAgentTasks, loadFluencyData, loadMcpTasks, loadProposalTasks } from "./data.ts";
import type { RubricTaskContext } from "./rubric-validation.ts";
import type { DshBlock, Split } from "./types.ts";

export const MCP_REPETITIONS = 3;

export interface CatalogTaskSpec {
  readonly taskId: string;
  readonly turns: number;
  readonly context: RubricTaskContext;
  readonly variant: string | null;
}

export function repetitionsForBlock(block: DshBlock): number {
  return block === "mcp-tools" ? MCP_REPETITIONS : 1;
}

function matchesSplit(taskSplit: Split, split: "all" | "dev"): boolean {
  return split === "all" || taskSplit === "dev";
}

export function catalogTasksFor(block: DshBlock, split: "all" | "dev"): readonly CatalogTaskSpec[] {
  if (block === "agents") {
    return loadAgentTasks()
      .filter((task) => matchesSplit(task.split, split))
      .map((task) => ({
        taskId: task.id,
        turns: 1,
        context: { id: task.id, criteria: task.criteria },
        variant: null,
      }));
  }
  if (block === "mcp-tools") {
    return loadMcpTasks()
      .filter((task) => matchesSplit(task.split, split))
      .map((task) => ({
        taskId: task.id,
        turns: task.turns.length,
        context: { id: task.id },
        variant: null,
      }));
  }
  if (block === "proposal-language") {
    return loadProposalTasks()
      .filter((task) => matchesSplit(task.split, split))
      .map((task) => ({
        taskId: task.id,
        turns: task.clarification_if_asked === null ? 1 : 2,
        context: { id: task.id, archetype: task.archetype },
        variant: null,
      }));
  }
  if (split !== "all") {
    return [];
  }
  return loadFluencyData().tasks.map((task) => ({
    taskId: task.id,
    turns: task.turns.length,
    context: { id: task.id, criteria: task.criteria },
    variant: task.variant,
  }));
}
