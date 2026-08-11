# SPEC 01 — Fantasmas con personalidades distintas

> **Estado:** Implementado
> **Depende de:** —
> **Fecha:** 2026-08-11
> **Objetivo:** Los 4 fantasmas del juego persiguen a Pacman con personalidades diferentes (Blinky/Pinky/Inky/Clyde) y uno de ellos lo acecha agresivamente.

## Alcance

**Dentro:**

- `GHOST_STARTS` en `src/js/maze.js` se expande de 2 a 4 entradas con `kind` `blinky`, `pinky`, `inky`, `clyde`.
- `decideGhost` en `src/js/game.js` se reescribe para elegir dirección según la personalidad, usando distancia Manhattan al objetivo de cada fantasma.
- Liberación escalonada de la pen por temporizador (0 s, 3 s, 7 s, 12 s).
- `GHOST_COLORS` en `src/js/render.js` se usa completo (rojo/cyan/rosa/naranja) — ya está en ese orden, solo se pintan 4 en vez de 2.

**Fuera de alcance (para futuras specs):**

- Modo scatter/chase global (alternancia por temporizador hacia esquinas).
- Power pellets y modo asustado (fantasmas azules, comestibles, reversión libre).
- Animaciones de salida de la pen (rebote "listo").
- Ajuste de dificultad por nivel.

## Modelo de datos

```js
// src/js/maze.js — GHOST_STARTS pasa de 2 a 4 entradas.
const GHOST_STARTS = [
  { x: 13, y: 14, kind: 'blinky' }, // rojo
  { x: 14, y: 14, kind: 'pinky'  }, // cyan
  { x: 13, y: 13, kind: 'inky'   }, // rosa
  { x: 14, y: 13, kind: 'clyde'  }, // naranja
];

// src/js/game.js — cada ghost gana dos campos:
//   releaseAt: (frame absoluto en que sale de la pen)
//   inPen:     (true mientras no se haya liberado)
// Asignados en createGame() según el índice:
//   ghost[0] (blinky) -> frame + 0
//   ghost[1] (pinky)  -> frame + 180   (3s a 60fps)
//   ghost[2] (inky)   -> frame + 420   (7s)
//   ghost[3] (clyde)  -> frame + 720   (12s)
```

Sin nuevas estructuras de estado global; se reutiliza el `game` existente.

## Plan de implementación

1. **`src/js/maze.js`**: expandir `GHOST_STARTS` a 4 entradas con los `kind` listados arriba. Test manual: abrir `index.html`, sin errores en consola; el juego debe seguir jugable.
2. **`src/js/game.js` `createGame()`**: añadir a cada ghost `releaseAt` (frame absoluto = frame actual + demora) e `inPen: true`. Las demoras por índice: `[0, 180, 420, 720]`. Mantener jugabilidad.
3. **`src/js/game.js` `moveGhost()`**: si `g.inPen` y `frame >= g.releaseAt`, marcar `g.inPen = false`. Mientras `g.inPen`, el fantasma no usa `decideGhost` (permanece quieto o rebota verticalmente dentro de la pen). Al liberarse, avanza hacia la puerta (`y` disminuye) y luego opera normal. Test: los 4 salen escalonados.
4. **`src/js/game.js` `decideGhost()`**: reescribir como `switch (g.kind)`:
   - `blinky`: objetivo = `(round(P.x), round(P.y))`.
   - `pinky`: objetivo = `P + 4 * DIRS[P.dir]`.
   - `inky`: `pivot = P + 2 * DIRS[P.dir]`; objetivo = `2 * pivot - blinkyPos` (tomar `game.ghosts[0]`).
   - `clyde`: si `manhattan(g, P) > 8` objetivo = `P`; si no, objetivo = `(1, 29)` (esquina inferior izquierda).
   En todos los casos, elegir entre `choices` la dirección que minimiza la distancia Manhattan desde la celda destino al objetivo. Test manual: cada fantasma se comporta distinto.
