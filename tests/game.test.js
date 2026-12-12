import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  createInitialState, reduce, totals, runningTotals, places, winners, isOver, isTiebreak, dealer,
  exchanges, fullRanking, rankingComplete, handNumber, pointsFor, roundPoints, autoCloseAfter,
  closeNotice, startingNotice, defaultTarget, completeOrder, toggleRank, playerStats,
} from '../site/js/game.js';
import { swapsToArrange } from '../site/js/game.js';

const run = (state, actions) => actions.reduce(reduce, state);
// Anota una mano con el orden dado (del primero al último).
const play = (state, order) => run(state, [
  ...order.slice(0, -1).map(player => ({ type: 'rank', player })),
  { type: 'closeRound' },
]);
const fresh = (count = 4) => createInitialState(['Ana', 'Beto', 'Caro', 'Dani', 'Eli'].slice(0, count));

test('el límite por defecto es jugadores × 10', () => {
  assert.equal(fresh(3).target, 30);
  assert.equal(fresh(4).target, 40);
  assert.equal(defaultTarget(5), 50);
});

test('puntos por puesto: el primero suma tantos como jugadores', () => {
  assert.equal(pointsFor(0, 4), 4);
  assert.equal(pointsFor(3, 4), 1);
  assert.deepEqual(roundPoints([2, 0, 3, 1]), [3, 1, 4, 2]);
});

test('cargar una mano: todos menos uno, el último se completa solo', () => {
  let state = run(fresh(4), [{ type: 'rank', player: 2 }, { type: 'rank', player: 0 }]);
  assert.equal(fullRanking(state), null);
  state = reduce(state, { type: 'rank', player: 3 });
  assert.deepEqual(fullRanking(state), [2, 0, 3, 1]);
  assert.ok(rankingComplete(state));
  // tocar al que falta no hace nada
  assert.equal(reduce(state, { type: 'rank', player: 1 }), state);
  state = reduce(state, { type: 'closeRound' });
  assert.deepEqual(state.rounds, [[2, 0, 3, 1]]);
  assert.deepEqual(state.ranking, []);
  assert.deepEqual(totals(state), [3, 1, 4, 2]);
});

test('de a 2 alcanza con un toque', () => {
  const state = play(fresh(2), [1, 0]);
  assert.deepEqual(totals(state), [1, 2]);
});

test('tocar a uno que ya tiene puesto lo saca a él y a los que siguen', () => {
  let state = run(fresh(5), [0, 1, 2, 3].map(player => ({ type: 'rank', player })));
  state = reduce(state, { type: 'rank', player: 1 });
  assert.deepEqual(state.ranking, [0]);
});

test('no se anota una mano incompleta', () => {
  const state = reduce(fresh(4), { type: 'rank', player: 0 });
  assert.equal(reduce(state, { type: 'closeRound' }), state);
});

test('mezcla el último de la mano anterior; en la primera, firstDealer', () => {
  let state = reduce(fresh(4), { type: 'setFirstDealer', player: 2 });
  assert.equal(dealer(state), 2);
  state = play(state, [0, 1, 2, 3]);
  assert.equal(dealer(state), 3);
  assert.equal(handNumber(state), 2);
  // después de la primera mano ya no se elige
  assert.equal(reduce(state, { type: 'setFirstDealer', player: 0 }), state);
});

test('intercambios: de a 4 o más, último↔primero y anteúltimo↔segundo', () => {
  assert.deepEqual(exchanges(fresh(4)), []);
  const state = play(fresh(4), [2, 0, 3, 1]);
  assert.deepEqual(exchanges(state), [
    { from: 1, to: 2, card: 1 },
    { from: 3, to: 0, card: 2 },
  ]);
});

test('intercambios: de a 2 y 3, solo último↔primero', () => {
  assert.deepEqual(exchanges(play(fresh(3), [1, 2, 0])), [{ from: 0, to: 1, card: 1 }]);
  assert.deepEqual(exchanges(play(fresh(2), [1, 0])), [{ from: 0, to: 1, card: 1 }]);
});

test('termina al llegar al límite y suma la ganada', () => {
  let state = fresh(2); // a 20
  for (let i = 0; i < 9; i++) state = play(state, [0, 1]);
  assert.deepEqual(totals(state), [18, 9]);
  assert.ok(!isOver(state));
  state = play(state, [0, 1]);
  assert.deepEqual(winners(state), [0]);
  assert.equal(state.players[0].wins, 1);
  // terminada, no se carga nada más
  assert.equal(reduce(state, { type: 'rank', player: 1 }), state);
});

