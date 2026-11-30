// Pokémon Brawl battle engine: plain ES module, no dependencies, deterministic for a given rng.
// Stats are always computed here from base stats, so an upload only carries each Pokémon's level and EVs.

export const FORMAT = "garf-brawl-1";
export const STAT_KEYS = ["hp", "attack", "defense", "special-attack", "special-defense", "speed"];
export const TURN_LIMIT = 300;
const MAX_TEAM = 6;
const LAST_NUMBER = 1025;
const MAX_STAT_EVS = 252;
const MAX_TOTAL_EVS = 510;
const MAX_TRAINER_NAME = 30;
const IV = 31;
const POWER = 80;
const STAB = 1.5;
const CRIT_CHANCE = 1 / 24;
const CRIT_MULTIPLIER = 1.5;

export function computeStats(base, level, evs = {}) {
  const core = (key) => Math.floor(((2 * base[key] + IV + Math.floor((evs[key] || 0) / 4)) * level) / 100);
  const stats = {};
  for (const key of STAT_KEYS) stats[key] = key === "hp" ? core(key) + level + 10 : core(key) + 5;
  return stats;
}

// Gen 6 onward. Only matchups other than 1x are listed: CHART[attacking type][defending type].
const CHART = {
  normal: { rock: 0.5, ghost: 0, steel: 0.5 },
  fire: { fire: 0.5, water: 0.5, grass: 2, ice: 2, bug: 2, rock: 0.5, dragon: 0.5, steel: 2 },
  water: { fire: 2, water: 0.5, grass: 0.5, ground: 2, rock: 2, dragon: 0.5 },
  electric: { water: 2, electric: 0.5, grass: 0.5, ground: 0, flying: 2, dragon: 0.5 },
  grass: { fire: 0.5, water: 2, grass: 0.5, poison: 0.5, ground: 2, flying: 0.5, bug: 0.5, rock: 2, dragon: 0.5, steel: 0.5 },
  ice: { fire: 0.5, water: 0.5, grass: 2, ice: 0.5, ground: 2, flying: 2, dragon: 2, steel: 0.5 },
  fighting: { normal: 2, ice: 2, poison: 0.5, flying: 0.5, psychic: 0.5, bug: 0.5, rock: 2, ghost: 0, dark: 2, steel: 2, fairy: 0.5 },
  poison: { grass: 2, poison: 0.5, ground: 0.5, rock: 0.5, ghost: 0.5, steel: 0, fairy: 2 },
  ground: { fire: 2, electric: 2, grass: 0.5, poison: 2, flying: 0, bug: 0.5, rock: 2, steel: 2 },
  flying: { electric: 0.5, grass: 2, fighting: 2, bug: 2, rock: 0.5, steel: 0.5 },
  psychic: { fighting: 2, poison: 2, psychic: 0.5, dark: 0, steel: 0.5 },
  bug: { fire: 0.5, grass: 2, fighting: 0.5, poison: 0.5, flying: 0.5, psychic: 2, ghost: 0.5, dark: 2, steel: 0.5, fairy: 0.5 },
  rock: { fire: 2, ice: 2, fighting: 0.5, ground: 0.5, flying: 2, bug: 2, steel: 0.5 },
  ghost: { normal: 0, psychic: 2, ghost: 2, dark: 0.5 },
  dragon: { dragon: 2, steel: 0.5, fairy: 0 },
  dark: { fighting: 0.5, psychic: 2, ghost: 2, dark: 0.5, fairy: 0.5 },
  steel: { fire: 0.5, water: 0.5, electric: 0.5, ice: 2, rock: 2, steel: 0.5, fairy: 2 },
  fairy: { fire: 0.5, fighting: 2, poison: 0.5, dragon: 2, dark: 2, steel: 0.5 },
};

export function typeEffectiveness(attackType, defenderTypes) {
  const row = CHART[attackType] || {};
  return defenderTypes.reduce((total, type) => total * (type in row ? row[type] : 1), 1);
}

