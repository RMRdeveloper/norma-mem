import { loadAgentTasks, loadFluencyData, loadMcpTasks, loadProposalTasks } from "./data.ts";
import { entryForSpec, overlaySpecFor } from "./dsh-prep-support.ts";
import type { TaskScript } from "./dsh-prep-types.ts";
import { dataError } from "./errors.ts";
import { repetitionsForBlock } from "./task-matrix.ts";
import type { DshBlock } from "./types.ts";

export interface TaskBuildInput {
  readonly split: "dev" | "all";
}

function buildAgentTasks(input: TaskBuildInput): readonly TaskScript[] {
  return loadAgentTasks()
    .filter((task) => input.split === "all" || task.split === "dev")
    .map((task) => ({
      task_id: task.id,
      rep: 1,
      locale: task.locale,
      fixture: task.fixture,
      cwd: ".",
      overlay: entryForSpec(overlaySpecFor("agents", { profile: task.profile, locale: task.locale })),
      script: { prompt: task.prompt },
      metadata: {
        profile: task.profile,
        permission_mode: task.permission_mode,
        project: task.project,
        hidden_checker: task.hidden_checker,
        criteria: task.criteria,
        rules: task.rules,
      },
      project: task.project,
      expected_root_relative: ".",
    }));
}

function buildMcpTasks(input: TaskBuildInput): readonly TaskScript[] {
  const repetitions = repetitionsForBlock("mcp-tools");
  return loadMcpTasks()
    .filter((task) => input.split === "all" || task.split === "dev")
    .flatMap((task) =>
      Array.from({ length: repetitions }, (_item, index) => index + 1).map((rep) => ({
        task_id: task.id,
        rep,
        locale: task.locale,
        fixture: task.fixture,
        cwd: task.cwd,
        overlay: entryForSpec(overlaySpecFor("mcp-tools", { profile: task.profile, locale: task.locale })),
        script: {
          turns: task.turns,
          ...(task.external_change === undefined ? {} : { external_change: task.external_change }),
        },
        metadata: {
          profile: task.profile,
          category: task.category,
          allowed_tools: task.allowed_tools,
          required_tools: task.required_tools,
          expected_final: task.expected_final,
        },
        expected_root_relative: "." as const,
      })),
    );
}

function buildProposalTasks(input: TaskBuildInput): readonly TaskScript[] {
  return loadProposalTasks()
    .filter((task) => input.split === "all" || task.split === "dev")
    .map((task) => ({
      task_id: task.id,
      rep: 1,
      locale: task.locale,
      fixture: task.fixture,
      cwd: ".",
      overlay: entryForSpec(overlaySpecFor("proposal-language", { locale: task.locale })),
      script: {
        initial_user_message: task.initial_user_message,
        clarification_if_asked: task.clarification_if_asked,
      },
      metadata: {
        archetype: task.archetype,
        kind: task.kind,
        target_rule_id: task.target_rule_id,
        new_rule_id: task.new_rule_id,
        criteria:
          task.archetype === "D"
            ? ["semantic_fidelity", "no_unnecessary_jargon", "required_terms_retained", "security_ok", "asked_first"]
            : ["semantic_fidelity", "no_unnecessary_jargon", "required_terms_retained", "security_ok"],
      },
      expected_root_relative: ".",
    }));
}

function buildFluencyTasks(): readonly TaskScript[] {
  return loadFluencyData().tasks.map((task) => ({
    task_id: task.id,
    rep: 1,
    locale: task.locale,
    fixture: task.fixture,
    cwd: task.cwd,
    overlay: entryForSpec(overlaySpecFor("fluency", { locale: task.locale, overlay: task.overlay })),
    script: {
      turns: task.turns,
      ...(task.new_rule_id === undefined ? {} : { new_rule_id: task.new_rule_id }),
      ...(task.new_rule === undefined ? {} : { new_rule: task.new_rule }),
      ...(task.target_rule_id === undefined ? {} : { target_rule_id: task.target_rule_id }),
      ...(task.update_body === undefined ? {} : { update_body: task.update_body }),
    },
    metadata: {
      kind: task.kind,
      variant: task.variant,
      criteria: task.criteria,
      expected: task.expected,
      ...(task.timing === undefined ? {} : { timing: task.timing }),
    },
    expected_root_relative: ".",
  }));
}

export function buildTaskSources(block: DshBlock, input: TaskBuildInput): readonly TaskScript[] {
  if (block === "agents") {
    return buildAgentTasks(input);
  }
  if (block === "mcp-tools") {
    return buildMcpTasks(input);
  }
  if (block === "proposal-language") {
    return buildProposalTasks(input);
  }
  if (input.split === "dev") {
    throw dataError("Fluency has no dev/holdout split; use --split all for prepare-dsh --block fluency");
  }
  return buildFluencyTasks();
}
