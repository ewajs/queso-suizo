# Queso Suizo

Anotador del juego de cartas Queso Suizo. Sitio estático en `site/` (HTML + CSS + ES
modules, sin build ni framework), publicado en GitHub Pages por
`.github/workflows/pages.yml` en https://ezequielwajs.com/queso-suizo/. El README es para
quien lo usa (presentación y manual); lo de desarrollo está acá.

Salió de un fork del anotador de truco del mismo autor, que vive en el mismo dominio: por
eso la clave de localStorage y la caché del service worker son propias.

La idea de la app: mínimo input, máxima magia. Al terminar la mano se tocan los jugadores
en el orden en que salieron (todos menos el último) y se anota sola; puntos, acumulado,
quién mezcla, los intercambios de cartas y el ganador salen de ahí.

- Texto de la UI en español rioplatense (voseo: "Tocá", "Mantené"). Los comentarios del
  código también van en español.
- Arquitectura: evento → `dispatch(action)` (main.js) → `reduce(state, action)` (game.js)
  → guardar + `render(state)` de cada vista. Las vistas no modifican el estado.
- `game.js`, `storage.js`, `share.js` y `resolveMode()` (view/appearance.js) no tocan el
  DOM: mantenerlos así, se testean con `npm test` (Node, `node:test`).
- Cambios en la forma del estado: validar en `isValidGame()` y subir `VERSION`
  (storage.js). Todavía no migramos: lo guardado con otra versión o inválido se
  descarta (salvo las opciones, que se completan solas). `STORAGE_KEY` es
  `queso-suizo-v1` y no se cambia (el script de index.html que pone el tema antes de
  pintar la lee también).
- Botones que disparan una acción del juego: `data-action` + su `case` en `actionFor()`.
- Diálogos y hojas: siempre con `createDialog()` (view/dialog.js), nada de manejar
  Escape o el foco a mano.
- Colores: solo variables de `:root` en styles.css (así funcionan los temas). Cada tema
  (`data-palette`: queso, el de por defecto, argento, pano, madera y noche) define
  `--felt`, `--panel`, `--ink`, `--muted`, `--accent*`, `--sun*` (quién mezcla y el chip)
  y `--pica*` (un segundo realce); su variante oscura (`data-mode="dark"`) redefine
  `--felt`, `--panel`, `--ink`, `--muted` y `--pica*`. El de por defecto vale también en
  `:root` y en el bloque `prefers-color-scheme` (antes de que corra el JS). `--danger`
  (borrar, reiniciar) es rojo en todos los temas. Texto con contraste AA.
- Probar: `npm test`. Local: `npm start`.
- Agregar solo lo que la necesidad pida: nada de dependencias, herramientas, capas o
  abstracciones "por si acaso". Preferir código simple y robusto. No hay tests en el
  navegador y la única dependencia es Playwright, de desarrollo y solo para las capturas
  (ver abajo): no sumar más sin que se pidan.

## Cómo está armado

```
site/                   lo que se publica en GitHub Pages, tal cual
  index.html            todo el markup (la cabecera de un jugador es un <template>)
  css/styles.css
  sw.js                 service worker: primero la red, sin conexión usa la última copia
  manifest.webmanifest  datos para instalarla como app
  icon.svg, *.png       el ícono (los PNG salen del SVG; el de 512 es maskable)
  js/
    main.js             arranque: estado, dispatch(), timer de anotar la mano y conexión de las vistas
    game.js             reglas: estado, puntos, quién mezcla, intercambios y reduce(state, action)
    storage.js          guardar/cargar en localStorage (valida; si algo no sirve, de cero)
    share.js            partida ⇄ link (#a=40&j1=Ana&g1=2&…&mezcla=1&manos=0123.3102)
    device.js           vibración y wake lock
    view/               una vista por archivo: dialog (abrir/cerrar, pila), scoreboard
                        (el tablero), ranking (carga de la mano y corrección de una vieja),
                        hand (chip y quién mezcla la primera), toast (aviso de la mano
                        anotada), settings, setup (armar la partida), winner, share,
                        help, install, appearance (tema y modo)
tests/                  node:test: reglas, guardado, links, tema e invariantes con
                        acciones al azar
scripts/capturas.mjs    capturas de referencia (ver abajo)
docs/capturas/          capturas: de referencia (iphone/, samsung/) y de cada PR (prs/<n>/)
```

El flujo es siempre el mismo:

