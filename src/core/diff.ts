import { renderUnifiedDiff, type DiffEdit } from "#core/diff-format.ts";
import { normalizeNewlines } from "#core/frontmatter.ts";

const DEFAULT_CONTEXT_LINES = 3;
const MAX_TRACE_CELLS = 8_000_000;

export interface DiffOptions {
  readonly fromLabel?: string | undefined;
  readonly toLabel?: string | undefined;
  readonly contextLines?: number | undefined;
}

function splitLines(text: string): readonly string[] {
  const normalized = normalizeNewlines(text);
  if (normalized === "") {
    return [];
  }
  return normalized.split("\n");
}

function readDiagonal(diagonals: Int32Array, index: number): number {
  return diagonals[index] ?? -1;
}

function lineAt(lines: readonly string[], index: number): string {
  const line = lines[index];
  if (line === undefined) {
    throw new Error("Diff line index out of range");
  }
  return line;
}

function backtrack(
  trace: readonly Int32Array[],
  oldLines: readonly string[],
  newLines: readonly string[],
  distance: number,
  offset: number,
): readonly DiffEdit[] {
  const edits: DiffEdit[] = [];
  let oldIndex = oldLines.length;
  let newIndex = newLines.length;

  for (let step = distance; step > 0; step -= 1) {
    const diagonals = trace[step];
    if (diagonals === undefined) {
      throw new Error("Diff trace is incomplete");
    }
    const diagonal = oldIndex - newIndex;
    const down =
      diagonal === -step ||
      (diagonal !== step &&
        readDiagonal(diagonals, offset + diagonal - 1) < readDiagonal(diagonals, offset + diagonal + 1));
    const previousDiagonal = down ? diagonal + 1 : diagonal - 1;
    const previousOldIndex = readDiagonal(diagonals, offset + previousDiagonal);
    const previousNewIndex = previousOldIndex - previousDiagonal;

    while (oldIndex > previousOldIndex && newIndex > previousNewIndex) {
      oldIndex -= 1;
      newIndex -= 1;
      edits.push({ kind: "equal", line: lineAt(oldLines, oldIndex) });
    }

    if (oldIndex === previousOldIndex) {
      newIndex -= 1;
      edits.push({ kind: "insert", line: lineAt(newLines, newIndex) });
    } else {
      oldIndex -= 1;
      edits.push({ kind: "delete", line: lineAt(oldLines, oldIndex) });
    }
  }

  while (oldIndex > 0 && newIndex > 0) {
    oldIndex -= 1;
    newIndex -= 1;
    edits.push({ kind: "equal", line: lineAt(oldLines, oldIndex) });
  }

  return edits.toReversed();
}

function buildReplacementEdits(oldLines: readonly string[], newLines: readonly string[]): readonly DiffEdit[] {
  const removed = oldLines.map((line): DiffEdit => ({ kind: "delete", line }));
  const added = newLines.map((line): DiffEdit => ({ kind: "insert", line }));
  return [...removed, ...added];
}

function buildEditScript(oldLines: readonly string[], newLines: readonly string[]): readonly DiffEdit[] {
  const oldLength = oldLines.length;
  const newLength = newLines.length;
  const maxDistance = oldLength + newLength;
  if (maxDistance === 0) {
    return [];
  }

  const offset = maxDistance;
  const diagonals = new Int32Array(2 * maxDistance + 2).fill(-1);
  diagonals[offset + 1] = 0;
  const trace: Int32Array[] = [];

  for (let distance = 0; distance <= maxDistance; distance += 1) {
    if ((trace.length + 1) * diagonals.length > MAX_TRACE_CELLS) {
      return buildReplacementEdits(oldLines, newLines);
    }
    trace.push(diagonals.slice());
    for (let diagonal = -distance; diagonal <= distance; diagonal += 2) {
      let oldIndex: number;
      if (
        diagonal === -distance ||
        (diagonal !== distance &&
          readDiagonal(diagonals, offset + diagonal - 1) < readDiagonal(diagonals, offset + diagonal + 1))
      ) {
        oldIndex = readDiagonal(diagonals, offset + diagonal + 1);
      } else {
        oldIndex = readDiagonal(diagonals, offset + diagonal - 1) + 1;
      }
      let newIndex = oldIndex - diagonal;
      while (
        oldIndex < oldLength &&
        newIndex < newLength &&
        lineAt(oldLines, oldIndex) === lineAt(newLines, newIndex)
      ) {
        oldIndex += 1;
        newIndex += 1;
      }
      diagonals[offset + diagonal] = oldIndex;
      if (oldIndex >= oldLength && newIndex >= newLength) {
        return backtrack(trace, oldLines, newLines, distance, offset);
      }
    }
  }

  throw new Error("Diff could not be computed");
}

export function diffLines(current: string, proposed: string, options: DiffOptions = {}): string {
  const fromLabel = options.fromLabel ?? "a";
  const toLabel = options.toLabel ?? "b";
  const contextLines = options.contextLines ?? DEFAULT_CONTEXT_LINES;
  if (!Number.isInteger(contextLines) || contextLines < 0) {
    throw new RangeError("contextLines must be a non-negative integer");
  }

  const oldLines = splitLines(current);
  const newLines = splitLines(proposed);
  if (oldLines.length === newLines.length && oldLines.every((line, index) => line === newLines[index])) {
    return "";
  }

  return renderUnifiedDiff({
    edits: buildEditScript(oldLines, newLines),
    fromLabel,
    toLabel,
    contextLines,
  });
}
