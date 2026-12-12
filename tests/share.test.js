import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createInitialState, reduce } from '../site/js/game.js';
import { gameToHash, gameFromHash } from '../site/js/share.js';

const played = () => [
  { type: 'renamePlayer', player: 0, name: 'Señora Á' },
  { type: 'setFirstDealer', player: 2 },
  { type: 'rank', player: 1 }, { type: 'rank', player: 0 }, { type: 'rank', player: 3 },
  { type: 'closeRound' },
  { type: 'rank', player: 2 }, { type: 'rank', player: 1 }, { type: 'rank', player: 0 },
  { type: 'closeRound' },
].reduce(reduce, createInitialState());

test('ida y vuelta', () => {
  const state = played();
  const game = gameFromHash(gameToHash(state));
  assert.deepEqual(game, {
    players: state.players, target: 40, targetAuto: true, rounds: state.rounds, firstDealer: 2,
  });
  const loaded = reduce(createInitialState(), { type: 'loadGame', game });
  assert.deepEqual(loaded.rounds, state.rounds);
});

test('el límite a mano viaja; el automático no', () => {
  const state = reduce(played(), { type: 'setTarget', target: 25 });
  assert.match(gameToHash(state), /(#|&)a=25/);
  assert.equal(gameFromHash(gameToHash(state)).target, 25);
  assert.doesNotMatch(gameToHash(played()), /(#|&)a=/);
});

test('links rotos o comunes: null', () => {
  for (const hash of ['', '#', '#j1=Ana', '#j1=A&j2=B&manos=01.0', '#j1=A&j2=B&manos=00',
    '#j1=A&j2=B&mezcla=3', '#j1=A&j2=B&a=0', '#j1=A&j2=B&g1=-1']) {
    assert.equal(gameFromHash(hash), null, hash);
  }
  assert.deepEqual(gameFromHash('#j1=A&j2=B').rounds, []);
});
