import { lerpColor, rgba, shade, smoothstep } from "./color.ts";
import { colorForRule, CONWAY, identify, randomNamed, type NamedRule } from "./lexicon.ts";
import {
  driftRule,
  formatRule,
  poke,
  reseed,
  step,
  thin,
  type Rule,
} from "./life.ts";

type Mode = "wander" | "mutate" | "named";

const lamps = document.querySelector<HTMLCanvasElement>("#lamps")!;
const spill = document.querySelector<HTMLElement>("#spill")!;
const plaque = document.querySelector<HTMLElement>("#plaque")!;
const rulestringEl = document.querySelector<HTMLElement>("#rulestring")!;
const rulenameEl = document.querySelector<HTMLElement>("#rulename")!;
const blurbEl = document.querySelector<HTMLElement>("#blurb")!;
const genEl = document.querySelector<HTMLElement>("#gen")!;
const popEl = document.querySelector<HTMLElement>("#pop")!;
const heldEl = document.querySelector<HTMLElement>("#held")!;
const liveEl = document.querySelector<HTMLElement>("#live")!;
const pauseBtn = document.querySelector<HTMLButtonElement>("#pause")!;
const speedInput = document.querySelector<HTMLInputElement>("#speed")!;
const speedVal = document.querySelector<HTMLElement>("#speedval")!;
const dwellInput = document.querySelector<HTMLInputElement>("#dwell")!;
const dwellVal = document.querySelector<HTMLElement>("#dwellval")!;
const modeButtons = [...document.querySelectorAll<HTMLButtonElement>(".modes button")];

const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

function context2d(canvas: HTMLCanvasElement, alpha: boolean): CanvasRenderingContext2D {
  const ctx = canvas.getContext("2d", { alpha });
  if (!ctx) throw new Error("Canvas is unavailable");
  return ctx;
}

const view = context2d(lamps, false);
const staticLayer = document.createElement("canvas");
const staticCtx = context2d(staticLayer, false);
const bloom = document.createElement("canvas");
const bloomCtx = context2d(bloom, true);
const bulb = document.createElement("canvas");
const bulbCtx = context2d(bulb, true);

const state = {
  width: 0,
  height: 0,
  pitch: 8,
  dpr: 1,
  src: new Uint8Array(0),
  dst: new Uint8Array(0),
  flicker: new Float32Array(0),
  rule: CONWAY.rule,
  mode: "wander" as Mode,
  paused: false,
  gps: reducedMotion ? 5 : 10,
  dwell: 170,
  untilChange: 170,
  generation: 0,
  population: 0,
  still: 0,
  dark: 0,
  hot: 0,
  paintColor: CONWAY.color,
  fromColor: CONWAY.color,
  targetColor: CONWAY.color,
  colorT: 1,
  swell: 0,
  hover: -1,
  painting: false,
  paintValue: 1,
};

let spriteKey = "";

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

function measure(safety = 8): { cols: number; rows: number; pitch: number } {
  const frame = document.querySelector<HTMLElement>(".frame")!;
  const bezel = document.querySelector<HTMLElement>(".bezel")!;
  const controls = document.querySelector<HTMLElement>("#controls")!;
  const room = document.querySelector<HTMLElement>("#room")!;
  const frameStyle = getComputedStyle(frame);
  const bezelStyle = getComputedStyle(bezel);
  const roomStyle = getComputedStyle(room);
  const padX =
    parseFloat(frameStyle.paddingLeft) +
    parseFloat(frameStyle.paddingRight) +
    parseFloat(bezelStyle.paddingLeft) +
    parseFloat(bezelStyle.paddingRight);
  const padY =
    parseFloat(frameStyle.paddingTop) +
    parseFloat(frameStyle.paddingBottom) +
    parseFloat(bezelStyle.paddingTop) +
    parseFloat(bezelStyle.paddingBottom);
  const roomPadX = parseFloat(roomStyle.paddingLeft) + parseFloat(roomStyle.paddingRight);
  const roomPadY = parseFloat(roomStyle.paddingTop) + parseFloat(roomStyle.paddingBottom);
  const gap = parseFloat(roomStyle.rowGap || roomStyle.gap) || 0;
  const innerW = window.innerWidth - padX - roomPadX - safety;
  const innerH = window.innerHeight - padY - controls.offsetHeight - roomPadY - gap - safety;
  const target = window.innerWidth < 720 ? 10 : 13;
  let cols = clamp(Math.round(innerW / target), window.innerWidth < 720 ? 20 : 36, 96);
  let rows = clamp(Math.round(innerH / target), window.innerWidth < 720 ? 14 : 22, 64);
  let pitch = Math.floor(Math.min(innerW / cols, innerH / rows));
  if (pitch < 7) {
    cols = clamp(Math.floor(innerW / 7), 16, cols);
    rows = clamp(Math.floor(innerH / 7), 12, rows);
    pitch = Math.floor(Math.min(innerW / cols, innerH / rows));
  }
  return { cols, rows, pitch: clamp(pitch, 6, 18) };
}

