import { loadConfig, resolveStartDirectory, resolveWorkspace } from "#core/config.ts";
import { DEFAULT_LOCALE, resolveLocale } from "#core/locale.ts";
import { ENV_VARS, type Locale } from "#core/types.ts";
import type { McpRuntime, WorkspaceState } from "#mcp/types.ts";

export function locateWorkspace(runtime: McpRuntime): WorkspaceState {
  const input = {
    root: runtime.root,
    env: runtime.env[ENV_VARS.root],
    cwd: runtime.cwd,
  };
  const startDir = resolveStartDirectory(input);
  const resolved = resolveWorkspace(input);
  if (!resolved.ok) {
    return { startDir, paths: undefined, config: undefined, configError: undefined };
  }
  const paths = resolved.value;
  const loaded = loadConfig(paths);
  if (!loaded.ok) {
    return { startDir, paths, config: undefined, configError: loaded.error };
  }
  return { startDir, paths, config: loaded.value, configError: undefined };
}

export function activeLocale(state: WorkspaceState, runtime: McpRuntime): Locale {
  const resolution = resolveLocale({
    flag: runtime.lang,
    env: runtime.env[ENV_VARS.lang],
    config: state.config?.locale,
  });
  if (resolution.ok) {
    return resolution.value.locale;
  }
  const fallback = resolveLocale({ flag: runtime.lang, env: runtime.env[ENV_VARS.lang] });
  return fallback.ok ? fallback.value.locale : DEFAULT_LOCALE;
}
