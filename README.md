# Queso Suizo

El anotador del Queso Suizo, en el celular apoyado en la mesa. Termina la mano, tocás
quién salió primero, segundo, tercero… y listo: se anota sola. Los puntos, el acumulado,
quién mezcla, quién le da cartas a quién y quién gana, de eso se encarga el anotador.

**[Abrir el anotador](https://ezequielwajs.com/queso-suizo/)** · [Manual](#manual)

<!--
  Capturas: tabla de 4 columnas con las de docs/capturas/iphone/ (las saca
  `npm run capturas`, ver CLAUDE.md), como en el anotador de truco:
  | <img src="docs/capturas/iphone/tablero.png" width="180" alt="…"> | … |
  | Una partida de a 4 | … |
-->

- **Mínimo esfuerzo**: un toque por jugador, del primero al anteúltimo. El último ya se
  sabe, y la mano se anota sola.
- **Tablero claro**: una columna por jugador, con los puntos de cada mano, el acumulado,
  quién va primero y cuánto le falta a cada uno.
- **Sabe las reglas**: quién mezcla, qué carta le da cada uno a quién, el límite según
  cuántos juegan y el desempate.
- **Se corrige todo**: deshacer el último toque, volver a abrir la última mano o arreglar
  cualquier mano vieja; todo se recalcula solo.
- **Tuyo**: cinco temas, claro u oscuro, y lo que no uses se apaga.
- **Anda siempre**: se instala como app, funciona sin conexión, guarda la partida sola y
  se comparte con un link.

## Manual

1. [Empezar](#empezar)
2. [Cargar una mano](#cargar-una-mano)
3. [Los puntos](#los-puntos)
4. [Quién mezcla y los intercambios](#quién-mezcla-y-los-intercambios)
5. [Corregir y deshacer](#corregir-y-deshacer)
6. [El límite y el desempate](#el-límite-y-el-desempate)
7. [Compartir](#compartir)
8. [Opciones](#opciones)
9. [Tus datos](#tus-datos)

### Empezar

Abrí [ezequielwajs.com/queso-suizo](https://ezequielwajs.com/queso-suizo/) en el
celular. La primera vez te pregunta quiénes juegan: de 2 a 5, en el orden en que están
sentados alrededor de la mesa. Ahí también elegís hasta cuántos puntos se juega y quién
mezcla primero (o lo sorteás). Después se cambia en **Ajustes**.

Para tenerlo como app, con el ícono en la pantalla de inicio y sin la barra del
navegador:

- **Android (Chrome)**: tocá **Instalar** en el aviso que aparece, o en el menú del
  navegador, **Instalar app**.
- **iPhone (Safari)**: **Compartir → Agregar a inicio**.

### Cargar una mano

Abajo hay un botón por jugador. Cuando termina la mano, tocalos en el orden en que
quedaron: primero el que salió primero, después el segundo, y así. Con todos menos uno
tocados, el que falta queda último solo.

- Unos segundos después de completar la mano, **se anota sola**. Antes aparece un aviso
  arriba con lo que suma cada uno, para **anotarla ya** o **cancelar**; después, uno con
  la mano que viene, para **deshacer**.
- Si preferís no esperar, tocá **Anotar**.
- ¿Te equivocaste? Tocá de nuevo a un jugador ya marcado y se le saca el puesto (a él y a
  los que vinieron después). **Borrar** empieza la carga de cero.

### Los puntos

En cada mano, el primero suma tantos puntos como jugadores haya, el segundo uno menos, y
así hasta el último, que suma 1. De a 4: 4, 3, 2 y 1.

En el tablero cada jugador tiene su columna. Arriba, el total, en qué puesto va, sus
partidas ganadas y una barrita con cuánto le falta para el límite. Abajo, una fila por
mano con los puntos de esa mano y el acumulado.

### Quién mezcla y los intercambios

El chip de arriba dice qué mano se juega y quién mezcla: el que salió último en la mano
anterior. Antes de jugar, se cambian cartas, y el chip también lo dice:

- El último le da **su mejor carta** al primero, y el primero le devuelve la que quiera.
- De a 4 o más, el anteúltimo le da **su segunda mejor carta** al segundo, y el segundo
  le devuelve la que quiera.

Todos arrancan con 8 cartas. En la primera mano no hay intercambios; tocá el chip para
elegir quién mezcla o sortearlo.

### Corregir y deshacer

- **Deshacer** (arriba) va para atrás de a un paso: primero los toques de la mano que se
  está cargando; si no hay, vuelve a abrir la última mano anotada, cargada como estaba.
- **Tocá una mano en el tablero** para corregirla: la cargás de nuevo y **Guardar**.
  Totales, quién mezcla, intercambios y ganador se recalculan solos.

### El límite y el desempate

La partida termina cuando alguien llega al límite: por defecto, 10 puntos por jugador (40
de a 4, 50 de a 5). Se cambia en **Ajustes**, de a 5 puntos; si cambia la cantidad de
jugadores, el límite automático se ajusta solo.

Si al llegar al límite hay empate arriba, se juega otra mano hasta que se rompa (se puede
apagar en **Opciones**, y ganan los dos). El ganador suma una partida ganada, y con
**Revancha** se arranca otra con los mismos jugadores: mezcla primero el último de la que
terminó.

### Compartir

El botón de compartir (arriba) manda el link del anotador o **la partida como está**:
jugadores, ganadas, límite y todas las manos. Quien abre el link elige si la carga.

### Opciones

En **Ajustes → Opciones**:

- **La mano**: anotarla sola y cuánto esperar (3, 5, 8 o 12 segundos), y el aviso antes
  y después.
- **El tablero**: los puntos de cada mano además del acumulado, y quién le da cartas a
  quién.
- **El desempate**: seguir jugando si hay empate arriba al llegar al límite.
- **Tema** (Queso, Argento, Paño, Madera o Noche) y **modo** (Auto, que sigue al
  dispositivo, Claro u Oscuro).
- **Dispositivo**: vibrar al tocar (en celulares que vibran) y mantener la pantalla
  encendida. Solo aparece lo que el dispositivo permite.

### Tus datos

La partida y las opciones se guardan en el celular, en el navegador. No hay cuentas ni
servidor: nada sale del teléfono salvo que compartas un link.

---

¿Querés colaborar o ver cómo está hecho? Es un sitio estático, sin build: `npm start` lo
levanta y `npm test` corre los tests. Los detalles están en [CLAUDE.md](CLAUDE.md).
