// Chip de la mano que se juega, y el selector de quién mezcla la primera.
//
// El chip dice el número de mano, quién mezcla y, si está la opción, quién le da cartas a
// quién (sale de cómo terminó la anterior):
//   Mano 5 · Mezcla Caro
//   Caro → Ana  su mejor carta  ↩ la que quiera
// En la primera mano no hay intercambios: "8 cartas a cada uno", y tocarlo abre el
// selector de quién mezcla, con "Sortear". En un desempate cambia de color.

import {
  handNumber, dealer, exchanges, isTiebreak, isOver, CARDS_PER_PLAYER, exchangeText,
} from '../game.js';
import { createDialog } from './dialog.js';
import { restartAnimation } from './scoreboard.js';

const ARROW = '<svg class="swap-arrow" viewBox="0 0 24 24" aria-hidden="true"><path d="M4 12h15m-5-5 5 5-5 5"/></svg>';
const BACK = '<svg class="swap-back-icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M9 14 4 9l5-5"/><path d="M4 9h10.5a5.5 5.5 0 0 1 0 11H11"/></svg>';

export function createHandChip({ dispatch }) {
  const chip = document.getElementById('hand-chip');
  const title = document.getElementById('hand-title');
  const detail = document.getElementById('hand-detail');
  const picker = createDealerPicker({ dispatch });
  let current = null;
  let shownKey = null;

  chip.addEventListener('click', () => {
    if (current && current.rounds.length === 0) picker.open(current);
  });

  function render(state) {
    current = state;
    picker.render(state);
    chip.hidden = isOver(state);
    if (chip.hidden) return;

    const number = handNumber(state);
    const dealerName = state.players[dealer(state)].name;
    const tiebreak = isTiebreak(state);
    const first = state.rounds.length === 0;
    const swaps = state.options.showExchanges ? exchanges(state) : [];

    title.innerHTML = '';
    title.append(`Mano ${number} · Mezcla `, bold(dealerName));
    if (tiebreak) title.insertAdjacentHTML('beforeend', ' <span class="hand-tag">Desempate</span>');

    if (swaps.length) {
      detail.replaceChildren(...swaps.map(swap => swapLine(state, swap)));
      // con nombres largos no entra todo en un renglón: primero se va "↩ la que quiera"
      chip.classList.remove('compact');
      const overflows = () => [...detail.querySelectorAll('.swap, .swap b')]
        .some(element => element.scrollWidth > element.clientWidth);
      if (!chip.hidden && overflows()) chip.classList.add('compact');
    } else {
      detail.textContent = `${CARDS_PER_PLAYER} cartas a cada uno${first ? ' · tocá para elegir quién mezcla' : ''}`;
    }

    chip.classList.toggle('tiebreak', tiebreak);
    chip.classList.toggle('pickable', first);
    chip.setAttribute('aria-disabled', String(!first));
    chip.setAttribute('aria-label', [
      `Mano ${number}${tiebreak ? ', desempate' : ''}. Mezcla ${dealerName}`,
      ...swaps.map(swap => `${exchangeText(state, swap)}, y le devuelve la que quiera`),
      swaps.length ? '' : `${CARDS_PER_PLAYER} cartas a cada uno`,
      first ? 'Tocá para elegir quién mezcla' : '',
    ].filter(Boolean).join('. '));

    // late cuando cambia la mano o quién mezcla
    const key = `${number}-${dealerName}-${tiebreak}`;
    if (shownKey !== null && key !== shownKey) restartAnimation(chip, 'pop');
    shownKey = key;
  }

  return { render };
}

function bold(text) {
  const element = document.createElement('b');
  element.textContent = text;
  return element;
}

// "Caro → Ana  su mejor carta  ↩ la que quiera"
function swapLine(state, { from, to, card }) {
  const line = document.createElement('span');
  line.className = 'swap';
  const names = document.createElement('span');
  names.className = 'swap-names';
  names.append(bold(state.players[from].name));
  names.insertAdjacentHTML('beforeend', ARROW);
  names.append(bold(state.players[to].name));
  const what = document.createElement('span');
  what.className = 'swap-card';
  what.textContent = card === 1 ? 'su mejor carta' : 'su 2ª mejor';
  const back = document.createElement('span');
  back.className = 'swap-back';
  back.innerHTML = BACK;
  back.append('la que quiera');
  line.append(names, what, back);
  return line;
}

// Quién mezcla la primera mano: tocar un nombre, o "Sortear", que da unas vueltas por la
// mesa y se frena en uno al azar.
function createDealerPicker({ dispatch }) {
  const dialog = createDialog(document.getElementById('dealer-picker'));
  const list = document.getElementById('dealer-picker-list');
  const draw = document.getElementById('dealer-picker-draw');
  let state = null;
  let drawing = false;

  function update() {
    if (!state || !dialog.isOpen()) return;
    const chosen = state.firstDealer;
    if (list.children.length !== state.players.length) {
      list.replaceChildren(...state.players.map((_, player) => {
        const row = document.createElement('button');
        row.className = 'rank-row';
        row.setAttribute('role', 'radio');
        row.dataset.player = player;
        row.innerHTML = `<span class="rank-badge">${DECK}</span><span class="rank-row-name"></span>`;
        return row;
      }));
    }
    [...list.children].forEach((row, player) => {
      row.querySelector('.rank-row-name').textContent = state.players[player].name;
      row.setAttribute('aria-checked', String(player === chosen));
      row.dataset.state = player === chosen ? 'set' : 'open';
    });
  }

  list.addEventListener('click', event => {
    const row = event.target.closest('[data-player]');
    if (row && !drawing) dispatch({ type: 'setFirstDealer', player: Number(row.dataset.player) });
  });

  // Unas vueltas por la mesa, cada vez más lentas, y se frena en el elegido.
  draw.addEventListener('click', () => {
    if (drawing || !state) return;
    const count = state.players.length;
    const pick = Math.floor(Math.random() * count);
    const steps = count * 2 + ((pick - state.firstDealer + count) % count);
    const rows = [...list.children];
    drawing = true;
    draw.disabled = true;
    let step = 0;
    const tick = () => {
      const at = (state.firstDealer + step) % count;
      rows.forEach((row, player) => row.classList.toggle('spin', player === at));
      if (step === steps) {
        rows.forEach(row => row.classList.remove('spin'));
        dispatch({ type: 'setFirstDealer', player: pick });
        restartAnimation(rows[pick], 'pop');
        drawing = false;
        draw.disabled = false;
        return;
      }
      step += 1;
      setTimeout(tick, 50 + 220 * (step / steps) ** 2);
    };
    tick();
  });
  document.getElementById('dealer-picker-close').addEventListener('click', () => dialog.close());

  return {
    open(next) {
      state = next;
      dialog.open({ focus: false });
      update();
    },
    render(next) {
      state = next;
      update();
    },
  };
}

const DECK = '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="8" y="3" width="12" height="16" rx="2"/><path d="M5 7v12a2 2 0 0 0 2 2h9"/></svg>';