function allocate(cols: number, rows: number): void {
  state.width = cols;
  state.height = rows;
  state.src = new Uint8Array(cols * rows);
  state.dst = new Uint8Array(cols * rows);
  state.flicker = new Float32Array(cols * rows);
  for (let i = 0; i < state.flicker.length; i++) state.flicker[i] = 0.84 + Math.random() * 0.16;
  reseed(state.src, cols, rows, state.rule, Math.random);
  state.still = 0;
  state.dark = 0;
  state.hot = 0;
  state.population = 0;
  for (const cell of state.src) state.population += cell;
}

function placeGrid(cols: number, rows: number, pitch: number, dpr: number, resetField: boolean): void {
  const sizeChanged = cols !== state.width || rows !== state.height;
  if (sizeChanged || state.src.length === 0) allocate(cols, rows);
  else if (resetField) {
    reseed(state.src, state.width, state.height, state.rule, Math.random);
    state.population = 0;
    for (const cell of state.src) state.population += cell;
  }
  state.pitch = pitch;
  state.dpr = dpr;
  const pixelW = Math.max(1, Math.floor(cols * pitch * dpr));
  const pixelH = Math.max(1, Math.floor(rows * pitch * dpr));
  lamps.style.width = `${cols * pitch}px`;
  lamps.style.height = `${rows * pitch}px`;
  if (lamps.width !== pixelW || lamps.height !== pixelH) {
    lamps.width = pixelW;
    lamps.height = pixelH;
  }
  spriteKey = "";
  buildStatic();
  buildSprites(state.paintColor);
}

function layout(resetField: boolean): void {
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const first = measure();
  placeGrid(first.cols, first.rows, first.pitch, dpr, resetField);
  const overflow = document.documentElement.scrollHeight - window.innerHeight;
  if (overflow > 1) {
    const again = measure(8 + overflow);
    placeGrid(again.cols, again.rows, again.pitch, dpr, false);
  }
}

function buildStatic(): void {
  staticLayer.width = lamps.width;
  staticLayer.height = lamps.height;
  staticCtx.fillStyle = "#080706";
  staticCtx.fillRect(0, 0, staticLayer.width, staticLayer.height);
  const stepPx = state.pitch * state.dpr;
  const radius = stepPx * 0.3;
  for (let y = 0; y < state.height; y++) {
    for (let x = 0; x < state.width; x++) {
      const cx = (x + 0.5) * stepPx;
      const cy = (y + 0.5) * stepPx;
      staticCtx.fillStyle = "#141210";
      staticCtx.beginPath();
      staticCtx.arc(cx, cy, radius, 0, Math.PI * 2);
      staticCtx.fill();
      staticCtx.fillStyle = "rgba(255, 236, 214, 0.08)";
      staticCtx.beginPath();
      staticCtx.arc(cx - radius * 0.32, cy - radius * 0.36, radius * 0.22, 0, Math.PI * 2);
      staticCtx.fill();
    }
  }
}