test('deshacer vuelve a abrir la última mano y descuenta la ganada', () => {
  let state = fresh(2);
  for (let i = 0; i < 10; i++) state = play(state, [0, 1]);
  assert.equal(state.players[0].wins, 1);
  state = reduce(state, { type: 'undo' });
  assert.ok(!isOver(state));
  assert.equal(state.players[0].wins, 0);
  assert.deepEqual(state.ranking, [0]); // la mano, cargada como estaba
  state = reduce(state, { type: 'undo' });
  assert.deepEqual(state.ranking, []);
  assert.equal(state.rounds.length, 9);
});

// De a 3 a 10: 3-2-1, 5-5-2, 8-7-3 y 10-10-4, empatados arriba.
const tied = (tiebreak = true) => [[0, 1, 2], [1, 0, 2], [0, 1, 2], [1, 0, 2]].reduce(play, reduce(
  reduce(fresh(3), { type: 'setTarget', target: 10 }),
  { type: 'setOption', option: 'tiebreak', value: tiebreak },
));

test('empate arriba con desempate: se sigue jugando', () => {
  let state = tied();
  assert.deepEqual(totals(state), [10, 10, 4]);
  assert.deepEqual(winners(state), []);
  assert.ok(isTiebreak(state));
  assert.match(startingNotice(state).title, /Desempate/);
  state = play(state, [1, 0, 2]);
  assert.deepEqual(winners(state), [1]);
  assert.deepEqual(state.players.map(p => p.wins), [0, 1, 0]);
});

test('empate arriba sin desempate: ganan los dos', () => {
  let state = tied(false);
  assert.deepEqual(winners(state), [0, 1]);
  assert.deepEqual(state.players.map(p => p.wins), [1, 1, 0]);
  // prender el desempate después reabre la partida y devuelve las ganadas
  state = reduce(state, { type: 'setOption', option: 'tiebreak', value: true });
  assert.deepEqual(winners(state), []);
  assert.deepEqual(state.players.map(p => p.wins), [0, 0, 0]);
});

test('corregir una mano vieja recalcula todo', () => {
  let state = play(play(fresh(3), [0, 1, 2]), [2, 1, 0]);
  assert.deepEqual(totals(state), [4, 4, 4]);
  state = reduce(state, { type: 'editRound', index: 0, order: [1, 0, 2] });
  assert.deepEqual(runningTotals(state), [[2, 3, 1], [3, 5, 4]]);
  assert.deepEqual(places(state), [2, 0, 1]);
  // órdenes inválidos no hacen nada
  assert.equal(reduce(state, { type: 'editRound', index: 0, order: [1, 1, 2] }), state);
  assert.equal(reduce(state, { type: 'editRound', index: 5, order: [0, 1, 2] }), state);
});

test('el límite: a mano deja de ser automático; null lo vuelve a jugadores × 10', () => {
  let state = reduce(fresh(4), { type: 'setTarget', target: 33 });
  assert.equal(state.target, 35);
  assert.equal(state.targetAuto, false);
  state = reduce(state, { type: 'setPlayers', names: ['A', 'B', 'C'] });
  assert.equal(state.target, 35); // no lo toca
  state = reduce(state, { type: 'setTarget', target: null });
  assert.equal(state.target, 30);
  state = reduce(state, { type: 'setPlayers', names: ['A', 'B', 'C', 'D', 'E'] });
  assert.equal(state.target, 50);
});

test('cambiar la cantidad de jugadores arranca de nuevo; renombrar no', () => {
  let state = play(fresh(4), [0, 1, 2, 3]);
  const renamed = reduce(state, { type: 'setPlayers', names: ['Ana', 'Beto', 'Caro', 'Dalma'] });
  assert.equal(renamed.rounds.length, 1);
  assert.equal(renamed.players[3].name, 'Dalma');
  state = reduce(state, { type: 'setPlayers', names: ['Ana', 'Beto', 'Caro'] });
  assert.equal(state.rounds.length, 0);
  assert.equal(reduce(state, { type: 'setPlayers', names: ['Solo'] }), state);
});

test('cambiar de lugar: cada uno se lleva sus puntos', () => {
  let state = play(fresh(3), [0, 1, 2]);
  state = reduce(state, { type: 'swapPlayers', a: 0, b: 2 });
  assert.deepEqual(state.players.map(p => p.name), ['Caro', 'Beto', 'Ana']);
  assert.deepEqual(totals(state), [1, 2, 3]);
  assert.equal(dealer(state), 0); // Caro fue última y sigue mezclando
});

