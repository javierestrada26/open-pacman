# SPEC 03 — Power Pellets y modo powered

> **Estado:** Approved
> **Depende de:** —
> **Fecha:** 2026-08-12
> **Objetivo:** Añadir 4 Power Pellets al laberinto que, al ser comidos, habilitan a Pacman para comer fantasmas asustados durante 7 segundos.

## Alcance

**Dentro:**

- Nuevo valor de celda `4` (Power Pellet) en el modelo de grilla, con su parser en `src/js/maze.js` (char `'o'`).
- 4 Power Pellets en `MAZE_STR` colocados en las esquinas interiores `(1,3)`, `(26,3)`, `(1,23)`, `(26,23)`, reemplazando un dot existente y respetando la simetría vertical del laberinto.
- Estado `powered` en `src/js/game.js`: temporizador de 420 frames (7 s a 60 Hz lógicos), contador de cadena de fantasmas comidos y reinicio al comer otro Power Pellet.
- Modo "asustado" de los fantasmas: color azul, inversión de dirección al iniciar, IA que huye de Pacman, y parpadeo azul/blanco los últimos 2 s.
- Comer un fantasma asustado lo devuelve a la pen y reinicia su liberación; cadena de puntaje `200 / 400 / 800 / 1600`.
- Cancelar el modo `powered` al perder una vida (`resetPositions`).
- `dotsRemaining` cuenta celdas `2` y `4` juntas (comer cualquier consumible vacía el nivel).
- Render en `src/js/render.js`: Power Pellets más grandes que los dots, fantasmas asustados con su coloración y parpadeo.

**Fuera de alcance (para futuras specs):**

- Frutas / bonus de puntaje.
- Ajuste de dificultad por nivel o acortamiento del tiempo de power por nivel.
- Persistencia de puntaje máximo (high scores).
- Efectos de sonido.
- Modo scatter/chase global (alternancia hacia esquinas).

## Modelo de datos

Nueva celda y campos en el estado del juego. Sin nueva estructuras de persistencia.

```js
// src/js/maze.js — parser añade un caso nuevo:
//   'o' power pellet (4)
function parseTile( ch ) {
  if ( ch === '#' ) return 1;
  if ( ch === '.' ) return 2;
  if ( ch === 'o' ) return 4;
  if ( ch === '-' ) return 3;
  return 0;
}
// MAZE_STR: las filas 3 y 23 se modifican para incluir 'o' en cols 1 y 26
// (reemplazando el '.' que ya hay ahí, sin romper la simetría).

// src/js/game.js — createGame() añade a la raíz del estado:
//   poweredTimer: 0,    // frames restantes de modo powered (0 = inactivo)
//   poweredChain: 0,    // fantasmas comidos en la cadena del power actual
// Y por cada ghost:
//   g.frightened = false; // ¿está en modo asustado ahora?
//   g.eaten = false;      // ¿fue comido y debe volver a la pen?
//
// dotsRemaining ahora se inicializa contando celdas 2 y 4.
```

Constantes nuevas en `src/js/game.js`:

```js
const POWER_DURATION     = 420;   // 7 s a 60 Hz lógicos
const POWER_WARN         = 120;   // últimos 2 s parpadean
const GHOST_EATEN_SCORE  = [ 200, 400, 800, 1600 ];
const POWER_PELLET_SCORE = 50;
```

## Plan de implementación