function buildSprites(color: string): void {
  const key = `${color}|${state.pitch}|${state.dpr}`;
  if (key === spriteKey) return;
  spriteKey = key;
  const stepPx = state.pitch * state.dpr;
  const bloomSize = Math.max(4, Math.round(stepPx * 2.15));
  bloom.width = bloomSize;
  bloom.height = bloomSize;
  const mid = bloomSize / 2;
  const glow = bloomCtx.createRadialGradient(mid, mid, 0, mid, mid, mid);
  glow.addColorStop(0, rgba(color, 0.92));
  glow.addColorStop(0.2, rgba(color, 0.45));
  glow.addColorStop(0.48, rgba(color, 0.12));
  glow.addColorStop(1, rgba(color, 0));
  bloomCtx.clearRect(0, 0, bloomSize, bloomSize);
  bloomCtx.fillStyle = glow;
  bloomCtx.fillRect(0, 0, bloomSize, bloomSize);

  const bulbSize = Math.max(3, Math.round(stepPx * 0.7));
  bulb.width = bulbSize;
  bulb.height = bulbSize;
  const radius = bulbSize / 2;
  const body = bulbCtx.createRadialGradient(radius * 0.68, radius * 0.6, radius * 0.08, radius, radius, radius);
  body.addColorStop(0, "#fffaf3");
  body.addColorStop(0.28, "#fff1df");
  body.addColorStop(0.62, color);
  body.addColorStop(1, shade(color, 0.52));
  bulbCtx.clearRect(0, 0, bulbSize, bulbSize);
  bulbCtx.fillStyle = body;
  bulbCtx.beginPath();
  bulbCtx.arc(radius, radius, radius * 0.92, 0, Math.PI * 2);
  bulbCtx.fill();
  bulbCtx.fillStyle = "rgba(255, 255, 255, 0.7)";
  bulbCtx.beginPath();
  bulbCtx.arc(radius * 0.7, radius * 0.64, Math.max(0.8, radius * 0.16), 0, Math.PI * 2);
  bulbCtx.fill();
}

function describe(rule: Rule): { name: string; blurb: string; named: NamedRule | undefined } {
  const named = identify(rule);
  if (named) return { name: named.name, blurb: named.blurb, named };
  return {
    name: "Untitled",
    blurb: "One birth or survival condition shifted. The same field continues under the new law.",
    named: undefined,
  };
}

function showRule(announce: boolean): void {
  const text = formatRule(state.rule);
  const { name, blurb } = describe(state.rule);
  rulestringEl.textContent = text;
  rulenameEl.textContent = name;
  blurbEl.textContent = blurb;
  lamps.setAttribute("aria-label", `${name}, ${text}. A grid of lamps.`);
  if (!announce) return;
  plaque.classList.remove("is-shifting");
  void plaque.offsetWidth;
  plaque.classList.add("is-shifting");
  liveEl.textContent = `${name}. ${text}. ${blurb}`;
}

function aimColor(next: string): void {
  state.fromColor = state.paintColor;
  state.targetColor = next;
  state.colorT = 0;
  if (!reducedMotion) state.swell = 1;
}

function adopt(rule: Rule, announce: boolean): void {
  state.rule = rule;
  aimColor(colorForRule(rule));
  showRule(announce);
}

function chooseNextRule(): Rule {
  if (state.mode === "mutate") return driftRule(state.rule, Math.random);
  if (state.mode === "named") return randomNamed(state.rule, Math.random).rule;
  if (Math.random() < 0.38) return randomNamed(state.rule, Math.random).rule;
  return driftRule(state.rule, Math.random);
}

function changeRule(): void {
  adopt(chooseNextRule(), true);
  const span = state.dwell;
  const jitter = 0.75 + Math.random() * 0.5;
  state.untilChange = Math.max(30, Math.round(span * jitter));
}

function freshField(): void {
  reseed(state.src, state.width, state.height, state.rule, Math.random);
  state.population = 0;
  for (const cell of state.src) state.population += cell;
  state.still = 0;
  state.dark = 0;
  state.hot = 0;
  state.generation = 0;
}

