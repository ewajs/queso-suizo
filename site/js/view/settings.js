// Hoja de ajustes con dos pestañas: "Partida" (jugadores, límite, desempate y reinicios)
// y "Opciones" (cómo se ve y se comporta la app). Todo se maneja acá, con dispatch().

import {
  isFresh, swapsToArrange, DEFAULT_NAMES, MIN_PLAYERS, MAX_PLAYERS, MAX_NAME_LENGTH,
  TARGET_PER_PLAYER, TARGET_STEP, MIN_TARGET, MAX_TARGET, OPTION_CHOICES,
} from '../game.js';
import { SUPPORTS } from '../device.js';
import { createDialog } from './dialog.js';

const SLIDE_MS = 320; // duración de la animación de apertura (ver .sheet en CSS)
const CONFIRM_MS = 3000;
const DRAG_CLOSE_PX = 80;      // arrastrar la cabecera más que esto cierra la hoja
const DRAG_CLOSE_SPEED = 0.5;  // o soltarla rápido (px/ms), aunque sea un tirón corto

// Condiciones de data-requires: la opción queda deshabilitada si devuelve false.
const REQUIREMENTS = {
  autoClose: state => state.options.autoClose,
};

const PLAYERS_HELP = 'Las flechas los cambian de lugar en la mesa (los puntos van con ellos).';

