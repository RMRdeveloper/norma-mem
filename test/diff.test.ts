import assert from "node:assert/strict";
import test from "node:test";

import { diffLines } from "#core/diff.ts";

const LABELS = { fromLabel: "actual", toLabel: "propuesto" } as const;

test("diffLines returns an empty string for identical content", () => {
  assert.equal(diffLines("", ""), "");
  assert.equal(diffLines("una\nregla", "una\nregla"), "");
  assert.equal(diffLines("una\r\nregla\r\n", "una\nregla\n"), "");
});

test("diffLines renders a replacement with contextual lines and unified headers", () => {
  const diff = diffLines("a\nb\nc", "a\nx\nc", LABELS);
  assert.equal(diff, ["--- actual", "+++ propuesto", "@@ -1,3 +1,3 @@", " a", "-b", "+x", " c"].join("\n"));
});

test("diffLines uses standard default labels when none are provided", () => {
  const diff = diffLines("uno", "dos");
  assert.match(diff, /^--- a\n\+\+\+ b\n@@ -1,1 \+1,1 @@\n-uno\n\+dos$/u);
});

test("diffLines handles insertions and deletions at the beginning and end", () => {
  assert.equal(diffLines("", "nueva", LABELS), ["--- actual", "+++ propuesto", "@@ -0,0 +1,1 @@", "+nueva"].join("\n"));
  assert.equal(diffLines("vieja", "", LABELS), ["--- actual", "+++ propuesto", "@@ -1,1 +0,0 @@", "-vieja"].join("\n"));
  assert.equal(
    diffLines("a\nb", "inicio\na\nb\nfin", LABELS),
    ["--- actual", "+++ propuesto", "@@ -1,2 +1,4 @@", "+inicio", " a", " b", "+fin"].join("\n"),
  );
});

test("diffLines groups rows made of empty lines and whitespace changes", () => {
  const diff = diffLines("uno\n\ndos", "uno\n\ntres", LABELS);
  assert.equal(diff, ["--- actual", "+++ propuesto", "@@ -1,3 +1,3 @@", " uno", " ", "-dos", "+tres"].join("\n"));
});

test("diffLines separates distant changes into hunks and merges nearby ones", () => {
  const oldText = ["1", "2", "3", "4", "5", "6", "7", "8"].join("\n");
  const newText = ["1", "X", "3", "4", "5", "6", "7", "Y"].join("\n");
  assert.equal(
    diffLines(oldText, newText, { ...LABELS, contextLines: 1 }),
    [
      "--- actual",
      "+++ propuesto",
      "@@ -1,3 +1,3 @@",
      " 1",
      "-2",
      "+X",
      " 3",
      "@@ -7,2 +7,2 @@",
      " 7",
      "-8",
      "+Y",
    ].join("\n"),
  );
  const merged = diffLines("1\n2\n3\n4\n5\n6\n7\n8\n9\n10", "1\nX\n3\n4\n5\n6\nY\n8\n9\n10", {
    ...LABELS,
    contextLines: 3,
  });
  assert.equal(merged.split("\n").filter((line) => line.startsWith("@@")).length, 1);
});

test("diffLines supports zero context lines and rejects invalid context values", () => {
  const diff = diffLines("a\nb\nc", "a\nx\nc", { ...LABELS, contextLines: 0 });
  assert.equal(diff, ["--- actual", "+++ propuesto", "@@ -2,1 +2,1 @@", "-b", "+x"].join("\n"));
  assert.throws(() => diffLines("a", "b", { contextLines: -1 }), RangeError);
  assert.throws(() => diffLines("a", "b", { contextLines: 1.5 }), RangeError);
});

test("diffLines normalizes CRLF and is deterministic across repeated calls", () => {
  const current = "uno\r\ndos\r\ntres\r\n";
  const proposed = "uno\ndos modificado\ntres\n";
  const first = diffLines(current, proposed, LABELS);
  const second = diffLines(current, proposed, LABELS);
  assert.equal(first, second);
  assert.equal(first.includes("\r"), false);
  assert.match(first, /-dos\n\+dos modificado/u);
});

test("diffLines produces an empty diff when only newline styles differ", () => {
  assert.equal(diffLines("\uFEFFa\r\nb\r\n", "a\nb\n"), "");
});

test("diffLines stays bounded on large unrelated bodies while small edits remain contextual", () => {
  const oldLarge = Array.from({ length: 3000 }, (_, index) => `old-${index}`).join("\n");
  const newLarge = Array.from({ length: 3000 }, (_, index) => `new-${index}`).join("\n");
  const largeDiff = diffLines(oldLarge, newLarge, LABELS);
  assert.match(largeDiff, /^--- actual\n\+\+\+ propuesto\n@@ -1,3000 \+1,3000 @@\n-old-0\n/u);
  assert.match(largeDiff, /\+new-2999$/u);
  assert.equal(largeDiff.includes("\n "), false);

  const oldBig = Array.from({ length: 2000 }, (_, index) => `line-${index}`).join("\n");
  const newBig = oldBig.replace("line-1500", "line-cambiada");
  const smallDiff = diffLines(oldBig, newBig, LABELS);
  assert.match(smallDiff, /-line-1500\n\+line-cambiada/u);
  assert.equal(smallDiff.split("\n").length < 15, true);
});
