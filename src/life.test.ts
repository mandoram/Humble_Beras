import assert from "node:assert/strict";
import test from "node:test";
import { LEXICON } from "./lexicon.ts";
import {
  driftRule,
  formatRule,
  mulberry32,
  parseRule,
  reseed,
  soupDensity,
  step,
  type Rule,
} from "./life.ts";

const LIFE: Rule = parseRule("B3/S23");

function blank(width: number, height: number): Uint8Array {
  return new Uint8Array(width * height);
}

function stamp(buf: Uint8Array, width: number, rows: readonly string[], ox: number, oy: number): void {
  rows.forEach((row, y) => {
    [...row].forEach((cell, x) => {
      if (cell === "O") buf[(oy + y) * width + ox + x] = 1;
    });
  });
}

function population(buf: Uint8Array): number {
  let count = 0;
  for (const cell of buf) count += cell;
  return count;
}

test("formats and parses Conway", () => {
  assert.equal(formatRule(LIFE), "B3/S23");
  assert.equal(formatRule(parseRule("B2/S")), "B2/S");
  assert.deepEqual(parseRule(formatRule(LIFE)), LIFE);
});

test("a block is still under Conway", () => {
  const width = 8;
  const height = 8;
  const src = blank(width, height);
  const dst = blank(width, height);
  stamp(src, width, ["OO", "OO"], 3, 3);
  const result = step(src, dst, width, height, LIFE);
  assert.equal(result.population, 4);
  assert.equal(result.changes, 0);
  assert.deepEqual(dst, src);
});

test("a blinker flips phase", () => {
  const width = 7;
  const height = 7;
  const src = blank(width, height);
  const dst = blank(width, height);
  stamp(src, width, [".O.", ".O.", ".O."], 2, 2);
  step(src, dst, width, height, LIFE);
  const expected = blank(width, height);
  stamp(expected, width, ["OOO"], 2, 3);
  assert.deepEqual(dst, expected);
});

test("a glider returns to itself, one cell down and right, after four generations", () => {
  const width = 16;
  const height = 16;
  const src = blank(width, height);
  const dst = blank(width, height);
  const glider = [".O.", "..O", "OOO"];
  stamp(src, width, glider, 2, 2);
  let front = src;
  let back = dst;
  for (let i = 0; i < 4; i++) {
    step(front, back, width, height, LIFE);
    [front, back] = [back, front];
  }
  const expected = blank(width, height);
  stamp(expected, width, glider, 3, 3);
  assert.deepEqual(front, expected);
});

test("neighbors wrap around the frame", () => {
  const width = 6;
  const height = 5;
  const src = blank(width, height);
  const dst = blank(width, height);
  src[0 * width + (width - 1)] = 1;
  src[1 * width + 0] = 1;
  src[1 * width + (width - 1)] = 1;
  step(src, dst, width, height, LIFE);
  assert.equal(dst[0], 1);
});

test("drift keeps a birth condition and usually changes the rule", () => {
  const rng = mulberry32(7);
  let rule = LIFE;
  let changed = 0;
  for (let i = 0; i < 200; i++) {
    const next = driftRule(rule, rng);
    assert.notEqual(next.birth, 0);
    if (formatRule(next) !== formatRule(rule)) changed++;
    rule = next;
  }
  assert.ok(changed > 180);
});

test("explosive rules get a thinner soup", () => {
  assert.ok(soupDensity(parseRule("B1/S1")) < soupDensity(LIFE));
  assert.ok(soupDensity(parseRule("B2/S")) < soupDensity(LIFE));
  const buf = blank(40, 24);
  reseed(buf, 40, 24, parseRule("B1/S1"), mulberry32(3));
  assert.ok(population(buf) < 40);
  reseed(buf, 40, 24, LIFE, mulberry32(3));
  assert.ok(population(buf) > 40);
});

test("lexicon rulestrings are unique and well formed", () => {
  const seen = new Set<string>();
  for (const entry of LEXICON) {
    assert.equal(formatRule(entry.rule), entry.rulestring);
    assert.equal(seen.has(entry.rulestring), false);
    seen.add(entry.rulestring);
    assert.ok(entry.color.startsWith("#"));
    assert.ok(entry.blurb.length > 10);
  }
  assert.ok(LEXICON.length >= 30);
});