export function mulberry32(seed) {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// 32-bit FNV-1a over the UTF-8 bytes of the two upload texts, sorted so it doesn't matter which slot got which file.
export function seedFrom(textA, textB) {
  const bytes = new TextEncoder().encode([textA, textB].sort().join("|"));
  let hash = 0x811c9dc5;
  for (const byte of bytes) hash = Math.imul(hash ^ byte, 0x01000193) >>> 0;
  return hash >>> 0;
}

export function buildFighter(entry, species) {
  const stats = computeStats(species.base, entry.level, entry.evs || {});
  return { number: entry.number, name: species.name, level: entry.level, types: [...species.types], stats, hp: stats.hp };
}

function bestType(attacker, defender) {
  let best = attacker.types[0];
  for (const type of attacker.types) {
    if (typeEffectiveness(type, defender.types) > typeEffectiveness(best, defender.types)) best = type;
  }
  return best;
}

function attack(attacker, defender, rng) {
  const type = bestType(attacker, defender);
  const effectiveness = typeEffectiveness(type, defender.types);
  const physical = attacker.stats.attack >= attacker.stats["special-attack"];
  const a = physical ? attacker.stats.attack : attacker.stats["special-attack"];
  const d = physical ? defender.stats.defense : defender.stats["special-defense"];
  if (effectiveness === 0) return { type, effectiveness, damage: 0, crit: false };
  const base = Math.floor(Math.floor(((Math.floor((2 * attacker.level) / 5) + 2) * POWER * a) / d) / 50) + 2;
  const crit = rng() < CRIT_CHANCE;
  const roll = 0.85 + rng() * 0.15;
  const damage = Math.max(1, Math.floor(base * STAB * effectiveness * (crit ? CRIT_MULTIPLIER : 1) * roll));
  return { type, effectiveness, damage, crit };
}

// Each side fights in upload order; a fainted fighter is replaced by the next at the end of the turn.
export function battle(teamA, teamB, rng) {
  const sides = { A: teamA.map((f) => ({ ...f, stats: { ...f.stats } })), B: teamB.map((f) => ({ ...f, stats: { ...f.stats } })) };
  const active = { A: 0, B: 0 };
  const log = [];
  for (let turn = 1; turn <= TURN_LIMIT; turn++) {
    const a = sides.A[active.A];
    const b = sides.B[active.B];
    const aFirst = a.stats.speed > b.stats.speed || (a.stats.speed === b.stats.speed && rng() < 0.5);
    for (const side of aFirst ? ["A", "B"] : ["B", "A"]) {
      const attacker = side === "A" ? a : b;
      const defender = side === "A" ? b : a;
      if (attacker.hp <= 0 || defender.hp <= 0) continue;
      const hit = attack(attacker, defender, rng);
      defender.hp = Math.max(0, defender.hp - hit.damage);
      log.push({ turn, side, attacker: attacker.name, defender: defender.name, type: hit.type, damage: hit.damage,
        effectiveness: hit.effectiveness, crit: hit.crit, fainted: defender.hp === 0 });
    }
    for (const side of ["A", "B"]) {
      if (sides[side][active[side]].hp === 0) active[side]++;
    }
    const aLeft = active.A < sides.A.length;
    const bLeft = active.B < sides.B.length;
    if (!aLeft || !bLeft) return { winner: aLeft ? "A" : bLeft ? "B" : "draw", turns: turn, log };
  }
  return { winner: "draw", turns: TURN_LIMIT, log };
}

function fail(message) {
  throw new Error(message);
}

const isWholeNumber = (value) => Number.isInteger(value);

// Validates one uploaded team file and builds its fighters. Every error message is meant to be shown on the page as is.
export function parseUpload(text, species) {
  let data;
  try {
    data = JSON.parse(text);
  } catch {
    fail("This is not a valid team file: it isn't JSON. Export it again with  python pokemon_team.py export --name YOU");
  }
  if (!data || typeof data !== "object" || Array.isArray(data) || data.format !== FORMAT) {
    fail(`This is not a valid team file: it should say "format": "${FORMAT}".`);
  }
  const trainer = typeof data.trainer === "string" ? data.trainer.trim() : "";
  if (!trainer || trainer.length > MAX_TRAINER_NAME) fail(`The trainer name must be 1 to ${MAX_TRAINER_NAME} characters.`);
  if (!Array.isArray(data.team) || data.team.length < 1 || data.team.length > MAX_TEAM) {
    fail(`A team has 1 to ${MAX_TEAM} Pokémon, this one has ${Array.isArray(data.team) ? data.team.length : "none"}.`);
  }
  const seen = new Set();
  const team = data.team.map((entry, index) => {
    if (!entry || typeof entry !== "object") fail(`Team slot ${index + 1} isn't a Pokémon.`);
    const { number, level } = entry;
    if (!isWholeNumber(number) || number < 1 || number > LAST_NUMBER || !species[number]) {
      fail(`Team slot ${index + 1} has an unknown Pokémon number (${JSON.stringify(number)}).`);
    }
    const name = species[number].name;
    if (seen.has(number)) fail(`${name} is on the team twice.`);
    seen.add(number);
    if (!isWholeNumber(level) || level < 1 || level > 100) fail(`${name}'s level must be a whole number from 1 to 100, not ${JSON.stringify(level)}.`);
    const evs = entry.evs === undefined ? {} : entry.evs;
    if (!evs || typeof evs !== "object" || Array.isArray(evs)) fail(`${name}'s EVs aren't readable.`);
    let total = 0;
    for (const [stat, value] of Object.entries(evs)) {
      if (!STAT_KEYS.includes(stat)) fail(`${name} has EVs for an unknown stat "${stat}".`);
      if (!isWholeNumber(value) || value < 0 || value > MAX_STAT_EVS) fail(`${name}'s ${stat} EVs must be 0 to ${MAX_STAT_EVS}, not ${JSON.stringify(value)}.`);
      total += value;
    }
    if (total > MAX_TOTAL_EVS) fail(`${name} has ${total} EVs in total; the most is ${MAX_TOTAL_EVS}.`);
    return buildFighter({ number, level, evs }, species[number]);
  });
  return { trainer, team };
}