// `onSetup`: abre el armado de la partida (jugadores, límite, quién mezcla).
export function createSettings({ dispatch, onSetup = () => {} }) {
  const sheet = document.getElementById('settings');
  const playerList = document.getElementById('settings-players');
  const addPlayer = document.getElementById('settings-add-player');
  const playersHelp = document.getElementById('players-help');
  const targetValue = document.getElementById('settings-target');
  const targetMinus = document.getElementById('settings-target-minus');
  const targetPlus = document.getElementById('settings-target-plus');
  const targetAuto = document.getElementById('settings-target-auto');
  const optionToggles = sheet.querySelectorAll('[data-option]');
  const requireNotes = sheet.querySelectorAll('[data-note-for]');
  let current = null; // último estado renderizado

  // ---- Pestañas ----

  const tabList = sheet.querySelector('[role="tablist"]');
  const tabs = [...tabList.querySelectorAll('[role="tab"]')];

  // Muestra la pestaña `name` ('game' u 'options'). Se recuerda mientras la app está abierta.
  function showTab(name) {
    tabList.dataset.active = name;
    tabs.forEach(tab => {
      const selected = tab.dataset.tab === name;
      tab.setAttribute('aria-selected', String(selected));
      tab.tabIndex = selected ? 0 : -1;
      document.getElementById(tab.getAttribute('aria-controls')).inert = !selected;
    });
  }

  tabs.forEach(tab => tab.addEventListener('click', () => showTab(tab.dataset.tab)));
  tabList.addEventListener('keydown', event => {
    if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
    const next = tabs[(tabs.indexOf(document.activeElement) + 1) % tabs.length];
    showTab(next.dataset.tab);
    next.focus();
  });
  showTab('game');

  // ---- Abrir y cerrar ----

  // Escape cierra la hoja como "Listo" (el fondo tiene su propio listener, abajo)
  const dialog = createDialog(sheet, { onDismiss: () => close(), dismissOnBackdrop: false });

  // Con `player` (tocaron su nombre en el tablero) abre en Partida con ese nombre listo
  // para editar; si no, en la última pestaña usada.
  function open(player) {
    dialog.open({ focus: false });
    if (player === undefined) return;
    showTab('game');
    setTimeout(() => {
      const input = playerList.children[player]?.querySelector('input');
      input?.focus();
      input?.select();
    }, SLIDE_MS);
  }

  function close() {
    dialog.close();
    disarm();
    confirmReset.cancel();
    confirmClearWins.cancel();
  }

  document.getElementById('open-settings').addEventListener('click', () => open());
  document.getElementById('close-settings').addEventListener('click', close);
  document.getElementById('settings-backdrop').addEventListener('click', close);
  // "Armar otra partida" (data-open="setup") abre el armado, que va arriba de todo
  document.getElementById('settings-setup').addEventListener('click', close);
  dragToClose(sheet.querySelector('.sheet'), document.getElementById('settings-drag'), close);

  // ---- Jugadores ----

  // Una fila por jugador: su lugar, el nombre (se edita en el lugar), subir, bajar y quitar
  function buildPlayers(count) {
    playerList.replaceChildren(...Array.from({ length: count }, (_, player) => {
      const item = document.createElement('li');
      item.className = 'player-row';
      item.innerHTML = `
        <span class="player-seat" aria-hidden="true">${player + 1}</span>
        <input maxlength="${MAX_NAME_LENGTH}" autocomplete="off" autocapitalize="words" enterkeyhint="done">
        <button class="row-btn" data-move="-1"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 19V5m-6 6 6-6 6 6"/></svg></button>
        <button class="row-btn" data-move="1"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 5v14m-6-6 6 6 6-6"/></svg></button>
        <button class="row-btn row-remove"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18"/></svg></button>`;
      const input = item.querySelector('input');
      input.addEventListener('input', () => dispatch({ type: 'renamePlayer', player, name: input.value }));
      input.addEventListener('blur', () => render(current)); // mostrar el nombre final
      input.addEventListener('keydown', event => {
        if (event.key === 'Enter') input.blur();
      });
      item.querySelectorAll('[data-move]').forEach(button => button.addEventListener('click', () => {
        dispatch({ type: 'swapPlayers', a: player, b: player + Number(button.dataset.move) });
        // el foco sigue al jugador que se movió (si llegó a una punta, al otro botón)
        const moved = playerList.children[player + Number(button.dataset.move)];
        const same = moved.querySelector(`[data-move="${button.dataset.move}"]`);
        (same.disabled ? moved.querySelector('[data-move]:not(:disabled)') : same)?.focus();
      }));
      item.querySelector('.row-remove').addEventListener('click', event => {
        armOrRun(event.currentTarget, `Tocá de nuevo para quitar a ${current.players[player].name}: la partida empieza de nuevo.`, () => {
          const from = current.players.map((_, i) => i).filter(i => i !== player);
          arrange(from, from.map(i => current.players[i].name));
        });
      });
      return item;
    }));
  }

  // Deja a cada uno en su lugar sin que pierdan sus ganadas (ver swapsToArrange)
  function arrange(from, names) {
    swapsToArrange(from, current.players.length).forEach(([a, b]) => dispatch({ type: 'swapPlayers', a, b }));
    dispatch({ type: 'setPlayers', names });
  }

  addPlayer.addEventListener('click', () => {
    armOrRun(addPlayer, 'Tocá de nuevo para sumar a alguien: la partida empieza de nuevo.', () => {
      const names = current.players.map(player => player.name);
      const name = DEFAULT_NAMES.find(n => !names.includes(n)) ?? DEFAULT_NAMES[0];
      dispatch({ type: 'setPlayers', names: [...names, name] });
      const input = playerList.lastElementChild?.querySelector('input');
      input?.focus();
      input?.select();
    });
  });

  // Agregar o quitar a alguien con la partida empezada la arranca de nuevo: primero se
  // avisa y hay que tocar otra vez (dentro de CONFIRM_MS).
  let armed = null; // { button, timer }

  function armOrRun(button, message, run) {
    if (isFresh(current) || armed?.button === button) {
      disarm();
      run();
      return;
    }
    disarm();
    button.classList.add('armed');
    playersHelp.textContent = message;
    playersHelp.classList.add('warn');
    armed = { button, timer: setTimeout(disarm, CONFIRM_MS) };
  }

  function disarm() {
    if (!armed) return;
    clearTimeout(armed.timer);
    armed.button.classList.remove('armed');
    armed = null;
    playersHelp.textContent = PLAYERS_HELP;
    playersHelp.classList.remove('warn');
  }

  function renderPlayers(state) {
    const count = state.players.length;
    if (playerList.children.length !== count) {
      disarm();
      buildPlayers(count);
    }
    [...playerList.children].forEach((item, player) => {
      const { name } = state.players[player];
      const input = item.querySelector('input');
      // no pisar lo que se está escribiendo
      if (document.activeElement !== input) input.value = name;
      input.setAttribute('aria-label', `Nombre del jugador ${player + 1}`);
      const [up, down, remove] = item.querySelectorAll('button');
      up.disabled = player === 0;
      down.disabled = player === count - 1;
      up.setAttribute('aria-label', `Subir a ${name}`);
      down.setAttribute('aria-label', `Bajar a ${name}`);
      remove.setAttribute('aria-label', `Quitar a ${name}`);
      remove.hidden = count <= MIN_PLAYERS;
    });
    addPlayer.hidden = count >= MAX_PLAYERS;
    if (!armed) playersHelp.textContent = PLAYERS_HELP;
  }

  // ---- Límite ----

  targetMinus.addEventListener('click', () => dispatch({ type: 'setTarget', target: current.target - TARGET_STEP }));
  targetPlus.addEventListener('click', () => dispatch({ type: 'setTarget', target: current.target + TARGET_STEP }));
  targetAuto.addEventListener('click', () => dispatch({ type: 'setTarget', target: null }));

  function renderTarget(state) {
    targetValue.textContent = state.target;
    targetMinus.disabled = state.target <= MIN_TARGET;
    targetPlus.disabled = state.target >= MAX_TARGET;
    targetAuto.setAttribute('aria-pressed', String(state.targetAuto));
    targetAuto.textContent = state.targetAuto
      ? `Auto · ${state.players.length}×${TARGET_PER_PLAYER}`
      : 'Volver a auto';
  }

  // ---- Opciones ----

  // Lo que este navegador no puede hacer ni se muestra
  sheet.querySelectorAll('[data-feature]').forEach(label => {
    label.hidden = !SUPPORTS[label.dataset.feature];
  });
  const featureGroup = sheet.querySelector('[data-feature-group]');
  featureGroup.hidden = !featureGroup.querySelector('[data-feature]:not([hidden])');

  // Opciones con varios valores (tema, modo, segundos): data-choice + data-value
  const choiceButtons = sheet.querySelectorAll('[data-choice]');
  // data-value es texto: el valor de verdad es el de OPTION_CHOICES que se escribe igual
  const choiceValue = button => OPTION_CHOICES[button.dataset.choice]
    .find(value => String(value) === button.dataset.value);
  choiceButtons.forEach(button => button.addEventListener('click', () => {
    dispatch({ type: 'setOption', option: button.dataset.choice, value: choiceValue(button) });
  }));

  optionToggles.forEach(toggle => {
    toggle.addEventListener('change', () => {
      dispatch({ type: 'setOption', option: toggle.dataset.option, value: toggle.checked });
    });
  });

  // ---- Acciones destructivas: hay que tocar dos veces ----

  // Reiniciar deja la partida en cero y abre el armado, por si cambian los jugadores
  const confirmReset = confirmTwice(document.getElementById('reset-game'), () => {
    dispatch({ type: 'newGame' });
    close();
    onSetup();
  });
  const confirmClearWins = confirmTwice(document.getElementById('clear-wins'), () => {
    dispatch({ type: 'clearWins' });
  });

  // ---- Render ----

  function render(state) {
    current = state;
    renderPlayers(state);
    renderTarget(state);

    document.getElementById('reset-game').disabled = isFresh(state);
    document.getElementById('clear-wins').disabled = state.players.every(player => player.wins === 0);

    optionToggles.forEach(toggle => {
      toggle.checked = Boolean(state.options[toggle.dataset.option]);
      const { requires } = toggle.dataset;
      toggle.disabled = Boolean(requires) && !REQUIREMENTS[requires](state);
    });

    choiceButtons.forEach(button => {
      const selected = state.options[button.dataset.choice] === choiceValue(button);
      button.setAttribute('aria-checked', String(selected));
      const { requires } = button.dataset;
      button.disabled = Boolean(requires) && !REQUIREMENTS[requires](state);
    });

    requireNotes.forEach(note => {
      const toggle = sheet.querySelector(`[data-option="${note.dataset.noteFor}"]`);
      note.hidden = !toggle.disabled;
    });
  }

  return { render, open };
}

