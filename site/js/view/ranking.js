// Cargar cómo terminó la mano, y corregir una ya anotada.
//
// - La barra de abajo (createRankingBar): un botón por jugador, alineados con las columnas
//   del tablero. Se tocan del primero al último; tocar uno ya marcado lo saca a él y a los
//   que siguen (eso lo hace reduce). Con todos menos uno, el que falta queda último solo y
//   aparece "Anotar". Los botones usan data-action, así que los maneja main.js.
// - El editor de una mano vieja (createRoundEditor): el mismo mecanismo de toques sobre un
//   borrador, que recién "Guardar" despacha como editRound.

import {
  playerCount, fullRanking, pointsFor, handNumber, isOver, isTiebreak, completeOrder, toggleRank,
} from '../game.js';
import { createDialog } from './dialog.js';
import { restartAnimation } from './scoreboard.js';

export function createRankingBar() {
  const loader = document.getElementById('loader');
  const title = document.getElementById('loader-title');
  const hint = document.getElementById('loader-hint');
  const clear = document.getElementById('loader-clear');
  const close = document.getElementById('loader-close');
  const container = document.getElementById('rank-buttons');
  let buttons = [];
  let shownRanking = [];

  function ensureButtons(count) {
    if (buttons.length === count) return;
    buttons = Array.from({ length: count }, (_, player) => {
      const button = document.createElement('button');
      button.className = 'rank-button';
      button.dataset.action = 'rank';
      button.dataset.player = player;
      button.innerHTML = '<span class="rank-name"></span><span class="rank-place"></span>';
      return button;
    });
    container.replaceChildren(...buttons);
  }

  function render(state) {
    loader.hidden = isOver(state);
    if (loader.hidden) return;

    const count = playerCount(state);
    ensureButtons(count);
    const { ranking } = state;
    const order = fullRanking(state) ?? ranking;
    const complete = order.length === count;

    buttons.forEach((button, player) => {
      const { name } = state.players[player];
      const place = order.indexOf(player);
      const auto = place !== -1 && place >= ranking.length; // el último, completado solo
      button.dataset.state = place === -1 ? 'open' : auto ? 'auto' : 'set';
      button.dataset.place = place === 0 ? 'first' : '';
      button.querySelector('.rank-name').textContent = name;
      button.querySelector('.rank-place').textContent = place === -1 ? '' : `${place + 1}º · +${pointsFor(place, count)}`;
      button.setAttribute('aria-label', place === -1
        ? `${name}: sin puesto. Tocá para darle el ${ranking.length + 1}º`
        : auto
          ? `${name}: queda ${place + 1}º, último`
          : `${name}: ${place + 1}º, ${pointsFor(place, count)} puntos. Tocá para sacarlo`);
      const isNew = place !== -1 && shownRanking.indexOf(player) !== place;
      if (isNew) restartAnimation(button, 'pop');
    });
    shownRanking = order;

    const number = handNumber(state);
    // completa, el título se acorta: al lado va "Anotar"
    title.textContent = complete ? `Mano ${number} cargada`
      : isTiebreak(state) ? `Desempate: ¿cómo terminó la mano ${number}?`
        : `¿Cómo terminó la mano ${number}?`;
    if (complete) {
      const last = state.players[order.at(-1)].name;
      hint.textContent = `${last} queda último${state.options.autoClose ? ' · se anota sola' : ''}`;
    } else if (ranking.length === 0) {
      hint.textContent = count === 2 ? 'Tocá al que ganó' : 'Tocalos del primero al último';
    } else {
      hint.textContent = `Ahora, el ${ranking.length + 1}º`;
    }
    clear.classList.toggle('off', ranking.length === 0);
    clear.disabled = ranking.length === 0;
    close.hidden = !complete;
  }

  return { render };
}

// Corregir una mano anotada: los jugadores en una lista, cada uno con su puesto.
export function createRoundEditor({ dispatch }) {
  const dialog = createDialog(document.getElementById('round-editor'));
  const title = document.getElementById('round-editor-title');
  const hint = document.getElementById('round-editor-hint');
  const list = document.getElementById('round-editor-list');
  const save = document.getElementById('round-editor-save');
  let draft = null; // { index, ranking, names }

  function open(state, index) {
    const order = state.rounds[index];
    if (!order) return;
    draft = { index, ranking: order.slice(0, -1), names: state.players.map(player => player.name) };
    title.textContent = `Mano ${index + 1}`;
    update();
    dialog.open({ focus: save });
  }

  function update() {
    const count = draft.names.length;
    const order = completeOrder(draft.ranking, count) ?? draft.ranking;
    list.replaceChildren(...draft.names.map((name, player) => {
      const place = order.indexOf(player);
      const auto = place !== -1 && place >= draft.ranking.length;
      const row = document.createElement('button');
      row.className = 'rank-row';
      row.dataset.player = player;
      row.dataset.state = place === -1 ? 'open' : auto ? 'auto' : 'set';
      row.innerHTML = '<span class="rank-badge"></span><span class="rank-row-name"></span><span class="rank-row-points"></span>';
      row.querySelector('.rank-badge').textContent = place === -1 ? '' : `${place + 1}º`;
      row.querySelector('.rank-row-name').textContent = name;
      row.querySelector('.rank-row-points').textContent = place === -1 ? '' : `+${pointsFor(place, count)}`;
      row.setAttribute('aria-label', place === -1 ? `${name}: sin puesto` : `${name}: ${place + 1}º`);
      return row;
    }));
    const complete = order.length === count;
    hint.textContent = complete
      ? 'Tocá a uno para sacarlo a él y a los que siguen, y volvé a tocarlos en orden.'
      : `Tocá al ${draft.ranking.length + 1}º. El último se completa solo.`;
    save.disabled = !complete;
  }

  list.addEventListener('click', event => {
    const row = event.target.closest('[data-player]');
    if (!row) return;
    const ranking = toggleRank(draft.ranking, Number(row.dataset.player), draft.names.length);
    if (ranking === draft.ranking) return;
    draft.ranking = ranking;
    update();
  });

  save.addEventListener('click', () => {
    const order = completeOrder(draft.ranking, draft.names.length);
    if (order) dispatch({ type: 'editRound', index: draft.index, order });
    dialog.close();
  });
  document.getElementById('round-editor-cancel').addEventListener('click', () => dialog.close());

  return { open };
}
