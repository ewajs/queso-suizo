// El tablero: una columna por jugador, en orden de la mesa.
//
// - Arriba, fija, la cabecera de cada uno: nombre (tocarlo abre los ajustes), total,
//   puesto en la tabla, partidas ganadas y una barrita de cuánto le falta para el límite.
//   El que va primero se destaca y el que mezcla la mano en juego lleva el mazo.
// - Abajo, una fila por mano anotada: los puntos de esa mano (coloreados por puesto) y el
//   acumulado. Tocar una fila abre su corrección (onRoundClick).
//
// Solo dibuja: los totales, los puestos y quién mezcla salen de game.js.

import { runningTotals, totals, places, dealer, isOver, playerCount, playerStats } from '../game.js';
import { createDialog } from './dialog.js';

const COUNT_UP_MS = 450;
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');

export function createScoreboard({ onNameClick, onRoundClick, onStatsClick }) {
  const board = document.getElementById('board');
  const head = document.getElementById('board-head');
  const targetLabel = document.getElementById('board-target');
  const body = document.getElementById('board-body');
  const rows = document.getElementById('rounds');
  const empty = document.getElementById('board-empty');
  const emptyText = document.getElementById('board-empty-text');
  const template = document.getElementById('player-template');
  let columns = [];
  let shownTotals = null; // lo que muestra cada total ahora (para el count-up)
  let renderedKey = null;   // qué dibujan las filas, para no rehacerlas si no cambió
  let renderedRounds = null; // las manos dibujadas, para animar la nueva o la corregida
  let shownLeader = null;    // el único que iba primero (o null), para festejar al que pasa al frente

  rows.addEventListener('click', event => {
    const row = event.target.closest('[data-index]');
    if (row) onRoundClick(Number(row.dataset.index));
  });

  function ensureColumns(count) {
    if (columns.length === count) return;
    columns.forEach(column => column.root.remove());
    columns = Array.from({ length: count }, (_, player) => {
      const root = template.content.firstElementChild.cloneNode(true);
      const column = { root };
      for (const element of root.querySelectorAll('[data-ref]')) column[element.dataset.ref] = element;
      column.nameButton.addEventListener('click', () => onNameClick(player));
      column.statsButton.addEventListener('click', () => onStatsClick(player));
      head.append(root);
      return column;
    });
    shownTotals = null; // columnas nuevas: los totales aparecen de una
  }

  function renderHead(state) {
    const scores = totals(state);
    const place = places(state);
    const dealing = isOver(state) ? null : dealer(state);
    const played = state.rounds.length > 0;
    targetLabel.innerHTML = `<small>a</small>${state.target}`;
    targetLabel.setAttribute('aria-label', `Partida a ${state.target} puntos`);

    columns.forEach((column, player) => {
      const { name, wins } = state.players[player];
      const score = scores[player];
      column.name.textContent = name;
      column.root.classList.toggle('leader', played && place[player] === 0);
      column.dealer.hidden = player !== dealing;
      column.place.textContent = played ? `${place[player] + 1}º` : '';
      column.wins.textContent = wins ? String(wins) : '';
      column.wins.title = wins === 1 ? '1 partida ganada' : `${wins} partidas ganadas`;
      column.progress.style.transform = `scaleX(${Math.min(1, score / state.target)})`;
      column.nameButton.setAttribute('aria-label', [
        name,
        `${score} puntos`,
        played ? `${place[player] + 1}º` : '',
        player === dealing ? 'mezcla' : '',
        wins ? column.wins.title : '',
        'Tocá para cambiar el nombre',
      ].filter(Boolean).join(', '));
      column.statsButton.setAttribute('aria-label', `Cómo le va a ${name}`);
      countUp(column.total, shownTotals?.[player] ?? score, score);
    });

    // al anotar una mano, si hay un primero nuevo (solo), su cabecera lo festeja
    const leaders = played ? place.flatMap((p, player) => (p === 0 ? [player] : [])) : [];
    const leader = leaders.length === 1 ? leaders[0] : null;
    const scored = shownTotals && state.rounds.length === (renderedRounds?.length ?? -1) + 1;
    if (scored && leader !== null && leader !== shownLeader) {
      restartAnimation(columns[leader].root, 'takes-lead');
    }
    shownLeader = leader;
    shownTotals = scores;
  }

  function renderRows(state) {
    const count = playerCount(state);
    const key = JSON.stringify([state.rounds, state.players.map(p => p.name), state.options.showRoundPoints]);
    if (key === renderedKey) return;
    renderedKey = key;

    const previous = renderedRounds;
    renderedRounds = state.rounds;
    const running = runningTotals(state);
    // la fila nueva entra animada; una corregida (si es una sola) late
    const added = previous && state.rounds.length === previous.length + 1;
    const changed = previous && previous.length === state.rounds.length
      ? state.rounds.flatMap((order, i) => (order !== previous[i] ? [i] : []))
      : [];

    rows.replaceChildren(...state.rounds.map((order, index) => {
      const row = document.createElement('button');
      row.className = 'round';
      row.dataset.index = index;
      if (added && index === state.rounds.length - 1) row.classList.add('new');
      if (changed.length === 1 && changed[0] === index) row.classList.add('changed');

      const number = document.createElement('span');
      number.className = 'round-num';
      number.textContent = index + 1;
      row.append(number);

      const before = running[index - 1] ?? new Array(count).fill(0);
      for (let player = 0; player < count; player++) {
        const place = order.indexOf(player);
        const cell = document.createElement('span');
        cell.className = 'cell';
        cell.dataset.place = place === 0 ? 'first' : place === count - 1 ? 'last' : place === 1 ? 'second' : 'mid';
        const points = document.createElement('span');
        points.className = 'cell-points';
        points.textContent = `+${running[index][player] - before[player]}`;
        const total = document.createElement('span');
        total.className = 'cell-total';
        total.textContent = running[index][player];
        cell.append(points, total);
        row.append(cell);
      }

      const summary = order.map((player, place) => `${place + 1}º ${state.players[player].name}`).join(', ');
      row.setAttribute('aria-label', `Mano ${index + 1}: ${summary}. Tocá para corregirla`);
      return row;
    }));

    // a la última fila: suave si entró una mano, de una al abrir la app
    if (added || previous === null) {
      body.scrollTo({ top: body.scrollHeight, behavior: added && !reducedMotion.matches ? 'smooth' : 'auto' });
    }
  }

  function render(state) {
    const count = playerCount(state);
    ensureColumns(count);
    board.parentElement.style.setProperty('--n', count); // la grilla la comparte la barra de carga
    board.dataset.count = count;
    board.classList.toggle('no-round-points', !state.options.showRoundPoints);
    renderHead(state);
    renderRows(state);

    empty.hidden = state.rounds.length > 0;
    const taps = count - 1 === 1 ? 'un toque' : `${count - 1} toques`;
    emptyText.textContent = `Al terminar cada mano, tocá abajo a los jugadores del primero al último: `
      + `con ${taps} alcanza. El último se completa solo`
      + (state.options.autoClose ? ' y la mano se anota sola.' : '.');
  }

  return { render };
}