// El primer toque pide confirmación; el segundo (dentro de CONFIRM_MS) ejecuta.
function confirmTwice(button, onConfirm) {
  const label = button.textContent;
  let timer = null;

  function cancel() {
    clearTimeout(timer);
    timer = null;
    button.classList.remove('armed');
    button.textContent = label;
  }

  button.addEventListener('click', () => {
    if (timer) {
      cancel();
      onConfirm();
      return;
    }
    button.classList.add('armed');
    button.textContent = 'Tocá de nuevo para confirmar';
    timer = setTimeout(cancel, CONFIRM_MS);
  });

  return { cancel };
}

// Arrastrar `handle` hacia abajo mueve `panel` con el dedo; al soltar lejos (o rápido)
// se cierra, y si no vuelve a su lugar.
function dragToClose(panel, handle, onClose) {
  let start = null; // { y, time } al apoyar el dedo

  handle.addEventListener('pointerdown', event => {
    if (event.target.closest('button')) return; // "Listo" sigue funcionando como botón
    start = { y: event.clientY, time: event.timeStamp };
    handle.setPointerCapture(event.pointerId);
    panel.classList.add('dragging');
  });

  handle.addEventListener('pointermove', event => {
    if (!start) return;
    const distance = Math.max(0, event.clientY - start.y);
    panel.style.transform = `translateY(${distance}px)`;
  });

  function release(event) {
    if (!start) return;
    const distance = event.clientY - start.y;
    const speed = distance / Math.max(1, event.timeStamp - start.time);
    start = null;
    panel.classList.remove('dragging');
    panel.style.transform = ''; // la transición del CSS la termina de cerrar o la devuelve
    if (distance > DRAG_CLOSE_PX || (distance > 20 && speed > DRAG_CLOSE_SPEED)) onClose();
  }

  handle.addEventListener('pointerup', release);
  handle.addEventListener('pointercancel', release);
}
