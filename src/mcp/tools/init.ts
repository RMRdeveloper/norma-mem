import type { z } from "zod";

import { initProject, type InitProjectInput, type InitProjectResult } from "#core/init.ts";
import { isLocale, resolveLocale } from "#core/locale.ts";
import { ok } from "#core/result.ts";
import { ENV_VARS, type Locale } from "#core/types.ts";
import { getMessages } from "#i18n/index.ts";
import type { McpMessages } from "#i18n/mcp-types.ts";
import { defineTool, type McpToolDefinition } from "#mcp/definition.ts";
import { initProjectSchemaFor } from "#mcp/schemas.ts";
import type { ToolCallContext, ToolPayload } from "#mcp/types.ts";

type InitProjectArgs = z.infer<ReturnType<typeof initProjectSchemaFor>>;

function buildInitProjectInput(context: ToolCallContext, args: InitProjectArgs): InitProjectInput {
  const explicitLocale = args.locale;
  const flagLocale = isLocale(context.runtime.lang) ? context.runtime.lang : undefined;
  const requestedLocale = explicitLocale ?? flagLocale;
  return {
    root: context.paths.root,
    includeAgents: args.agents ?? true,
    ...(requestedLocale === undefined ? {} : { locale: requestedLocale }),
    envLocale: context.runtime.env[ENV_VARS.lang],
    templatesFor: (locale) => getMessages(locale).templates,
    updateLocaleOnExisting: explicitLocale !== undefined,
  };
}

function resolveInitActiveLocale(context: ToolCallContext, storedLocale: Locale): Locale {
  const active = resolveLocale({
    flag: context.runtime.lang,
    env: context.runtime.env[ENV_VARS.lang],
    config: storedLocale,
  });
  return active.ok ? active.value.locale : context.locale;
}

function initProjectPayload(context: ToolCallContext, initialized: InitProjectResult): ToolPayload {
  const activeLocale = resolveInitActiveLocale(context, initialized.locale);
  return {
    kind: "json" as const,
    value: {
      ok: true,
      root: initialized.root,
      created: [...initialized.created],
      existing: [...initialized.existing],
      agents_updated: initialized.agentsUpdated,
      locale: activeLocale,
      message: getMessages(activeLocale).mcp.init.message,
    },
  };
}

function handleInitProject(context: ToolCallContext, args: InitProjectArgs) {
  const outcome = initProject(buildInitProjectInput(context, args));
  if (!outcome.ok) {
    return outcome;
  }
  return ok(initProjectPayload(context, outcome.value));
}

function initProjectSchema(messages: McpMessages) {
  return initProjectSchemaFor(messages.parameters.initProject);
}

export const initProjectTool: McpToolDefinition = defineTool(
  "norma_init_project",
  initProjectSchema,
  handleInitProject,
);
