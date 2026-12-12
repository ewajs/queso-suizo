// Aviso de anotar la mano sola. Va arriba, sobre el encabezado: lejos de la barra de
// carga, que es donde está el dedo. Tiene dos formas, cada una con un título y abajo el
// detalle (los textos salen de closeNotice() en game.js):
//   - countdown(): "Anotando la mano 7…" y cuánto suma cada uno, con cancelar y "ya", y
//     una barra abajo que se vacía
//   - done(): "Mano 7 anotada", con deshacer, un par de segundos (lo de la mano que
//     viene ya lo dice el chip)
// Solo muestra: cuándo aparece y qué hace cada botón lo decide main.js.

const DONE_MS = 2500; // cuánto queda a la vista el aviso de la mano anotada

export function createToast({ onNow, onCancel, onUndo }) {
  const toast = document.getElementById('toast');
  const title = document.getElementById('toast-title');
  const detail = document.getElementById('toast-detail');
  const bar = document.getElementById('toast-bar');
  const nowButton = document.getElementById('toast-now');
  const cancelButton = document.getElementById('toast-cancel');
  const undoButton = document.getElementById('toast-undo');
  let mode = null; // 'countdown', 'done' o null (oculto)
  let doneTimer = null;

  nowButton.addEventListener('click', onNow);
  // la cruz cancela la anotada pendiente, o cierra el aviso de la mano nueva
  cancelButton.addEventListener('click', () => (mode === 'done' ? hide() : onCancel()));
  undoButton.addEventListener('click', onUndo);

  function show(nextMode, notice) {
    clearTimeout(doneTimer);
    mode = nextMode;
    toast.dataset.mode = nextMode;
    title.textContent = notice.title;
    detail.textContent = notice.detail;
    nowButton.hidden = nextMode !== 'countdown';
    undoButton.hidden = nextMode !== 'done';
    cancelButton.setAttribute('aria-label', nextMode === 'done' ? 'Cerrar' : 'No anotarla todavía');
    if (toast.hidden) {
      toast.hidden = false;
      void toast.offsetWidth; // aplicar el estado inicial para que se vea la entrada
    }
    toast.classList.add('show');
  }

  function hide() {
    if (!mode) return;
    clearTimeout(doneTimer);
    mode = null;
    toast.classList.remove('show');
    toast.addEventListener('transitionend', () => {
      if (!mode) toast.hidden = true; // salvo que se haya vuelto a mostrar mientras salía
    }, { once: true });
  }

  return {
    // `notice`: { title, detail }. `deadline`: cuándo se anota (Date.now() de ese momento).
    countdown(notice, deadline) {
      show('countdown', notice);
      bar.animate([{ transform: 'scaleX(1)' }, { transform: 'scaleX(0)' }], {
        duration: Math.max(0, deadline - Date.now()),
        easing: 'linear',
        fill: 'forwards',
      });
    },

    done(notice) {
      show('done', notice);
      doneTimer = setTimeout(hide, DONE_MS);
    },

    hideCountdown() {
      if (mode === 'countdown') hide();
    },

    hideDone() {
      if (mode === 'done') hide();
    },
  };
}
