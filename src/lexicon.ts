import { hslToHex } from "./color.ts";
import { formatRule, parseRule, type Rule } from "./life.ts";

export type NamedRule = {
  name: string;
  rulestring: string;
  color: string;
  blurb: string;
  rule: Rule;
};

const ENTRIES: readonly Omit<NamedRule, "rule">[] = [
  {
    name: "Conway",
    rulestring: "B3/S23",
    color: "#ffb15a",
    blurb: "A dead cell with three neighbors lights. A lit cell stays lit with two or three.",
  },
  {
    name: "HighLife",
    rulestring: "B36/S23",
    color: "#ffd7a1",
    blurb: "Conway's rule, with birth on six as well. A small pattern copies itself.",
  },
  {
    name: "Day and Night",
    rulestring: "B3678/S34678",
    color: "#d7e3f5",
    blurb: "On and off trade places. The same law describes either field.",
  },
  {
    name: "Seeds",
    rulestring: "B2/S",
    color: "#c6f25a",
    blurb: "Every lamp goes out each generation. New ones appear where exactly two were lit.",
  },
  {
    name: "Serviettes",
    rulestring: "B234/S",
    color: "#f6f1e6",
    blurb: "Nothing survives a generation. The births weave a cloth.",
  },
  {
    name: "Maze",
    rulestring: "B3/S12345",
    color: "#e8903a",
    blurb: "The field crystallizes into corridors.",
  },
  {
    name: "Mazectric",
    rulestring: "B3/S1234",
    color: "#d06a32",
    blurb: "A maze with longer, straighter halls.",
  },
  {
    name: "Maze with Mice",
    rulestring: "B37/S12345",
    color: "#ffb14a",
    blurb: "Corridors, with small things running inside them.",
  },
  {
    name: "Coral",
    rulestring: "B3/S45678",
    color: "#ff8d78",
    blurb: "Slow growth into a branching crust.",
  },
  {
    name: "Life without Death",
    rulestring: "B3/S012345678",
    color: "#f4e7c8",
    blurb: "Also called Flakes. Lamps never go out. The lit shape only grows.",
  },
  {
    name: "2×2",
    rulestring: "B36/S125",
    color: "#7ed4cc",
    blurb: "Blocks of four stay blocks of four, and the larger pattern still moves.",
  },
  {
    name: "Assimilation",
    rulestring: "B345/S4567",
    color: "#e8c86a",
    blurb: "Diamonds with filled centers, and they tend to stay.",
  },
  {
    name: "Amoeba",
    rulestring: "B357/S1358",
    color: "#b5d86a",
    blurb: "A membrane with a restless interior.",
  },
  {
    name: "Diamoeba",
    rulestring: "B35678/S5678",
    color: "#8fbf58",
    blurb: "Large diamonds whose edges will not sit still.",
  },
  {
    name: "Anneal",
    rulestring: "B4678/S35678",
    color: "#f0a56c",
    blurb: "Neighbors vote. The field smooths into continents.",
  },
  {
    name: "Vote",
    rulestring: "B5678/S45678",
    color: "#f3d48c",
    blurb: "A cell follows the majority around it.",
  },
  {
    name: "Morley",
    rulestring: "B368/S245",
    color: "#f3b6c6",
    blurb: "Most things settle quickly. A slow ship is common.",
  },
  {
    name: "Pseudo Life",
    rulestring: "B357/S238",
    color: "#ffc07a",
    blurb: "It looks like Life from a distance. The glider does not survive here.",
  },
  {
    name: "Long Life",
    rulestring: "B345/S5",
    color: "#e8d4a6",
    blurb: "Oscillators of very long period turn up easily.",
  },
  {
    name: "Gnarl",
    rulestring: "B1/S1",
    color: "#ff6a3c",
    blurb: "A single lamp is enough. The growth is tangled and fast.",
  },
  {
    name: "Walled Cities",
    rulestring: "B45678/S2345",
    color: "#dcc7a4",
    blurb: "Activity collects inside walls that the rule itself builds.",
  },
  {
    name: "Stains",
    rulestring: "B3678/S235678",
    color: "#c9a8d8",
    blurb: "Bounded regions fill in and then hold.",
  },
  {
    name: "Coagulations",
    rulestring: "B378/S235678",
    color: "#e07058",
    blurb: "A thick interior spreads and slowly firms up.",
  },
  {
    name: "Replicator",
    rulestring: "B1357/S1357",
    color: "#8ecbff",
    blurb: "Every pattern copies itself.",
  },
  {
    name: "DryLife",
    rulestring: "B37/S23",
    color: "#e8b66c",
    blurb: "Close to Life. The larger standard ships do not fly.",
  },
  {
    name: "Pedestrian Life",
    rulestring: "B38/S23",
    color: "#f0c890",
    blurb: "A near neighbor of Life, with its own ways of growing.",
  },
  {
    name: "LowLife",
    rulestring: "B3/S13",
    color: "#d08a4a",
    blurb: "Birth on three, survival on one or three.",
  },
  {
    name: "EightLife",
    rulestring: "B3/S238",
    color: "#ffe1b5",
    blurb: "Life, and a cell with eight neighbors also stays. Pulsars are common.",
  },
  {
    name: "DotLife",
    rulestring: "B3/S023",
    color: "#ffd27a",
    blurb: "Life, plus survival in solitude.",
  },
  {
    name: "Geology",
    rulestring: "B3578/S24678",
    color: "#9bb8c9",
    blurb: "Continents form, erode, and swap with the field around them.",
  },
  {
    name: "Iceballs",
    rulestring: "B25678/S5678",
    color: "#c9e6f4",
    blurb: "Small solid clusters flicker. A few of them take and grow.",
  },
  {
    name: "Bugs",
    rulestring: "B3567/S15678",
    color: "#9dce70",
    blurb: "Dense bodies of light cross a sparser field.",
  },
  {
    name: "Flock",
    rulestring: "B3/S12",
    color: "#ead8b2",
    blurb: "Almost everything ends as pairs, dominoes, and a short blink.",
  },
  {
    name: "Live Free or Die",
    rulestring: "B2/S0",
    color: "#ff7d5c",
    blurb: "A lamp survives only when it is completely alone.",
  },
];

export const LEXICON: readonly NamedRule[] = ENTRIES.map((entry) => ({
  ...entry,
  rule: parseRule(entry.rulestring),
}));

const BY_STRING = new Map<string, NamedRule>(LEXICON.map((entry) => [entry.rulestring, entry]));

export const CONWAY = BY_STRING.get("B3/S23")!;

export function identify(rule: Rule): NamedRule | undefined {
  return BY_STRING.get(formatRule(rule));
}

export function colorForRule(rule: Rule): string {
  const named = identify(rule);
  if (named) return named.color;
  let hash = (rule.birth * 374761393 + rule.survive * 668265263) >>> 0;
  hash = (hash ^ (hash >>> 13)) >>> 0;
  const hue = hash % 360;
  const sat = 46 + (hash % 18);
  const light = 60 + ((hash >>> 8) % 8);
  return hslToHex(hue, sat, light);
}

export function randomNamed(except: Rule, rng: () => number): NamedRule {
  const current = formatRule(except);
  let pick = LEXICON[(rng() * LEXICON.length) | 0];
  if (pick.rulestring === current) {
    pick = LEXICON[(LEXICON.indexOf(pick) + 1) % LEXICON.length];
  }
  return pick;
}