test('otra partida: mezcla primero el último de la que terminó', () => {
  let state = play(fresh(3), [0, 2, 1]);
  state = reduce(state, { type: 'newGame' });
  assert.deepEqual(state.rounds, []);
  assert.equal(state.firstDealer, 1);
});

test('nombres vacíos vuelven al de por defecto y se recortan', () => {
  let state = reduce(fresh(4), { type: 'renamePlayer', player: 1, name: '   ' });
  assert.equal(state.players[1].name, 'Beto');
  state = reduce(state, { type: 'renamePlayer', player: 1, name: 'Un nombre larguísimo' });
  assert.equal(state.players[1].name.length, 12);
});

test('anotar sola: arranca al completar, para al sacar un puesto', () => {
  let state = fresh(3);
  const step = action => {
    const before = state;
    state = reduce(state, action);
    return autoCloseAfter(action, before, state);
  };
  assert.equal(step({ type: 'rank', player: 0 }), 'stop');
  assert.equal(step({ type: 'rank', player: 1 }), 'start');
  assert.equal(step({ type: 'rank', player: 1 }), 'stop');
  assert.equal(step({ type: 'setOption', option: 'vibrate', value: false }), null);
  state = reduce(state, { type: 'setOption', option: 'autoClose', value: false });
  assert.equal(step({ type: 'rank', player: 1 }), 'stop');
});

test('avisos de la mano', () => {
  let state = run(fresh(4), [2, 0, 3].map(player => ({ type: 'rank', player })));
  const after = reduce(state, { type: 'closeRound' });
  const { coming, done } = closeNotice(state, after);
  assert.equal(coming.title, 'Anotando la mano 1…');
  assert.equal(coming.detail, 'Caro +4 · Ana +3 · Dani +2 · Beto +1');
  assert.equal(done.title, 'Mano 2 · Mezcla Beto');
  assert.equal(done.detail, 'Beto → Caro: su mejor carta · Dani → Ana: su segunda mejor');
  assert.equal(startingNotice(fresh(4)).detail, '8 cartas a cada uno');
});

test('carga sobre un borrador: toggleRank y completeOrder (editor de manos)', () => {
  assert.deepEqual(toggleRank([], 2, 4), [2]);
  assert.deepEqual(toggleRank([2, 0, 1], 0, 4), [2]);
  const full = [2, 0, 1];
  assert.equal(toggleRank(full, 3, 4), full); // el que falta ya es el último
  assert.equal(completeOrder([2, 0], 4), null);
  assert.deepEqual(completeOrder([2, 0, 1], 4), [2, 0, 1, 3]);
  assert.deepEqual(completeOrder([1], 2), [1, 0]);
});

test('swapsToArrange: quitar y agregar jugadores sin que se muevan las ganadas', () => {
  // ganadas: Ana 1, Beto 2, Caro 3, Dani 4
  const withWins = () => ({ ...fresh(4), players: fresh(4).players.map((p, i) => ({ ...p, wins: i + 1 })) });
  const arrange = (state, from, names) => {
    const swapped = swapsToArrange(from, state.players.length)
      .reduce((s, [a, b]) => reduce(s, { type: 'swapPlayers', a, b }), state);
    return reduce(swapped, { type: 'setPlayers', names });
  };
  // se va Beto
  let state = arrange(withWins(), [0, 2, 3], ['Ana', 'Caro', 'Dani']);
  assert.deepEqual(state.players.map(p => [p.name, p.wins]), [['Ana', 1], ['Caro', 3], ['Dani', 4]]);
  // se van Ana y Caro, llega Eli
  state = arrange(withWins(), [1, 3, null], ['Beto', 'Dani', 'Eli']);
  assert.deepEqual(state.players.map(p => p.name), ['Beto', 'Dani', 'Eli']);
  assert.deepEqual(state.players.slice(0, 2).map(p => p.wins), [2, 4]);
  // nadie se mueve
  assert.deepEqual(swapsToArrange([0, 1, 2, 3, null], 4), []);
});

test('estadísticas de un jugador: primeros, últimos, promedio y racha', () => {
  let state = fresh(3);
  assert.deepEqual(playerStats(state, 0), { rounds: 0, firsts: 0, lasts: 0, averagePlace: null, bestStreak: 0, wins: 0 });
  for (const order of [[0, 1, 2], [0, 2, 1], [1, 0, 2], [0, 1, 2], [2, 1, 0]]) state = play(state, order);
  assert.deepEqual(playerStats(state, 0), { rounds: 5, firsts: 3, lasts: 1, averagePlace: 8 / 5, bestStreak: 2, wins: 0 });
  assert.equal(playerStats(state, 2).lasts, 3);
});