// El número sube (o baja) rápido hasta el valor nuevo, y late si subió.
const counting = new WeakMap();

function countUp(element, from, to) {
  cancelAnimationFrame(counting.get(element));
  if (from === to || reducedMotion.matches) {
    element.textContent = to;
    return;
  }
  if (to > from) restartAnimation(element, 'bump');
  const start = performance.now();
  const step = now => {
    const t = Math.min(1, (now - start) / COUNT_UP_MS);
    const eased = 1 - (1 - t) ** 3;
    element.textContent = Math.round(from + (to - from) * eased);
    if (t < 1) counting.set(element, requestAnimationFrame(step));
  };
  counting.set(element, requestAnimationFrame(step));
}

export function restartAnimation(element, className) {
  element.classList.remove(className);
  void element.offsetWidth; // forzar reflow para que la animación arranque de nuevo
  element.classList.add(className);
}

// Cómo le va a un jugador: primeros, últimos, puesto promedio, racha y ganadas.
export function createPlayerStats() {
  const dialog = createDialog(document.getElementById('player-stats'));
  const title = document.getElementById('player-stats-title');
  const summary = document.getElementById('player-stats-summary');
  const list = document.getElementById('player-stats-list');
  document.getElementById('player-stats-close').addEventListener('click', () => dialog.close());

  return {
    open(state, player) {
      const stats = playerStats(state, player);
      const times = n => (n === 1 ? '1 vez' : `${n} veces`);
      title.textContent = state.players[player].name;
      summary.textContent = stats.rounds
        ? `${totals(state)[player]} puntos en ${stats.rounds === 1 ? '1 mano' : `${stats.rounds} manos`}`
        : 'Todavía no hay manos anotadas';
      const rows = [
        ['Salió 1º', times(stats.firsts)],
        ['Salió último', times(stats.lasts)],
        ['Puesto promedio', stats.averagePlace === null ? '—' : `${stats.averagePlace.toFixed(1).replace('.', ',')}º`],
        ['Mejor racha de 1º', stats.bestStreak === 1 ? '1 mano' : `${stats.bestStreak} manos`],
        ['Partidas ganadas', String(stats.wins)],
      ];
      list.replaceChildren(...rows.map(([label, value]) => {
        const row = document.createElement('div');
        const dt = document.createElement('dt');
        const dd = document.createElement('dd');
        dt.textContent = label;
        dd.textContent = value;
        row.append(dt, dd);
        return row;
      }));
      dialog.open({ focus: document.getElementById('player-stats-close') });
    },
  };
}
