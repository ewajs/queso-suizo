import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createInitialState, reduce } from '../site/js/game.js';
import { load, save, fromSaved, STORAGE_KEY } from '../site/js/storage.js';

function memoryStorage() {
  const data = new Map();
  return { getItem: key => data.get(key) ?? null, setItem: (key, value) => data.set(key, value) };
}

const sample = () => [
  { type: 'rank', player: 1 }, { type: 'rank', player: 0 }, { type: 'rank', player: 3 },
  { type: 'closeRound' }, { type: 'rank', player: 2 },
  { type: 'setOption', option: 'palette', value: 'noche' },
].reduce(reduce, createInitialState());

test('guardar y cargar devuelve el mismo estado', () => {
  const storage = memoryStorage();
  const state = sample();
  save(state, storage);
  assert.deepEqual(load(storage), state);
});

test('sin nada guardado o con JSON roto, de cero', () => {
  const storage = memoryStorage();
  assert.deepEqual(load(storage), createInitialState());
  storage.setItem(STORAGE_KEY, '{roto');
  assert.deepEqual(load(storage), createInitialState());
});

test('lo inválido se descarta pero las opciones se conservan', () => {
  const saved = { version: 1, ...sample() };
  for (const broken of [
    { players: [{ name: 'Solo', wins: 0 }] },
    { rounds: [[0, 1, 2, 2]] },
    { rounds: [[0, 1, 2]] },
    { ranking: [0, 1, 2, 3] },
    { target: 0 },
    { firstDealer: 4 },
    { targetAuto: 'sí' },
  ]) {
    const state = fromSaved({ ...saved, ...broken });
    assert.deepEqual(state.rounds, [], JSON.stringify(broken));
    assert.equal(state.options.palette, 'noche');
  }
});

test('opciones desconocidas o con valores raros vuelven al default', () => {
  const saved = { version: 1, ...sample(), options: { palette: 'fucsia', vibrate: 'no', vieja: true } };
  const { options } = fromSaved(saved);
  assert.deepEqual(options, createInitialState().options);
});