1. **`src/js/maze.js`**: añadir `if ( ch === 'o' ) return 4;` en `parseTile` y reemplazar con `'o'` los chars en `(1,3)`, `(26,3)`, `(1,23)`, `(26,23)` de `MAZE_STR` (mismas filas ya simétricas). Test manual: abrir `index.html`, sin errores en consola; los 4 puntos grandes aparecen en las esquinas; el laberinto sigue simétrico.
2. **`src/js/game.js` `createGame()`**: añadir `poweredTimer: 0`, `poweredChain: 0` a la raíz del estado y, por fantasma, `frightened: false`, `eaten: false`. cambiar el conteo inicial de `dotsRemaining` para sumar celdas `2` y `4`. El juego sigue funcionando sin comer pellets todavía — los pellets solo se dibujan pero no tienen efecto. Test: la partida arranca y se juega igual que antes.
3. **`src/js/game.js` `movePacman()`**: al comer una celda `4`, cambiarla a `0`, sumar `POWER_PELLET_SCORE`, `game.dotsRemaining--`, reiniciar `game.poweredTimer = POWER_DURATION` y `game.poweredChain = 0`, marcar todos los fantasmas `g.frightened = true` e invertir su `dir` con `OPPOSITE[g.dir]` (respetando la alineación por celda). Test: comer un pellet vuelve los fantasmas azules (al render) e invierte su dirección inicial.
4. **`src/js/game.js` `update()`**: decrementar `game.poweredTimer` cada step lógico (si `> 0`); al llegar a 0, poner `g.frightened = false` en todos los fantasmas y resetear `game.poweredChain = 0`. Test: tras 7 s los fantasmas vuelven a su color y IA normal aunque nadie los haya comido.
5. **`src/js/game.js` `decideGhost()`**: cuando `g.frightened`, la IA elige entre `choices` la dirección que **maximice** la distancia Manhattan a Pacman (en vez de minimizarla); no aplica las personalidades de `ghostTarget`. Test manual: los fantasmas huyen de Pacman durante el power.
6. **`src/js/game.js` colisión en `update()`**: si `collides(pacman, g)` y `g.frightened`, marcar `g.eaten = true`, sumar `GHOST_EATEN_SCORE[game.poweredChain % 4]`, `game.poweredChain++`, y reubicar al fantasma en `GHOST_STARTS[i]` con `inPen = true`, `leaving = false`, `releaseAt = game.frame`, `frightened = false`, `eaten = false` (mismo patrón que `resetPositions` aplica por fantasma). Si no está asustado, se mantiene la pérdida de vida actual. Test: comer un fantasma da 200 la primera vez, 400 la segunda, etc. en la misma cadena.
7. **`src/js/game.js` `resetPositions()`**: al perder una vida, apagar `game.poweredTimer = 0`, `game.poweredChain = 0` y `g.frightened = false`, `g.eaten = false` en todos los fantasmas. Test: perder una vida durante el power cancela el modo asustado.
8. **`src/js/render.js`**: dibujar celdas `4` como círculos grandes (radio ~6) — opcionalmente una `drawPowerPellets` aparte o dentro de `drawDots`. En `drawGhost`, si `g.frightened`, usar color azul (`#2121ff`), salvo en los últimos `POWER_WARN` frames del temporizador, donde parpadea entre azul y blanco (`#ffffff`) alternando por frame. `draw` necesita leer `game.poweredTimer` para el parpadeo; si `render.js` no lo recibe ya, pasarlo. Test: los pellets son visualmente más grandes que los dots; los fantasmas azules y el parpadeo final son visibles.

## Criterios de aceptación

- [ ] `maze.js` acepta el char `o` como celda `4` y `MAZE` contiene exactamente 4 celdas `4` en `(1,3)`, `(26,3)`, `(1,23)`, `(26,23)`.
- [ ] Al abrir `index.html` se ven 4 pellets grandes diferenciados del dot común, en las 4 esquinas interiores, sin errores en consola.
- [ ] El laberinto sigue siendo simétrico respecto al eje vertical entre columnas 13 y 14.
- [ ] Comer un Power Pellet vuelve los 4 fantasmas asustados (azules al render) e invierte su dirección inicial.
- [ ] Durante el modo powered, Pacman puede comer un fantasma asustado: suma 200 el primero, 400 el segundo, 800 el tercero y 1600 el cuarto en la misma cadena.
- [ ] Un fantasma comido reaparece en su celda de inicio de la pen y sale de nuevo (reinicia su temporizador de liberación).
- [ ] Tras 420 frames lógicos (7 s), los fantasmas vuelven a su color y IA normal aunque nadie los haya comido.
- [ ] En los últimos 120 frames lógicos (2 s) los fantasmas asustados parpadean entre azul y blanco.
- [ ] Comer un segundo Power Pellet antes de que termine reinicia `poweredTimer` a 420 frames y `poweredChain` a 0.
- [ ] Perder una vida cancela el modo powered: fantasmas vuelven a color normal y la cadena se reinicia.
- [ ] `dotsRemaining` se decrementa al comer tanto celdas `2` como `4`; el nivel se gana al vaciar todos los consumibles.
- [ ] El juego se completa (ganar/perder) sin errores en la consola.

