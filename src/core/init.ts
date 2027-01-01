import { initWorkspace, loadConfig, updateWorkspaceLocale, workspacePaths } from "#core/config.ts";
import { DEFAULT_LOCALE, resolveLocale, type LocaleSource, type LocaleWarning } from "#core/locale.ts";
import { err, ok, type NormaError, type Result } from "#core/result.ts";
import {
  ERROR_CODES,
  ERROR_PARAM_KEYS,
  ERROR_REASONS,
  type InitTemplates,
  type Locale,
  type WorkspaceConfig,
  type WorkspacePaths,
} from "#core/types.ts";

export interface InitProjectInput {
  readonly root: string;
  readonly includeAgents?: boolean | undefined;
  readonly locale?: Locale | undefined;
  readonly envLocale?: string | undefined;
  readonly templatesFor: (locale: Locale) => InitTemplates;
  readonly updateLocaleOnExisting?: boolean | undefined;
}

export interface InitProjectResult {
  readonly root: string;
  readonly locale: Locale;
  readonly activeLocale: Locale;
  readonly localeSource: LocaleSource;
  readonly localeChanged: boolean;
  readonly alreadyInitialized: boolean;
  readonly created: readonly string[];
  readonly existing: readonly string[];
  readonly agentsUpdated: boolean;
  readonly warning?: LocaleWarning | undefined;
}

interface ExistingInitInput {
  readonly input: InitProjectInput;
  readonly paths: WorkspacePaths;
  readonly config: WorkspaceConfig;
}

function isMissingConfig(error: NormaError): boolean {
  return (
    error.code === ERROR_CODES.invalidConfig && error.params[ERROR_PARAM_KEYS.reason] === ERROR_REASONS.missingConfig
  );
}

function buildResult(input: Omit<InitProjectResult, "warning">, warning: LocaleWarning | undefined): InitProjectResult {
  return warning === undefined ? input : { ...input, warning };
}

function initializeNewWorkspace(input: InitProjectInput, paths: WorkspacePaths): Result<InitProjectResult> {
  const resolution = resolveLocale({ flag: input.locale, env: input.envLocale });
  if (!resolution.ok) {
    return err(resolution.error);
  }
  const locale = resolution.value.locale;
  const workspace = initWorkspace({
    root: paths.root,
    locale,
    templates: input.templatesFor(locale),
    includeAgents: input.includeAgents,
  });
  return ok(
    buildResult(
      {
        root: workspace.root,
        locale: workspace.locale,
        activeLocale: locale,
        localeSource: resolution.value.source,
        localeChanged: false,
        alreadyInitialized: false,
        created: workspace.created,
        existing: workspace.existing,
        agentsUpdated: workspace.agentsUpdated,
      },
      resolution.value.warning,
    ),
  );
}

interface ExistingLocaleResolution {
  readonly activeLocale: Locale;
  readonly source: LocaleSource;
  readonly warning: LocaleWarning | undefined;
  readonly storedLocale: Locale;
}

interface ExistingLocaleInput {
  readonly input: InitProjectInput;
  readonly config: WorkspaceConfig;
}

interface LocaleUpdateInput {
  readonly input: InitProjectInput;
  readonly paths: WorkspacePaths;
  readonly storedLocale: Locale;
  readonly hasStoredLocale: boolean;
}

interface LocaleUpdate {
  readonly storedLocale: Locale;
  readonly changed: boolean;
}

function resolveExistingLocale({ input, config }: ExistingLocaleInput): Result<ExistingLocaleResolution> {
  const resolution = resolveLocale({
    flag: input.locale,
    env: input.envLocale,
    config: config.locale,
  });
  if (!resolution.ok) {
    return err(resolution.error);
  }
  return ok({
    activeLocale: resolution.value.locale,
    source: resolution.value.source,
    warning: resolution.value.warning,
    storedLocale: config.locale ?? DEFAULT_LOCALE,
  });
}

function persistRequestedLocale({
  input,
  paths,
  storedLocale,
  hasStoredLocale,
}: LocaleUpdateInput): Result<LocaleUpdate> {
  if (
    input.updateLocaleOnExisting !== true ||
    input.locale === undefined ||
    (hasStoredLocale && input.locale === storedLocale)
  ) {
    return ok({ storedLocale, changed: false });
  }
  const updated = updateWorkspaceLocale(paths, input.locale);
  if (!updated.ok) {
    return updated;
  }
  return ok({ storedLocale: input.locale, changed: true });
}

function initializeExistingWorkspace({ input, paths, config }: ExistingInitInput): Result<InitProjectResult> {
  const resolution = resolveExistingLocale({ input, config });
  if (!resolution.ok) {
    return resolution;
  }
  const persisted = persistRequestedLocale({
    input,
    paths,
    storedLocale: resolution.value.storedLocale,
    hasStoredLocale: config.locale !== undefined,
  });
  if (!persisted.ok) {
    return persisted;
  }
  const templateLocale = resolution.value.activeLocale;
  const workspace = initWorkspace({
    root: paths.root,
    locale: templateLocale,
    templates: input.templatesFor(templateLocale),
    includeAgents: input.includeAgents,
  });
  return ok(
    buildResult(
      {
        root: workspace.root,
        locale: persisted.value.storedLocale,
        activeLocale: templateLocale,
        localeSource: resolution.value.source,
        localeChanged: persisted.value.changed,
        alreadyInitialized: true,
        created: workspace.created,
        existing: workspace.existing,
        agentsUpdated: workspace.agentsUpdated,
      },
      resolution.value.warning,
    ),
  );
}

export function initProject(input: InitProjectInput): Result<InitProjectResult> {
  const paths = workspacePaths(input.root);
  const loaded = loadConfig(paths);
  if (!loaded.ok) {
    if (isMissingConfig(loaded.error)) {
      return initializeNewWorkspace(input, paths);
    }
    return err(loaded.error);
  }
  return initializeExistingWorkspace({ input, paths, config: loaded.value });
}
