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

export function catalogTasksFor(block: DshBlock, split: "all" | "dev"): readonly CatalogTaskSpec[] {
  if (block === "agents") {
    return agentCatalogTasks(split);
  }
  if (block === "mcp-tools") {
    return mcpCatalogTasks(split);
  }
  if (block === "proposal-language") {
    return proposalCatalogTasks(split);
  }
  if (split !== "all") {
    return [];
  }
  return fluencyCatalogTasks();
}

function matchesSplit(taskSplit: Split, split: "all" | "dev"): boolean {
  return split === "all" || taskSplit === "dev";
}

function tasksForSplit<T extends { readonly split: Split }>(tasks: readonly T[], split: "all" | "dev"): readonly T[] {
  return tasks.filter((task) => matchesSplit(task.split, split));
}

function agentCatalogTasks(split: "all" | "dev"): readonly CatalogTaskSpec[] {
  return tasksForSplit(loadAgentTasks(), split).map((task) => ({
    taskId: task.id,
    turns: 1,
    context: { id: task.id, criteria: task.criteria },
    variant: null,
  }));
}

function mcpCatalogTasks(split: "all" | "dev"): readonly CatalogTaskSpec[] {
  return tasksForSplit(loadMcpTasks(), split).map((task) => ({
    taskId: task.id,
    turns: task.turns.length,
    context: { id: task.id },
    variant: null,
  }));
}

function proposalCatalogTasks(split: "all" | "dev"): readonly CatalogTaskSpec[] {
  return tasksForSplit(loadProposalTasks(), split).map((task) => ({
    taskId: task.id,
    turns: task.clarification_if_asked === null ? 1 : 2,
    context: { id: task.id, archetype: task.archetype },
    variant: null,
  }));
}

function fluencyCatalogTasks(): readonly CatalogTaskSpec[] {
  return loadFluencyData().tasks.map((task) => ({
    taskId: task.id,
    turns: task.turns.length,
    context: { id: task.id, criteria: task.criteria },
    variant: task.variant,
  }));
}