function advance(): void {
  const result = step(state.src, state.dst, state.width, state.height, state.rule);
  const swap = state.src;
  state.src = state.dst;
  state.dst = swap;
  state.population = result.population;
  state.generation += 1;
  state.untilChange -= 1;
  if (state.untilChange <= 0) changeRule();

  const cells = state.width * state.height;
  if (result.population === 0) {
    state.dark += 1;
    if (state.dark > Math.max(10, state.gps * 2)) {
      reseed(state.src, state.width, state.height, state.rule, Math.random);
      state.population = 0;
      for (const cell of state.src) state.population += cell;
      state.dark = 0;
    }
  } else {
    state.dark = 0;
  }

  if (result.changes === 0) {
    state.still += 1;
    if (state.still > 56) {
      poke(state.src, 14, Math.random);
      state.still = 0;
    }
  } else {
    state.still = 0;
  }

  if (result.population > cells * 0.8) {
    state.hot += 1;
    if (state.hot > 14) {
      thin(state.src, 0.38, Math.random);
      state.population = 0;
      for (const cell of state.src) state.population += cell;
      state.hot = 0;
    }
  } else {
    state.hot = 0;
  }
}

function renderReadout(): void {
  genEl.textContent = `generation ${state.generation.toLocaleString()}`;
  popEl.textContent = `${state.population.toLocaleString()} lit`;
}

function render(dt: number): void {
  if (state.colorT < 1) {
    state.colorT = Math.min(1, state.colorT + dt / 1100);
    state.paintColor =
      state.colorT >= 1
        ? state.targetColor
        : lerpColor(state.fromColor, state.targetColor, smoothstep(state.colorT));
  }
  if (state.swell > 0) state.swell = Math.max(0, state.swell - dt / 700);
  const glowScale = 1 + (reducedMotion ? 0 : 0.16 * Math.sin(state.swell * Math.PI));
  buildSprites(state.paintColor);

  view.setTransform(1, 0, 0, 1, 0, 0);
  view.drawImage(staticLayer, 0, 0);
  const stepPx = state.pitch * state.dpr;
  const halfBloom = bloom.width / 2;
  const halfBulb = bulb.width / 2;
  view.globalCompositeOperation = "lighter";
  const { src, width, flicker } = state;
  for (let y = 0; y < state.height; y++) {
    const row = y * width;
    for (let x = 0; x < width; x++) {
      if (!src[row + x]) continue;
      view.globalAlpha = 0.9 * glowScale * flicker[row + x];
      view.drawImage(bloom, (x + 0.5) * stepPx - halfBloom, (y + 0.5) * stepPx - halfBloom);
    }
  }
  view.globalCompositeOperation = "source-over";
  view.globalAlpha = 1;
  for (let y = 0; y < state.height; y++) {
    const row = y * width;
    for (let x = 0; x < width; x++) {
      if (!src[row + x]) continue;
      view.drawImage(bulb, (x + 0.5) * stepPx - halfBulb, (y + 0.5) * stepPx - halfBulb);
    }
  }
  if (state.hover >= 0) {
    const x = state.hover % width;
    const y = (state.hover / width) | 0;
    view.strokeStyle = "rgba(255, 220, 180, 0.45)";
    view.lineWidth = Math.max(1, state.dpr);
    view.beginPath();
    view.arc((x + 0.5) * stepPx, (y + 0.5) * stepPx, stepPx * 0.38, 0, Math.PI * 2);
    view.stroke();
  }

  const fullness = Math.min(1, state.population / (state.width * state.height * 0.22));
  spill.style.opacity = String(0.08 + 0.22 * fullness);
  spill.style.backgroundColor = state.paintColor;
}

function cellIndex(event: { clientX: number; clientY: number }): number {
  const rect = lamps.getBoundingClientRect();
  const x = Math.floor(((event.clientX - rect.left) / rect.width) * state.width);
  const y = Math.floor(((event.clientY - rect.top) / rect.height) * state.height);
  if (x < 0 || y < 0 || x >= state.width || y >= state.height) return -1;
  return y * state.width + x;
}

function setPaused(paused: boolean): void {
  state.paused = paused;
  pauseBtn.textContent = paused ? "Play" : "Pause";
  pauseBtn.setAttribute("aria-pressed", String(paused));
  heldEl.hidden = !paused;
}

