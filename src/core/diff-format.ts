export interface DiffEdit {
  readonly kind: "equal" | "delete" | "insert";
  readonly line: string;
}

interface HunkRange {
  readonly start: number;
  readonly end: number;
}

interface HunkCursor {
  editIndex: number;
  oldConsumed: number;
  newConsumed: number;
  oldCount: number;
  newCount: number;
}

export interface RenderDiffInput {
  readonly edits: readonly DiffEdit[];
  readonly fromLabel: string;
  readonly toLabel: string;
  readonly contextLines: number;
}

function editAt(edits: readonly DiffEdit[], index: number): DiffEdit {
  const edit = edits[index];
  if (edit === undefined) {
    throw new Error("Diff edit index out of range");
  }
  return edit;
}

function orderChangeBlocks(edits: readonly DiffEdit[]): readonly DiffEdit[] {
  const ordered: DiffEdit[] = [];
  let index = 0;

  while (index < edits.length) {
    const edit = editAt(edits, index);
    if (edit.kind === "equal") {
      ordered.push(edit);
      index += 1;
      continue;
    }

    const removed: DiffEdit[] = [];
    const added: DiffEdit[] = [];
    while (index < edits.length) {
      const current = editAt(edits, index);
      if (current.kind === "equal") {
        break;
      }
      if (current.kind === "delete") {
        removed.push(current);
      } else {
        added.push(current);
      }
      index += 1;
    }
    ordered.push(...removed, ...added);
  }

  return ordered;
}

function findHunkRanges(edits: readonly DiffEdit[], contextLines: number): readonly HunkRange[] {
  const ranges: HunkRange[] = [];

  for (let index = 0; index < edits.length; index += 1) {
    const edit = editAt(edits, index);
    if (edit.kind === "equal") {
      continue;
    }

    let start = index;
    let leadingContext = 0;
    while (start > 0 && leadingContext < contextLines && editAt(edits, start - 1).kind === "equal") {
      start -= 1;
      leadingContext += 1;
    }

    let end = index;
    let trailingContext = 0;
    while (end < edits.length - 1 && trailingContext < contextLines && editAt(edits, end + 1).kind === "equal") {
      end += 1;
      trailingContext += 1;
    }

    const previous = ranges.at(-1);
    if (previous !== undefined && start <= previous.end + 1) {
      ranges[ranges.length - 1] = { start: previous.start, end: Math.max(previous.end, end) };
      continue;
    }
    ranges.push({ start, end });
  }

  return ranges;
}

function consumeEdit(cursor: HunkCursor, edit: DiffEdit, bodyLines: string[]): void {
  switch (edit.kind) {
    case "equal":
      bodyLines.push(` ${edit.line}`);
      cursor.oldCount += 1;
      cursor.newCount += 1;
      cursor.oldConsumed += 1;
      cursor.newConsumed += 1;
      break;
    case "delete":
      bodyLines.push(`-${edit.line}`);
      cursor.oldCount += 1;
      cursor.oldConsumed += 1;
      break;
    case "insert":
      bodyLines.push(`+${edit.line}`);
      cursor.newCount += 1;
      cursor.newConsumed += 1;
      break;
  }
}

function buildHunks(edits: readonly DiffEdit[], ranges: readonly HunkRange[]): readonly string[] {
  const hunks: string[] = [];
  let editIndex = 0;
  let oldConsumed = 0;
  let newConsumed = 0;

  for (const range of ranges) {
    while (editIndex < range.start) {
      const edit = editAt(edits, editIndex);
      if (edit.kind !== "insert") {
        oldConsumed += 1;
      }
      if (edit.kind !== "delete") {
        newConsumed += 1;
      }
      editIndex += 1;
    }

    const cursor: HunkCursor = { editIndex, oldConsumed, newConsumed, oldCount: 0, newCount: 0 };
    const oldStartConsumed = oldConsumed;
    const newStartConsumed = newConsumed;
    const bodyLines: string[] = [];
    while (cursor.editIndex <= range.end) {
      consumeEdit(cursor, editAt(edits, cursor.editIndex), bodyLines);
      cursor.editIndex += 1;
    }
    editIndex = cursor.editIndex;
    oldConsumed = cursor.oldConsumed;
    newConsumed = cursor.newConsumed;

    const oldStart = cursor.oldCount === 0 ? oldStartConsumed : oldStartConsumed + 1;
    const newStart = cursor.newCount === 0 ? newStartConsumed : newStartConsumed + 1;
    hunks.push([`@@ -${oldStart},${cursor.oldCount} +${newStart},${cursor.newCount} @@`, ...bodyLines].join("\n"));
  }

  return hunks;
}

export function renderUnifiedDiff({ edits, fromLabel, toLabel, contextLines }: RenderDiffInput): string {
  const orderedEdits = orderChangeBlocks(edits);
  const ranges = findHunkRanges(orderedEdits, contextLines);
  if (ranges.length === 0) {
    return "";
  }
  const hunks = buildHunks(orderedEdits, ranges);
  return [`--- ${fromLabel}`, `+++ ${toLabel}`, ...hunks].join("\n");
}
