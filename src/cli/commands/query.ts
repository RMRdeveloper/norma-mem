import { hasFlag } from "#cli/args.ts";
import { OPTION } from "#cli/options.ts";
import { writeCliError, writeJson, writeLine, type CliSession } from "#cli/session.ts";
import type { ContextUsage, ListUsage, SearchUsage, ShowUsage } from "#cli/usage-validation.ts";
import { ruleListView, ruleSummaryJson, ruleToJson, ruleToView, searchHitToJson, searchHitToView } from "#cli/views.ts";
import { buildContext } from "#core/context.ts";
import { getRule, listRules, searchWorkspace } from "#core/queries.ts";
import { EXIT_CODES } from "#core/types.ts";

const SCORE_DECIMALS = 2;

export function runSearch(session: CliSession, usage: SearchUsage): number {
  const query = session.parsed.positionals.join(" ");
  const described = searchWorkspace(session.paths, query, {
    limit: usage.limit,
    includeDeprecated: hasFlag(session.parsed, OPTION.includeDeprecated),
  });
  if (!described.ok) {
    return writeCliError(session, described.error);
  }
  const hits = described.value;
  if (session.parsed.json) {
    writeJson(session, {
      query,
      results: hits.map((hit) => searchHitToJson(hit)),
      not_found: hits.length === 0,
    });
    return EXIT_CODES.success;
  }
  if (hits.length === 0) {
    writeLine(session.input.writeStdout, session.messages.search.notFoundMessage);
    return EXIT_CODES.success;
  }
  const blocks = hits.map((hit) =>
    session.messages.cli.search.hit(searchHitToView(hit, hit.score.toFixed(SCORE_DECIMALS))),
  );
  writeLine(session.input.writeStdout, blocks.join("\n\n"));
  return EXIT_CODES.success;
}

export function runContext(session: CliSession, usage: ContextUsage): number {
  const task = session.parsed.positionals.join(" ");
  const described = buildContext(session.paths, {
    task,
    limit: usage.limit,
    messages: session.messages.context,
  });
  if (!described.ok) {
    return writeCliError(session, described.error);
  }
  const context = described.value;
  if (session.parsed.json) {
    writeJson(session, {
      task: context.task,
      results: context.results.map((hit) => ({ ...ruleToJson(hit.rule), score: hit.score })),
      not_found: context.notFound,
      markdown: context.markdown,
    });
    return EXIT_CODES.success;
  }
  writeLine(session.input.writeStdout, context.markdown);
  return EXIT_CODES.success;
}

export function runShow(session: CliSession, usage: ShowUsage): number {
  const found = getRule(session.paths, usage.id);
  if (!found.ok) {
    return writeCliError(session, found.error);
  }
  const rule = found.value.rule;
  if (usage.raw) {
    session.input.writeStdout(found.value.raw);
    return EXIT_CODES.success;
  }
  if (session.parsed.json) {
    writeJson(session, ruleToJson(rule));
    return EXIT_CODES.success;
  }
  writeLine(session.input.writeStdout, session.messages.cli.show.rule(ruleToView(rule)));
  return EXIT_CODES.success;
}

export function runList(session: CliSession, usage: ListUsage): number {
  const described = listRules(session.paths, { status: usage.status });
  if (!described.ok) {
    return writeCliError(session, described.error);
  }
  const listed = described.value;
  const rules = listed.rules;
  if (session.parsed.json) {
    writeJson(session, { total: listed.total, rules: rules.map((rule) => ruleSummaryJson(rule)) });
    return EXIT_CODES.success;
  }
  if (rules.length === 0) {
    writeLine(session.input.writeStdout, session.messages.cli.list.empty);
    return EXIT_CODES.success;
  }
  for (const rule of rules) {
    writeLine(session.input.writeStdout, session.messages.cli.list.line(ruleListView(rule)));
  }
  return EXIT_CODES.success;
}
