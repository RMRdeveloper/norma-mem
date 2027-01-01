import { resolve as resolvePath } from "node:path";

import { hasFlag, optionValue, optionValues } from "#cli/args.ts";
import { OPTION } from "#cli/options.ts";
import { writeCliError, writeLine, type CliSession } from "#cli/session.ts";
import type { ProposeUsage } from "#cli/usage-validation.ts";
import { defaultDeps } from "#core/deps.ts";
import { createProposal, resolveAuthor, type CreateProposalInput, type RelationInput } from "#core/proposals.ts";
import { err, NormaError, ok, type Result } from "#core/result.ts";
import { readExternalTextFile } from "#core/store.ts";
import { ERROR_CODES, ERROR_PARAM_KEYS, EXIT_CODES } from "#core/types.ts";

const STDIN_MARKER = "-";
const RELATION_SEPARATOR = ":";
const LABEL_SEPARATOR = ",";

type ResolvedBody = { readonly present: false } | { readonly present: true; readonly text: string };

function parseRelationEntry(raw: string): RelationInput {
  const separatorIndex = raw.indexOf(RELATION_SEPARATOR);
  if (separatorIndex === -1) {
    return { type: raw, target: "" };
  }
  return {
    type: raw.slice(0, separatorIndex),
    target: raw.slice(separatorIndex + 1),
  };
}

function splitLabels(raw: string | undefined): readonly string[] | undefined {
  if (raw === undefined) {
    return undefined;
  }
  return raw.split(LABEL_SEPARATOR);
}

async function readBodyFile(session: CliSession, bodyFile: string): Promise<Result<string>> {
  if (bodyFile === STDIN_MARKER) {
    return ok(await session.input.readStdin());
  }
  const filePath = resolvePath(session.input.cwd, bodyFile);
  try {
    return ok(readExternalTextFile(filePath));
  } catch (error) {
    const detail = session.messages.cli.bodyFileError(bodyFile);
    return err(new NormaError(ERROR_CODES.validation, { [ERROR_PARAM_KEYS.detail]: detail }, { cause: error }));
  }
}

async function resolveBody(session: CliSession): Promise<Result<ResolvedBody>> {
  const inlineBody = optionValue(session.parsed, OPTION.body);
  if (inlineBody !== undefined) {
    return ok({ present: true, text: inlineBody });
  }
  const bodyFile = optionValue(session.parsed, OPTION.bodyFile);
  if (bodyFile !== undefined) {
    const fileBody = await readBodyFile(session, bodyFile);
    if (!fileBody.ok) {
      return fileBody;
    }
    return ok({ present: true, text: fileBody.value });
  }
  if (!session.input.isStdinTty) {
    return ok({ present: true, text: await session.input.readStdin() });
  }
  return ok({ present: false });
}

function resolveRelations(session: CliSession): readonly RelationInput[] | undefined {
  if (hasFlag(session.parsed, OPTION.clearRelations)) {
    return [];
  }
  const relationValues = optionValues(session.parsed, OPTION.relation);
  if (relationValues.length === 0) {
    return undefined;
  }
  return relationValues.map((value) => parseRelationEntry(value));
}

interface ProposalInputContext {
  readonly session: CliSession;
  readonly usage: ProposeUsage;
  readonly body: ResolvedBody;
}

function buildProposalInput({ session, usage, body }: ProposalInputContext): CreateProposalInput {
  const parsed = session.parsed;
  const rationale = optionValue(parsed, OPTION.rationale);
  const explicitAuthor = optionValue(parsed, OPTION.author);
  const author = explicitAuthor ?? resolveAuthor(session.input.env);
  if (usage.kind === "deprecate") {
    return {
      kind: usage.kind,
      ruleId: usage.ruleId,
      author,
      ...(body.present ? { body: body.text } : {}),
      ...(rationale === undefined ? {} : { rationale }),
    };
  }
  const relations = resolveRelations(session);
  const title = optionValue(parsed, OPTION.title);
  const owner = optionValue(parsed, OPTION.owner);
  const tags = splitLabels(optionValue(parsed, OPTION.tags));
  const scope = splitLabels(optionValue(parsed, OPTION.scope));
  const source = optionValue(parsed, OPTION.source);
  return {
    kind: usage.kind,
    ruleId: usage.ruleId,
    author,
    ...(body.present ? { body: body.text } : {}),
    ...(title === undefined ? {} : { title }),
    ...(owner === undefined ? {} : { owner }),
    ...(tags === undefined ? {} : { tags }),
    ...(scope === undefined ? {} : { scope }),
    ...(relations === undefined ? {} : { relations }),
    ...(source === undefined ? {} : { source }),
    ...(rationale === undefined ? {} : { rationale }),
  };
}

export async function runPropose(session: CliSession, usage: ProposeUsage): Promise<number> {
  const bodyResult = await resolveBody(session);
  if (!bodyResult.ok) {
    return writeCliError(session, bodyResult.error);
  }
  const input = buildProposalInput({ session, usage, body: bodyResult.value });
  const created = createProposal(session.paths, input, defaultDeps);
  if (!created.ok) {
    return writeCliError(session, created.error);
  }
  writeLine(session.input.writeStdout, session.messages.cli.propose.created(created.value.id));
  return EXIT_CODES.success;
}