function setMode(mode: Mode): void {
  state.mode = mode;
  for (const button of modeButtons) {
    button.setAttribute("aria-checked", String(button.dataset.mode === mode));
  }
}

pauseBtn.addEventListener("click", () => setPaused(!state.paused));
document.querySelector("#reseed")!.addEventListener("click", () => freshField());
document.querySelector("#nextrule")!.addEventListener("click", () => {
  state.untilChange = state.dwell;
  changeRule();
});

for (const button of modeButtons) {
  button.addEventListener("click", () => setMode(button.dataset.mode as Mode));
}

speedInput.addEventListener("input", () => {
  state.gps = Number(speedInput.value);
  speedVal.textContent = `${state.gps}/s`;
});
dwellInput.addEventListener("input", () => {
  state.dwell = Number(dwellInput.value);
  dwellVal.textContent = `${state.dwell} generations`;
  if (state.untilChange > state.dwell) state.untilChange = state.dwell;
});

lamps.addEventListener("pointerdown", (event) => {
  const index = cellIndex(event);
  if (index < 0) return;
  state.painting = true;
  lamps.setPointerCapture(event.pointerId);
  state.paintValue = state.src[index] ? 0 : 1;
  state.src[index] = state.paintValue;
  state.population += state.paintValue ? 1 : -1;
});
lamps.addEventListener("pointermove", (event) => {
  const index = cellIndex(event);
  state.hover = index;
  if (!state.painting || index < 0 || state.src[index] === state.paintValue) return;
  state.src[index] = state.paintValue;
  state.population += state.paintValue ? 1 : -1;
});
function stopPainting(event: PointerEvent): void {
  state.painting = false;
  if (lamps.hasPointerCapture(event.pointerId)) lamps.releasePointerCapture(event.pointerId);
}
lamps.addEventListener("pointerup", stopPainting);
lamps.addEventListener("pointercancel", stopPainting);
lamps.addEventListener("pointerleave", () => {
  if (!state.painting) state.hover = -1;
});

window.addEventListener("keydown", (event) => {
  const target = event.target;
  if (target instanceof HTMLInputElement) return;
  if (event.code === "Space" && !(target instanceof HTMLButtonElement)) {
    event.preventDefault();
    setPaused(!state.paused);
  } else if (event.key === "n" || event.key === "N") {
    event.preventDefault();
    state.untilChange = state.dwell;
    changeRule();
  } else if ((event.key === "r" || event.key === "R") && !event.metaKey && !event.ctrlKey) {
    event.preventDefault();
    freshField();
  }
});

let resizeTimer = 0;
window.addEventListener("resize", () => {
  window.clearTimeout(resizeTimer);
  resizeTimer = window.setTimeout(() => layout(false), 120);
});

let last = 0;
let accumulator = 0;
let readoutDue = 0;

function frame(now: number): void {
  requestAnimationFrame(frame);
  const dt = last === 0 ? 16 : Math.min(80, now - last);
  last = now;
  if (!state.paused && !document.hidden) {
    accumulator += dt;
    const stepMs = 1000 / state.gps;
    let guard = 0;
    while (accumulator >= stepMs && guard < 3) {
      accumulator -= stepMs;
      advance();
      guard += 1;
    }
  }
  render(dt);
  if (now >= readoutDue) {
    renderReadout();
    readoutDue = now + 150;
  }
}

if (reducedMotion) {
  speedInput.value = String(state.gps);
  speedVal.textContent = `${state.gps}/s`;
}

function settle(): void {
  const hold = state.untilChange;
  for (let i = 0; i < 28; i++) advance();
  state.untilChange = hold;
  state.generation = 0;
}

showRule(false);
layout(false);
settle();
spill.style.backgroundColor = state.paintColor;
requestAnimationFrame(frame);

document.fonts?.ready
  .then(() => {
    const size = `${state.width}x${state.height}`;
    layout(false);
    if (`${state.width}x${state.height}` !== size) settle();
  })
  .catch(() => undefined);
