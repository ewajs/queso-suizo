// Armar la partida: "¿Quiénes juegan?". Los nombres en el orden de la mesa (de 2 a 5),
// hasta cuántos puntos y quién mezcla primero. Se abre solo la primera vez, desde
// Ajustes y desde el cartel de ganador (cualquier botón con data-open="setup").
//
// Trabaja sobre un borrador: nada cambia hasta "¡A jugar!", que arma la partida de una
// (siempre una partida nueva). Viene cargado con los jugadores de la última, así que
// alcanza con un toque.

import {
  DEFAULT_NAMES, MIN_PLAYERS, MAX_PLAYERS, MAX_NAME_LENGTH, TARGET_PER_PLAYER, TARGET_STEP,
  MIN_TARGET, MAX_TARGET, defaultTarget, isOver, handNumber, swapsToArrange,
} from '../game.js';
import { createDialog } from './dialog.js';

const DRAW_STEPS_MS = [50, 55, 60, 70, 80, 95, 110, 130, 160, 200]; // el sorteo se frena

// Un mazo de cartas: el que mezcla
const DECK_SVG = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="8" y="3" width="12" height="16" rx="2"/><path d="M5 7v12a2 2 0 0 0 2 2h9"/></svg>';

export function createSetup({ dispatch }) {
  const element = document.getElementById('setup');
  const list = document.getElementById('setup-players');
  const addButton = document.getElementById('setup-add');
  const dealerText = document.getElementById('setup-dealer-name');
  const drawButton = document.getElementById('setup-draw');
  const targetValue = document.getElementById('setup-target');
  const targetMinus = document.getElementById('setup-target-minus');
  const targetPlus = document.getElementById('setup-target-plus');
  const targetAuto = document.getElementById('setup-target-auto');
  const warning = document.getElementById('setup-warning');
  const playButton = document.getElementById('setup-play');
  const dialog = createDialog(element);

  let current = null; // último estado renderizado
  // El borrador: cada jugador con su input y de qué lugar viene (null si es nuevo)
  let rows = [];
  let target = { auto: true, value: 0 };
  let dealer = 0;
  let drawTimer = null;

  // ---- Abrir: el borrador sale de la partida de ahora ----

  function open() {
    stopDraw();
    rows = current.players.map((player, i) => newRow(player.name, i));
    target = { auto: current.targetAuto, value: current.target };
    dealer = current.firstDealer;
    // en una partida terminada (o empezada), mezcla primero el que mezclaría la próxima
    if (current.rounds.length) dealer = current.rounds.at(-1).at(-1);
    renderList();
    const playing = current.rounds.length > 0 && !isOver(current);
    warning.hidden = !playing;
    warning.textContent = playing
      ? `Arranca una partida nueva: la de ahora (mano ${handNumber(current)}) se pierde.`
      : '';
    dialog.open({ focus: playButton });
  }

  // El nombre de cada uno queda de sugerencia (placeholder): vacío al jugar, vale ese. Los
  // nombres por defecto ("Ana") se muestran solo como sugerencia, así escribir los
  // reemplaza directo.
  function newRow(name, from) {
    if (from === null) return { from, placeholder: freeName(), value: '' };
    return { from, placeholder: name, value: name === DEFAULT_NAMES[from] ? '' : name };
  }

  // El primer nombre por defecto que no está usando nadie
  function freeName() {
    const used = rows.map(nameOf);
    return DEFAULT_NAMES.find(name => !used.includes(name)) ?? DEFAULT_NAMES[0];
  }

  const nameOf = row => row.value.trim().slice(0, MAX_NAME_LENGTH) || row.placeholder;

  // ---- La lista ----

  function renderList() {
    list.replaceChildren(...rows.map((row, i) => {
      const item = document.createElement('li');
      item.className = 'setup-player';
      item.style.setProperty('--i', i);
      item.innerHTML = `
        <button class="setup-deal" aria-pressed="false">${DECK_SVG}</button>
        <input maxlength="${MAX_NAME_LENGTH}" autocomplete="off" autocapitalize="words" enterkeyhint="next">
        <button class="setup-remove" aria-label="Quitar">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18"/></svg>
        </button>`;
      const [deal, input, remove] = item.children;
      input.value = row.value;
      input.placeholder = row.placeholder;
      input.setAttribute('aria-label', `Jugador ${i + 1}`);
      input.addEventListener('input', () => {
        row.value = input.value;
        renderDealer();
      });
      input.addEventListener('keydown', event => {
        if (event.key !== 'Enter') return;
        const next = list.children[i + 1]?.querySelector('input');
        if (next) next.focus();
        else input.blur();
      });
      deal.addEventListener('click', () => {
        stopDraw();
        dealer = i;
        renderDealer();
      });
      remove.hidden = rows.length <= MIN_PLAYERS;
      remove.addEventListener('click', () => removeRow(i));
      return item;
    }));
    addButton.hidden = rows.length >= MAX_PLAYERS;
    renderDealer();
    renderTarget();
  }

  function renderDealer() {
    [...list.children].forEach((item, i) => {
      const deal = item.querySelector('.setup-deal');
      deal.setAttribute('aria-pressed', String(i === dealer));
      deal.setAttribute('aria-label', `Que mezcle ${nameOf(rows[i])}`);
      item.querySelector('.setup-remove').setAttribute('aria-label', `Quitar a ${nameOf(rows[i])}`);
    });
    dealerText.textContent = nameOf(rows[dealer]);
  }

  function removeRow(index) {
    stopDraw();
    rows.splice(index, 1);
    if (dealer > index || dealer === rows.length) dealer = Math.max(0, dealer - 1);
    renderList();
    // el foco no se pierde: al que quedó en ese lugar (o al último)
    const next = list.children[Math.min(index, rows.length - 1)];
    next.querySelector('.setup-remove:not([hidden])')?.focus();
  }

  addButton.addEventListener('click', () => {
    if (rows.length >= MAX_PLAYERS) return;
    stopDraw();
    rows.push(newRow('', null));
    renderList();
    const input = list.lastElementChild.querySelector('input');
    input.focus();
    input.closest('li').classList.add('added');
  });

  // ---- Sortear quién mezcla: la marca salta de uno a otro y se frena ----

  drawButton.addEventListener('click', () => {
    stopDraw();
    const winner = Math.floor(Math.random() * rows.length);
    // tantos saltos como hagan falta para terminar en `winner`
    const steps = DRAW_STEPS_MS.length;
    let position = (winner - steps % rows.length + rows.length * steps) % rows.length;
    let step = 0;
    list.classList.add('drawing');
    const hop = () => {
      position = (position + 1) % rows.length;
      dealer = position;
      renderDealer();
      if (step === steps - 1) {
        drawTimer = null;
        list.classList.remove('drawing');
        list.children[dealer].classList.remove('drawn');
        void list.offsetWidth; // para que la animación arranque de nuevo
        list.children[dealer].classList.add('drawn');
        return;
      }
      drawTimer = setTimeout(hop, DRAW_STEPS_MS[step++]);
    };
    hop();
  });

  function stopDraw() {
    clearTimeout(drawTimer);
    drawTimer = null;
    list.classList.remove('drawing');
  }

  // ---- Hasta cuántos ----

  function renderTarget() {
    const count = rows.length;
    if (target.auto) target.value = defaultTarget(count);
    targetValue.textContent = target.value;
    targetMinus.disabled = target.value <= MIN_TARGET;
    targetPlus.disabled = target.value >= MAX_TARGET;
    targetAuto.setAttribute('aria-pressed', String(target.auto));
    targetAuto.textContent = target.auto ? `Auto · ${count}×${TARGET_PER_PLAYER}` : 'Volver a auto';
  }

  function stepTarget(delta) {
    const value = Math.min(MAX_TARGET, Math.max(MIN_TARGET, target.value + delta));
    target = { auto: false, value };
    renderTarget();
  }

  targetMinus.addEventListener('click', () => stepTarget(-TARGET_STEP));
  targetPlus.addEventListener('click', () => stepTarget(TARGET_STEP));
  targetAuto.addEventListener('click', () => {
    target = { auto: true, value: 0 };
    renderTarget();
  });

  // ---- ¡A jugar! ----

  playButton.addEventListener('click', () => {
    stopDraw();
    const names = rows.map(nameOf);
    // cada uno a su lugar sin perder sus ganadas; después, los nombres (y la cantidad)
    swapsToArrange(rows.map(row => row.from), current.players.length)
      .forEach(([a, b]) => dispatch({ type: 'swapPlayers', a, b }));
    dispatch({ type: 'setPlayers', names });
    dispatch({ type: 'newGame' });
    dispatch({ type: 'setTarget', target: target.auto ? null : target.value });
    dispatch({ type: 'setFirstDealer', player: dealer });
    dialog.close();
  });

  document.getElementById('setup-cancel').addEventListener('click', () => {
    stopDraw();
    dialog.close();
  });

  // Los botones "Armar otra partida" (Ajustes) y "Cambiar jugadores" (ganador)
  document.addEventListener('click', event => {
    if (event.target.closest('[data-open="setup"]')) open();
  });

  function render(state) {
    current = state;
  }

  return { render, open };
}
