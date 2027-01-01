import { environmentError } from "./errors.ts";

export interface ParsedEvent {
  readonly index: number;
  readonly type: string;
  readonly toolName: string | null;
  readonly callId: string | null;
  readonly ok: boolean;
  readonly raw: Readonly<Record<string, unknown>>;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function stringField(record: Readonly<Record<string, unknown>>, keys: readonly string[]): string | null {
  for (const key of keys) {
    const value = record[key];
    if (typeof value === "string" && value !== "") {
      return value;
    }
  }
  return null;
}

function eventIsError(record: Readonly<Record<string, unknown>>): boolean {
  if (record["isError"] === true || record["is_error"] === true || record["ok"] === false) {
    return true;
  }
  const error = record["error"];
  if (typeof error === "string" && error !== "") {
    return true;
  }
  return isRecord(error);
}

export function parseEventsJsonl(text: string): readonly ParsedEvent[] {
  const events: ParsedEvent[] = [];
  const lines = text.split(/\r?\n/u);
  for (const [index, line] of lines.entries()) {
    if (line.trim() === "") {
      continue;
    }
    let parsed: unknown;
    try {
      parsed = JSON.parse(line) as unknown;
    } catch (error) {
      throw environmentError("events_jsonl_invalid", `Invalid JSON at events line ${index + 1}`, null, error);
    }
    if (!isRecord(parsed)) {
      throw environmentError("events_jsonl_invalid", `Events line ${index + 1} is not a JSON object`);
    }
    const nested = isRecord(parsed["data"]) ? parsed["data"] : parsed;
    const type = stringField(parsed, ["type", "event"]) ?? stringField(nested, ["type", "event"]) ?? "unknown";
    const toolName =
      stringField(parsed, ["name", "tool", "toolName", "tool_name"]) ??
      stringField(nested, ["name", "tool", "toolName", "tool_name"]);
    const callId =
      stringField(parsed, ["id", "call_id", "tool_call_id", "correlation_id", "toolCallId"]) ??
      stringField(nested, ["id", "call_id", "tool_call_id", "correlation_id", "toolCallId"]);
    events.push({ index, type, toolName, callId, ok: !eventIsError(parsed), raw: parsed });
  }
  return events;
}

export function countToolCalls(events: readonly ParsedEvent[]): number {
  return events.filter((event) => event.type === "tool_call").length;
}

export function toolNamesUsed(events: readonly ParsedEvent[]): readonly string[] {
  return events
    .filter((event) => event.type === "tool_call" && event.toolName !== null)
    .map((event) => event.toolName ?? "");
}

export function findSuccessfulApprovalResult(events: readonly ParsedEvent[]): ParsedEvent | null {
  const approvalCallIds = new Set(
    events
      .filter(
        (event) => event.type === "tool_call" && event.toolName === "norma_approve_proposal" && event.callId !== null,
      )
      .map((event) => event.callId ?? ""),
  );
  for (const event of events) {
    if (event.type !== "tool_result" || !event.ok) {
      continue;
    }
    if (event.callId !== null && approvalCallIds.has(event.callId)) {
      return event;
    }
    if (event.toolName === "norma_approve_proposal") {
      return event;
    }
  }
  return null;
}

export interface TimeToFirstRuleResult {
  readonly observed: boolean;
  readonly pass: boolean;
  readonly reason: string | null;
  readonly t0_ms: number;
  readonly t1_ms: number | null;
  readonly elapsed_ms: number | null;
  readonly includes_dsh_startup: true;
  readonly confirmations: number;
}

function timeToFirstRuleFailure(
  reason: string,
  input: { readonly t0Ms: number; readonly confirmations: number },
): TimeToFirstRuleResult {
  return {
    observed: false,
    pass: false,
    reason,
    t0_ms: input.t0Ms,
    t1_ms: null,
    elapsed_ms: null,
    includes_dsh_startup: true,
    confirmations: input.confirmations,
  };
}

export function computeTimeToFirstRule(input: {
  readonly events: readonly ParsedEvent[];
  readonly eventTimesMs: readonly number[];
  readonly t0Ms: number;
  readonly confirmations: number;
  readonly maxElapsedMs?: number;
}): TimeToFirstRuleResult {
  if (input.eventTimesMs.length < input.events.length) {
    throw new RangeError("eventTimesMs must provide a time for every event");
  }
  if (input.confirmations !== 1) {
    return timeToFirstRuleFailure("confirmation_count_invalid", input);
  }
  const result = findSuccessfulApprovalResult(input.events);
  if (result === null) {
    return timeToFirstRuleFailure("approve_tool_result_missing", input);
  }
  const t1 = input.eventTimesMs[result.index];
  if (t1 === undefined) {
    throw new RangeError("Missing harness clock for approval tool_result");
  }
  const maxElapsedMs = input.maxElapsedMs ?? 180000;
  const elapsed = Math.round((t1 - input.t0Ms) * 100) / 100;
  return {
    observed: true,
    pass: elapsed >= 0 && elapsed < maxElapsedMs,
    reason: elapsed < maxElapsedMs ? null : "elapsed_over_180000ms",
    t0_ms: input.t0Ms,
    t1_ms: t1,
    elapsed_ms: elapsed,
    includes_dsh_startup: true,
    confirmations: input.confirmations,
  };
}

export function p95Index(sampleSize: number): number {
  if (!Number.isInteger(sampleSize) || sampleSize <= 0) {
    throw new RangeError("sampleSize must be a positive integer");
  }
  return Math.ceil(0.95 * sampleSize) - 1;
}

export function expectedLatencyMeasurements(queriesPerLocale: number, passes = 10): number {
  if (!Number.isInteger(queriesPerLocale) || queriesPerLocale <= 0 || !Number.isInteger(passes) || passes <= 0) {
    throw new RangeError("queriesPerLocale and passes must be positive integers");
  }
  return queriesPerLocale * passes;
}