5. **`src/js/game.js` `resetPositions()`**: reiniciar `inPen`, `releaseAt` (con demora reducida a 0 tras la primera muerte para no esperar otro ciclo completo) y posiciones. Test: tras perder una vida, los 4 vuelven a la pen.
6. **`src/js/render.js`**: confirmar que `GHOST_COLORS` es `['#ff0000','#00ffff','#ffb8ff','#ffb852']` (ya lo es) y que `draw` itera sobre los 4. Sin cambios de código salvo que falte.
7. Verificación final jugando: Blinky acosa, Pinky corta paso, Inky esquivo, Clyde errático, liberación escalonada visible.

## Criterios de aceptación

- [ ] Se ven 4 fantasmas con colores rojo, cyan, rosa y naranja.
- [ ] Blinky (rojo) reduce monótonamente su distancia Manhattan a Pacman cuando hay camino.
- [ ] Pinky (cyan) apunta a la celda 4 posiciones por delante de Pacman en su dirección actual.
- [ ] Inky (rosa) calcula su objetivo usando la posición actual de Blinky.
- [ ] Clyde (naranja) persigue a Pacman si su distancia Manhattan > 8; si ≤ 8, se dirige a la esquina `(1, 29)`.
- [ ] Blinky sale de la pen a los 0 s, Pinky a los 3 s, Inky a los 7 s, Clyde a los 12 s.
- [ ] Ningún fantasma invierte su dirección excepto en callejón sin salida.
- [ ] Todos los fantasmas se mueven a `GHOST_SPEED` (0.1 celdas/frame); ninguno más rápido.
- [ ] Tras perder una vida, `resetPositions` devuelve los 4 a la pen y rearranca los temporizadores.
- [ ] El juego se completa (ganar/perder) sin errores en la consola.

## Decisiones

- **Sí:** 4 personalidades del Pac-Man original (Blinky/Pinky/Inky/Clyde). Es el modelo probado y autodocumenta el `kind`.
- **No:** modo scatter/chase global. Merece su propia spec por introducir temporizador global y esquinas asignadas.
- **No:** power pellets / modo asustado. Introduce reversión libre, estado `frightened`, puntuación y sprites azules; va en otra spec.
- **Sí:** siempre en modo chase. Suficiente para diferenciar las 4 personalidades.
- **Sí:** liberación escalonada por tiempo (0/3/7/12 s a 60 fps). Evita que el jugador se vea rodeado al iniciar.
- **Sí:** Pinky apunta a +4 celdas en `DIRS[P.dir]` (valor clásico).
- **Sí:** Inky objetivo = `2 * (P + 2 * DIRS[P.dir]) - Blinky` (fórmula clásica).
- **Sí:** Clyde umbral 8, esquina inferior izquierda `(1, 29)`.
- **Sí:** los 4 a la misma velocidad; la dificultad proviene de la personalidad, no de `GHOST_SPEED`.
- **Sí:** `kind` con nombres `blinky`/`pinky`/`inky`/`clyde`.
- **Sí:** colores rojo/cyan/rosa/naranja (orden ya presente en `GHOST_COLORS`).
- **No:** reversión libre de dirección. Solo se permite en modo frightened (fuera de scope).

## Riesgos

| Riesgo | Mitigación |
| --- | --- |
| Inky depende de la posición de Blinky; si Blinky sigue en la pen, el cálculo de objetivo es raro | Aceptable: ambos salen en orden, y tras la primera liberación el cálculo es correcto. No se afecta la jugabilidad. |
| Sin modo scatter, los 4 acosan sin respiro y podrían acorralar a Pacman | El túnel y las 3 vidas existentes cumplen el papel de válvula de escape. Si fuera necesario, se regula en la spec de scatter. |
| Pacman quieto: `P.dir` puede no reflejar intención si `nextDir` está pendiente | Se usa `P.dir` (dirección efectiva), no `nextDir`, consistente con el modelo actual. |

## Lo que **NO** está en esta spec

- Modo scatter/chase global (alternancia hacia esquinas).
- Power pellets, modo asustado, fantasmas comestibles.
- Reversión libre de dirección.
- Dificultad configurable o ajuste por nivel.
- Nuevos efectos visuales o sonoros.

Cada uno, si se quiere, va en su propia spec.