```
evento ──▶ dispatch(action) ──▶ reduce(state, action) ──▶ nuevo estado ──▶ guardar + render
```

- El estado es un objeto plano (`createInitialState()` en `game.js`), la única fuente de
  verdad. `reduce()` es pura: devuelve un estado nuevo, o el mismo si no cambia nada.
- De cada mano solo se guarda el orden en que terminaron (`rounds`); puntos, totales,
  quién mezcla, intercambios y ganadas salen de ahí. Por eso corregir una mano vieja
  recalcula todo solo: no guardar nada que se pueda calcular.
- Las vistas dibujan con `render(state)` y avisan con `dispatch()`.
- En el HTML, los botones con `data-action` disparan una acción directo (`actionFor()` en
  `main.js`); el resto tiene un `id` y lo maneja su vista.

### Agregar una feature

1. **Estado**: el campo en `createInitialState()`, su validación en `isValidGame()` y
   subir `VERSION` (salvo opciones, ver arriba). Si va en el link, también en share.js.
2. **Regla**: un `case` en `reduce()` y su test. Sumar la acción a `randomAction()` en
   `tests/invariants.test.js`.
3. **UI**: un botón con `data-action` o un listener que llame a `dispatch()`, y dibujarlo
   en el `render(state)` de la vista.
4. **Opción**: on/off alcanza con la clave en `options` y un
   `<input type="checkbox" data-option="nombre">`; con varios valores, sumarla a
   `OPTION_CHOICES` y usar botones `data-choice` + `data-value`.

### Publicación

`pages.yml` corre `npm test` en cada PR (sin `npm install`: los tests no tienen
dependencias) y en cada push a `main` publica `site/`. En el repo: **Settings → Pages →
Source: GitHub Actions**, y en **Settings → Environments → github-pages** la rama `main`
tiene que poder deployar. El dominio propio del usuario ya cubre todos sus repos de Pages
(queda en `/queso-suizo/`): no hay que tocar DNS ni agregar un `CNAME`.

## Pull requests

Sucintos y al pie: el código lo mira quien revisa; el PR le dice qué mirar. Nada de
repetir el diff ni contar el proceso. Secciones:

- **Qué cambia**: 2 a 5 viñetas, contado desde el uso.
- **Qué mirar**: dónde está lo importante o lo delicado (archivo y función) y las
  decisiones discutibles.
- **Probado**: qué se probó (tests nuevos; a mano en el navegador, en qué tamaños y
  modos) y qué **no** (por ejemplo, un iPhone de verdad).
- **Capturas**: solo si se tocó algo visible de forma significativa o se sacaron capturas
  para validar. Van commiteadas en `docs/capturas/prs/<número>/` y se enlazan con su URL
  de raw.githubusercontent.com (con el hash del commit, así no se rompen).

## Capturas

`npm run capturas` saca las de referencia en `docs/capturas/iphone/` (iPhone 15, 393×852)
y `docs/capturas/samsung/` (Galaxy S24, 360×780): muestran la intención del diseño, con
una partida normal, no los casos extremos. Las usa el README. Las escenas están
declaradas en `SCENES` (`scripts/capturas.mjs`): cada una arma su partida con `reduce()`,
la deja guardada bajo `queso-suizo-v1` antes de abrir la página y, si hace falta, toca
algo (los selectores están juntos en `SELECTORS`). Para sumar una, agregala ahí.

```sh
npm install                         # una vez: instala playwright (dependencia de desarrollo)
npx playwright install chromium     # una vez, si no hay un Chromium de Playwright
npm run capturas                    # todas
npm run capturas -- tablero chip    # algunas
npm run capturas -- --out docs/capturas/prs/23 carga   # para un PR
```

- Si un cambio toca lo que se ve en ellas, se vuelven a sacar en el mismo PR.
- Los casos extremos (pantallas chicas, nombres largos, de a 5 con límite alto) son para
  validar y van solo en la carpeta del PR.
- En el entorno de Claude Code en la nube, si npm no llega al registro, Playwright y
  Chromium ya están instalados: `mkdir -p node_modules && ln -sfn /opt/node22/lib/node_modules/playwright node_modules/playwright`.
  El entorno necesita `fonts.googleapis.com` y `fonts.gstatic.com` en los dominios
  permitidos; como su proxy re-firma HTTPS y Chromium no confía en él, el script pide las
  fuentes desde Node (`HTTPS_PROXY`). Si las capturas salen con Georgia y la fuente del
  sistema, no cargaron las fuentes: no subirlas así.
