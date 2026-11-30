import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { battle, buildFighter, computeStats, mulberry32, parseUpload, seedFrom, typeEffectiveness } from "../public/brawl/engine.js";

const base = (hp, attack, defense, spa, spd, speed) => ({ hp, attack, defense, "special-attack": spa, "special-defense": spd, speed });
const SPECIES = [];
SPECIES[25] = { name: "Pikachu", types: ["electric"], base: base(35, 55, 40, 50, 50, 90), ev_yield: { speed: 2 } };
SPECIES[94] = { name: "Gengar", types: ["ghost"], base: base(60, 65, 60, 130, 75, 110), ev_yield: { "special-attack": 3 } };
SPECIES[143] = { name: "Snorlax", types: ["normal"], base: base(160, 110, 65, 65, 110, 30), ev_yield: { hp: 2 } };
SPECIES[150] = { name: "Mewtwo", types: ["psychic"], base: base(106, 110, 90, 154, 90, 130), ev_yield: { "special-attack": 3 } };
for (let n = 1; n <= 10; n++) SPECIES[n] = { name: `Mon${n}`, types: ["normal"], base: base(50, 50, 50, 50, 50, 50), ev_yield: {} };

const fighter = (number, level, evs = {}) => buildFighter({ number, level, evs }, SPECIES[number]);
const level100Mewtwo = () => fighter(150, 100);
const level5Pikachu = () => fighter(25, 5);
const normalOnly = () => fighter(143, 50);
const ghostOnly = () => fighter(94, 50);
const teamA = () => [fighter(25, 40, { speed: 20 }), fighter(143, 35)];
const teamB = () => [fighter(94, 38), fighter(150, 20)];

test("stats", () => {
  const pika = { hp: 35, attack: 55, defense: 40, "special-attack": 50, "special-defense": 50, speed: 90 };
  assert.deepEqual(computeStats(pika, 50, {}), { hp: 110, attack: 75, defense: 60, "special-attack": 70, "special-defense": 70, speed: 110 });
  assert.equal(computeStats(pika, 100, { speed: 252 }).speed, 279);
});

test("type chart", () => {
  assert.equal(typeEffectiveness("fire", ["grass"]), 2);
  assert.equal(typeEffectiveness("normal", ["ghost"]), 0);
  assert.equal(typeEffectiveness("electric", ["ground"]), 0);
  assert.equal(typeEffectiveness("fire", ["water", "rock"]), 0.25);
  assert.equal(typeEffectiveness("ice", ["dragon", "flying"]), 4);
  assert.equal(typeEffectiveness("dragon", ["fairy"]), 0);
  assert.equal(typeEffectiveness("steel", ["fairy"]), 2);
});

test("same inputs give the same battle", () => {
  const a = battle(teamA(), teamB(), mulberry32(42));
  const b = battle(teamA(), teamB(), mulberry32(42));
  assert.deepEqual(a, b);
  assert.ok(a.log.length > 0);
});

test("battle doesn't change the teams it is given", () => {
  const a = teamA();
  battle(a, teamB(), mulberry32(7));
  assert.deepEqual(a, teamA());
});

test("seed ignores which side uploaded which file", () => {
  assert.equal(seedFrom("x", "y"), seedFrom("y", "x"));
  assert.notEqual(seedFrom("x", "y"), seedFrom("x", "z"));
});

test("a much stronger team wins", () => {
  const r = battle([level100Mewtwo()], [level5Pikachu()], mulberry32(1));
  assert.equal(r.winner, "A");
  const flipped = battle([level5Pikachu()], [level100Mewtwo()], mulberry32(1));
  assert.equal(flipped.winner, "B");
});

test("nobody can hurt anybody: draw at the turn limit", () => {
  const r = battle([normalOnly()], [ghostOnly()], mulberry32(1));
  assert.equal(r.winner, "draw");
  assert.equal(r.turns, 300);
  assert.ok(r.log.every((line) => line.damage === 0));
});

test("fainted fighters are replaced and the whole team must fall", () => {
  const r = battle([level100Mewtwo()], [fighter(1, 5), fighter(2, 5), fighter(3, 5)], mulberry32(3));
  assert.equal(r.winner, "A");
  assert.deepEqual(r.log.filter((line) => line.fainted).map((line) => line.defender), ["Mon1", "Mon2", "Mon3"]);
});

const upload = ({ team, level = 50, evs = {}, ...rest }) =>
  JSON.stringify({ format: "garf-brawl-1", trainer: "Blake", team: team || [{ number: 25, name: "Pikachu", level, evs }], ...rest });
const sevenMembers = () => [1, 2, 3, 4, 5, 6, 7].map((number) => ({ number, name: "x", level: 5, evs: {} }));

test("rejects bad uploads with a readable message", () => {
  assert.throws(() => parseUpload("{", SPECIES), /not a valid team file/i);
  assert.throws(() => parseUpload(upload({ team: sevenMembers() }), SPECIES), /6/);
  assert.throws(() => parseUpload(upload({ level: 150 }), SPECIES), /level/i);
  assert.throws(() => parseUpload(upload({ evs: { speed: 300 } }), SPECIES), /EV/);
  assert.throws(() => parseUpload(upload({ format: "other" }), SPECIES), /not a valid team file/i);
  assert.throws(() => parseUpload(upload({ trainer: "" }), SPECIES), /trainer/i);
  assert.throws(() => parseUpload(upload({ team: [] }), SPECIES), /1 to 6/);
  assert.throws(() => parseUpload(upload({ team: [{ number: 25, level: 5 }, { number: 25, level: 5 }] }), SPECIES), /twice/);
  assert.throws(() => parseUpload(upload({ team: [{ number: 0, level: 5 }] }), SPECIES), /unknown Pokémon/);
  assert.throws(() => parseUpload(upload({ level: 4.5 }), SPECIES), /level/i);
  assert.throws(() => parseUpload(upload({ evs: { hp: 252, attack: 252, speed: 252 } }), SPECIES), /EVs in total/);
  assert.throws(() => parseUpload(upload({ evs: { luck: 4 } }), SPECIES), /EVs/);
  assert.throws(() => parseUpload("null", SPECIES), /not a valid team file/i);
});

test("accepts an exported file", () => {
  const r = parseUpload(upload({}), SPECIES);
  assert.equal(r.trainer, "Blake");
  assert.equal(r.team[0].name, "Pikachu");
  assert.equal(r.team[0].hp, 110);
});

test("the shipped species-stats.json works with the engine", () => {
  const species = JSON.parse(readFileSync(new URL("../public/brawl/species-stats.json", import.meta.url), "utf-8"));
  assert.equal(species.length, 1026);
  assert.equal(species[0], null);
  assert.equal(species[25].base.speed, 90);
  assert.deepEqual(species[25].ev_yield, { speed: 2 });
  const text = upload({ team: [{ number: 6, level: 50, evs: {} }, { number: 1025, level: 50, evs: {} }] });
  const r = parseUpload(text, species);
  const result = battle(r.team, parseUpload(upload({}), species).team, mulberry32(seedFrom(text, upload({}))));
  assert.equal(result.winner, "A");
});