## Decisiones

- **Sí:** celda `4` para Power Pellet. Sigue la secuencia existente `0/1/2/3` y deja hueco para tipos futuros.
- **Sí:** 4 Power Pellets en `(1,3)`, `(26,3)`, `(1,23)`, `(26,23)`. Emula el arcade original y respeta la simetría vertical del laberinto.
- **Sí:** 7 segundos (420 frames a 60 Hz lógicos). Cercano al nivel 1 del arcade y consistente con la unidad de `game.frame` definida en SPEC 02.
- **Sí:** IA asustada = maximizar distancia Manhattan a Pacman. Simple, legible y fiel al comportamiento "huye" del arcade.
- **Sí:** cadena 200/400/800/1600, reiniciada por cada Power Pellet comido. Replica el arcade.
- **Sí:** comer un Power Pellet reinicia el temporizador (no acumula tiempo). Mismo comportamiento del arcade.
- **Sí:** parpadeo azul/blanco durante los últimos 2 s. Aviso visual clásico y barato; sin meter HUD extra.
- **Sí:** el fantasma comido vuelve a la pen y sale de nuevo usando la liberación escalonada existente (`GHOST_RELEASE_DELAYS` / `releaseAt`).
- **Sí:** cancelar el modo powered al perder una vida. Evita estados raros de IA tras `resetPositions`.
- **Sí:** `dotsRemaining` cuenta celdas `2` y `4`. En el arcade vaciar todo (dots + pellets) gana el nivel; fewer casos especiales.
- **Sí:** 50 puntos por Power Pellet comido (además del efecto). Valor del arcade.
- **No:** barra/temporizador en el HUD. El parpadeo ya avisa; menos ruido visual.
- **No:** persistencia de puntaje. Va en otra spec.
- **No:** frutas bonus, sonido, escalado por nivel, modo scatter. Cada uno requiere su propia spec.

## Riesgos

| Riesgo                                                                                                      | Mitigación                                                                                                                                                   |
| ----------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| La inversión de dirección al iniciar el modo asustado puede romper la alineación por celda de `moveGhost`.  | Aplicar la inversión solo cuando el fantasma esté alineado (mismo patrón que `decideGhost`); usar `OPPOSITE[g.dir]`.                                          |
| Un fantasma comido cuya `releaseAt` ya pasó podría quedar encerrado para siempre.                          | Reiniciar `releaseAt = game.frame` en el reset por fantasma (igual que `resetPositions`), para que la liberación escalonada rearranque.                       |
| `dotsRemaining` contar mal celdas `4` puede impedir/saltar el fin de nivel.                                 | Inicializar contando `2` y `4`; decrementar en `movePacman` tanto al comer `2` como `4`; verificar que la cuenta coincide con el total de consumibles inicial. |
| Pasar `game.poweredTimer` a `render.js` podría romper la firma actual de `draw(ctx, game, frame)`.          | Ya recibe `game` completo; leer `game.poweredTimer` ahí sin cambiar la firma.                                                                                 |

## Lo que **NO** está en esta spec

- Frutas / bonus de puntaje.
- High scores / persistencia.
- Sonido.
- Variación del tiempo de power por nivel (escala de dificultad).
- Modo scatter/chase global.
- Más tipos de tile especiales.

Cada uno, si se quiere, va en su propia spec.