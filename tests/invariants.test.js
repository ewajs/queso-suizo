// Invariantes: miles de acciones al azar (con semilla fija, así cualquier falla se puede
// reproducir) y después de cada una se verifica que el estado siga teniendo sentido.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  createInitialState, reduce, totals, winners, fullRanking, MIN_PLAYERS, MAX_PLAYERS,
} from '../site/js/game.js';
import { fromSaved, isValidGame } from '../site/js/storage.js';
import { gameFromHash, gameToHash } from '../site/js/share.js';

const SEEDS = 150;
const STEPS = 300;

// Generador pseudoaleatorio con semilla (mulberry32).
function random(seed) {
  let a = seed;
  return () => {
    a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function randomAction(rand, state) {
  const pick = list => list[Math.floor(rand() * list.length)];
  const player = () => pick([0, 1, 2, 3, 4, 6]); // a veces uno que no está
  const roll = rand();
  if (roll < 0.45) return { type: 'rank', player: player() };
  if (roll < 0.60) return { type: 'closeRound' };
  if (roll < 0.68) return { type: 'undo' };
  if (roll < 0.72) {
    const order = state.players.map((_, i) => i).sort(() => rand() - 0.5);
    return { type: 'editRound', index: pick([0, 1, 3, 10]), order };
  }
  if (roll < 0.75) return { type: 'setTarget', target: pick([null, 5, 12, 20, 40, 1000, NaN]) };
  if (roll < 0.78) {
    const count = pick([1, 2, 3, 4, 5, 6]);
    return { type: 'setPlayers', names: Array.from({ length: count }, (_, i) => pick(['', `J${i}`, 'X'])) };
  }
  if (roll < 0.82) return { type: 'swapPlayers', a: player(), b: player() };
  if (roll < 0.85) return { type: 'setFirstDealer', player: player() };
  if (roll < 0.88) return { type: 'setOption', option: 'tiebreak', value: rand() < 0.6 };
  if (roll < 0.90) return { type: 'newGame' };
  if (roll < 0.92) return { type: 'clearWins' };
  if (roll < 0.94) return { type: 'clearRanking' };
  if (roll < 0.97) return { type: 'loadGame', game: gameFromHash(gameToHash(state)) };
  return { type: 'renamePlayer', player: player(), name: pick(['', 'Juan', 'Un nombre larguísimo']) };
}

function checkInvariants(state) {
  const count = state.players.length;
  assert.ok(count >= MIN_PLAYERS && count <= MAX_PLAYERS);
  assert.ok(isValidGame(state), 'estado válido para guardar');
  const scores = totals(state);
  // cada mano reparte 1 + 2 + … + count
  assert.equal(scores.reduce((a, b) => a + b, 0), state.rounds.length * count * (count + 1) / 2);
  // nadie gana sin llegar al límite
  winners(state).forEach(player => assert.ok(scores[player] >= state.target));
  // a lo sumo una mano anotada después de que alguien llegó al límite (la que lo hizo llegar),
  // salvo desempates
  const ranking = fullRanking(state);
  if (ranking) assert.equal(ranking.length, count);
}

test('invariantes con acciones al azar', () => {
  for (let seed = 1; seed <= SEEDS; seed++) {
    const rand = random(seed);
    let state = createInitialState();
    for (let step = 0; step < STEPS; step++) {
      const action = randomAction(rand, state);
      const next = reduce(state, action);
      try {
        checkInvariants(next);
        assert.deepEqual(fromSaved({ version: 1, ...JSON.parse(JSON.stringify(next)) }), next);
      } catch (error) {
        error.message = `semilla ${seed}, paso ${step}, ${JSON.stringify(action)}: ${error.message}`;
        throw error;
      }
      state = next;
    }
  }
});

test('las ganadas se mantienen al día: deshacer todo las devuelve', () => {
  for (let seed = 1; seed <= 40; seed++) {
    const rand = random(seed);
    let state = createInitialState(['A', 'B', 'C']);
    state = reduce(state, { type: 'setTarget', target: 10 });
    for (let i = 0; i < 30; i++) {
      state = reduce(state, { type: 'rank', player: Math.floor(rand() * 3) });
      state = reduce(state, { type: 'rank', player: Math.floor(rand() * 3) });
      state = reduce(state, { type: 'closeRound' });
    }
    const won = state.players.reduce((sum, p) => sum + p.wins, 0);
    assert.ok(won <= 1);
    while (state.rounds.length || state.ranking.length) state = reduce(state, { type: 'undo' });
    assert.ok(state.players.every(p => p.wins === 0));
  }
});
