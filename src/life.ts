export type Rule = {
  birth: number;
  survive: number;
};

export type StepResult = {
  population: number;
  changes: number;
};

export function maskFromDigits(digits: string): number {
  let mask = 0;
  for (const char of digits) {
    const digit = char.charCodeAt(0) - 48;
    if (digit >= 0 && digit <= 8) mask |= 1 << digit;
  }
  return mask;
}

export function digitsFromMask(mask: number): string {
  let digits = "";
  for (let i = 0; i <= 8; i++) {
    if (mask & (1 << i)) digits += i;
  }
  return digits;
}

export function formatRule(rule: Rule): string {
  return `B${digitsFromMask(rule.birth)}/S${digitsFromMask(rule.survive)}`;
}

export function parseRule(rulestring: string): Rule {
  const match = /^B([0-8]*)\/S([0-8]*)$/.exec(rulestring);
  if (!match) throw new Error(`Not a Life-like rulestring: ${rulestring}`);
  return { birth: maskFromDigits(match[1]), survive: maskFromDigits(match[2]) };
}

export function popcount(mask: number): number {
  let count = 0;
  for (let i = 0; i <= 8; i++) if (mask & (1 << i)) count++;
  return count;
}

export function mulberry32(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function step(
  src: Uint8Array,
  dst: Uint8Array,
  width: number,
  height: number,
  rule: Rule,
): StepResult {
  const { birth, survive } = rule;
  let population = 0;
  let changes = 0;
  for (let y = 0; y < height; y++) {
    const rowN = ((y - 1 + height) % height) * width;
    const row = y * width;
    const rowS = ((y + 1) % height) * width;
    for (let x = 0; x < width; x++) {
      const west = (x - 1 + width) % width;
      const east = (x + 1) % width;
      const neighbors =
        src[rowN + west] +
        src[rowN + x] +
        src[rowN + east] +
        src[row + west] +
        src[row + east] +
        src[rowS + west] +
        src[rowS + x] +
        src[rowS + east];
      const alive = src[row + x];
      const next = ((alive ? survive : birth) >>> neighbors) & 1;
      dst[row + x] = next;
      population += next;
      if (next !== alive) changes++;
    }
  }
  return { population, changes };
}

/** Flip one birth or survival condition. Birth is never left empty. */
export function mutateOnce(rule: Rule, rng: () => number): Rule {
  const digit = (rng() * 9) | 0;
  const bit = 1 << digit;
  let birth = rule.birth;
  let survive = rule.survive;
  if (rng() < 0.5) birth ^= bit;
  else survive ^= bit;
  if (birth === 0) {
    const fallback = 1 << (1 + ((rng() * 6) | 0));
    birth = fallback === bit ? 1 << 3 : fallback;
  }
  if (birth === rule.birth && survive === rule.survive) {
    survive ^= 1 << ((digit + 1) % 9);
  }
  return { birth, survive };
}

export function driftRule(rule: Rule, rng: () => number): Rule {
  const steps = rng() < 0.3 ? 2 : 1;
  let next = rule;
  for (let i = 0; i < steps; i++) next = mutateOnce(next, rng);
  return next;
}

export function soupDensity(rule: Rule): number {
  if (rule.birth & 0b10) return 0.01;
  if (rule.birth & 0b100) return 0.05;
  if (popcount(rule.survive) >= 7) return 0.07;
  if (rule.survive === 0) return 0.055;
  return 0.15;
}

const PATTERNS: readonly (readonly string[])[] = [
  [".O.", "..O", "OOO"],
  [".OO", "OO.", ".O."],
  [".O.....", "...O...", "OO..OOO"],
  [".OOOO", "O...O", "....O", "O..O."],
];

function stampPattern(
  buf: Uint8Array,
  width: number,
  height: number,
  pattern: readonly string[],
  originX: number,
  originY: number,
): void {
  const rows = pattern.length;
  const cols = pattern[0].length;
  for (let y = -1; y <= rows; y++) {
    for (let x = -1; x <= cols; x++) {
      const xx = originX + x;
      const yy = originY + y;
      if (xx >= 0 && yy >= 0 && xx < width && yy < height) buf[yy * width + xx] = 0;
    }
  }
  for (let y = 0; y < rows; y++) {
    for (let x = 0; x < cols; x++) {
      if (pattern[y][x] === "O") buf[(originY + y) * width + originX + x] = 1;
    }
  }
}

export function reseed(
  buf: Uint8Array,
  width: number,
  height: number,
  rule: Rule,
  rng: () => number,
): void {
  const density = soupDensity(rule);
  for (let i = 0; i < buf.length; i++) buf[i] = rng() < density ? 1 : 0;
  const explosive = (rule.birth & 0b110) !== 0;
  if (explosive || width < 12 || height < 10) return;
  const stamps = 2 + ((rng() * 2) | 0);
  for (let s = 0; s < stamps; s++) {
    const pattern = PATTERNS[(rng() * PATTERNS.length) | 0];
    const maxX = width - pattern[0].length - 1;
    const maxY = height - pattern.length - 1;
    if (maxX < 1 || maxY < 1) continue;
    const originX = 1 + ((rng() * maxX) | 0);
    const originY = 1 + ((rng() * maxY) | 0);
    stampPattern(buf, width, height, pattern, originX, originY);
  }
}

export function poke(buf: Uint8Array, count: number, rng: () => number): void {
  for (let i = 0; i < count; i++) buf[(rng() * buf.length) | 0] = 1;
}

export function thin(buf: Uint8Array, keep: number, rng: () => number): void {
  for (let i = 0; i < buf.length; i++) {
    if (buf[i] && rng() > keep) buf[i] = 0;
  }
}
