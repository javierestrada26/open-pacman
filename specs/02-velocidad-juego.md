# SPEC 02 — Velocidad de Pacman y los fantasmas

> **Estado:** Approved
> **Depende de:** —
> **Fecha:** 2026-08-12
> **Objetivo:** Hacer que el movimiento de Pacman y los fantasmas sea cómodo y determinista, independiente de la frecuencia de refresco del monitor, fijando un timestep lógico de 60 Hz y ajustando las constantes de velocidad a valores estilo arcade clásico.

## Alcance

**Dentro:**

- Desacoplar el bucle de `requestAnimationFrame` de la lógica de `update()` usando un timestep fijo con acumulador (1/60 s por step lógico) en `src/js/main.js`.
- Ajustar `PACMAN_SPEED` y `GHOST_SPEED` en `src/js/game.js` a valores que, a 60 fps lógicos, den ~8 celdas/s para Pacman y ~5.6 celdas/s para los fantasmas (~75 % de la velocidad de Pacman).
- Garantizar comportamiento idéntico en monitores de 60, 120, 144 Hz y otros.

**Fuera de alcance (para futuras specs):**

- Modo *frightened* (fantasmas asustados y más lentos al comer un power pellet): no hay power pellets todavía; merece su propio spec.
- Velocidad por tipo de fantasma (Blinky más rápido, Clyde más lento, etc.): cambia el balance del juego.
- Cambios al rendering, al AI de los fantasmas, ni al modelo del laberinto.
- Persistencia de configuración de velocidad (no se guarda entre sesiones).

## Modelo de datos

No se introducen nuevas estructuras. Solo cambian valores y el manejo del tiempo.

```js
// src/js/game.js — velocidades en celdas/segundo (más legibles)
const STEP_HZ = 60;              // steps lógicos por segundo
const STEP_DT = 1000 / STEP_HZ;  // ms por step lógico (~16.67)
const PACMAN_SPEED = 8;          // celdas/s  -> ~0.1333 celdas/step
const GHOST_SPEED  = 5.6;        // celdas/s  -> ~0.0933 celdas/step
// Internamente se asigna pacman.speed = PACMAN_SPEED / STEP_HZ, etc.,
// de modo que movePacman/moveGhost no cambian.

// src/js/main.js — acumulador del bucle (estado del módulo, no de game)
let acc = 0;
let last = performance.now();
const MAX_ELAPSED = 200;   // cap anti-espiral (ms)
const MAX_STEPS_PER_TICK = 5;
```

Semántica conservada: `game.frame` sigue siendo un contador de steps lógicos (una unidad por `update()`, no por tick de RAF). `GHOST_RELEASE_DELAYS` sigue significando segundos reales a 60 fps lógicos (`180 → 3 s`, `420 → 7 s`, `720 → 12 s`).

## Plan de implementación

1. **`src/js/game.js` — redefinir velocidades en celdas/segundo.** Reemplazar las constantes actuales (`PACMAN_SPEED = 0.125`, `GHOST_SPEED = 0.1` en celdas/frame) por `STEP_HZ`, `STEP_DT`, `PACMAN_SPEED = 8`, `GHOST_SPEED = 5.6` (celdas/s). En `createGame()`, asignar `pacman.speed = PACMAN_SPEED / STEP_HZ` y `ghost.speed = GHOST_SPEED / STEP_HZ`. Exportar `STEP_HZ` y `STEP_DT` como globals (`window.STEP_HZ`, `window.STEP_DT`) para que `main.js` los consuma sin acoplar archivos. `movePacman`/`moveGhost` no se tocan. Test manual: el juego sigue corriendo en 60 Hz con la nueva velocidad, sin tocar `main.js`.
2. **`src/js/main.js` — timestep fijo con acumulador.** Reescribir `loop()`: calcular `now = performance.now()`, `elapsed = min(now - last, MAX_ELAPSED)`, `last = now`; acumular `acc += elapsed`; mientras `acc >= STEP_DT` (y contador de steps por tick `< MAX_STEPS_PER_TICK`): `update(game); frame++; acc -= STEP_DT;`. Llamar `draw(ctx, game, frame)` una vez por RAF, fuera del bucle de steps. En `startGame()` reiniciar `acc = 0; last = performance.now();` para no disparar un burst acumulado al arrancar. Test: en DevTools, limitar el RAF a 30/60/120 fps; el comportamiento no cambia.
3. **Ajuste fino de constantes.** Probar los valores objetivo (8 / 5.6 celdas/s) en el navegador y, si la sensación con teclado aún no es cómoda, tunear dentro de un rango acotado (Pacman: 6–8 celdas/s; fantasmas: 4.5–5.6 celdas/s). Dejar los valores finales como constantes con nombre al topo de `game.js` con un comentario corto con la velocidad en celdas/s. No hardcodear números en `movePacman`/`moveGhost`. Test: el juego es jugable con teclado sin sensación de "va demasiado rápido".

## Criterios de aceptación

- [ ] En un monitor de 120/144 Hz, Pacman recorre visualmente la misma cantidad de celdas por segundo que en un monitor de 60 Hz (verificado abriendo DevTools y limitando el RAF a 60 fps: el comportamiento no cambia).
- [ ] `PACMAN_SPEED` y `GHOST_SPEED` viven como constantes con nombre en `game.js`, expresadas en celdas/segundo, con sus derivadas por step calculadas a partir de `STEP_HZ`.
- [ ] `loop()` en `main.js` usa un acumulador `performance.now()` y un bucle `while (acc >= STEP_DT)` para `update()`; ya no llama a `update()` una vez por RAF de forma directa.
- [ ] `acc` y `last` se reinician al iniciar una partida nueva (`startGame()`).
- [ ] El `elapsed` entre ticks se acota (cap) para evitar una espiral de updates tras pestañear la pestaña.
- [ ] Los fantasmas (los 4) se mueven todos a la misma velocidad, ~75 % de la de Pacman (Pacman escapa en línea recta).
- [ ] No hay regresión: los dots se comen, el túnel envuelve, la liberación escalonada de la pen (`GHOST_RELEASE_DELAYS`) sigue funcionando y se mide en steps lógicos (no en frames de RAF).
- [ ] `game.frame` sigue siendo un contador de steps lógicos y `GHOST_RELEASE_DELAYS` siguen significando segundos reales a 60 fps lógicos (`180 → 3 s`, `420 → 7 s`, `720 → 12 s`).
- [ ] El juego se completa (ganar/perder) sin errores en la consola.

## Decisiones

- **Sí:** timestep fijo con acumulador (patrón "fix your timestep") en lugar de submuestreo con contador de frames. Más determinista y consistente en cualquier frecuencia de refresco.
- **Sí:** expressar las velocidades en celdas/segundo, no en celdas/frame. Legibilidad y desacoplamiento del framerate.
- **Sí:** mantener `GHOST_SPEED` único para los 4 fantasmas. Menor scope; el balance por tipo de fantasma queda para otro spec.
- **Sí:** exportar `STEP_HZ`/`STEP_DT` como globals de `game.js` a `main.js`, siguiendo el patrón del proyecto (comunicación por `window`, sin imports).
- **No:** velocidad por tipo de fantasma — fuera de scope.
- **No:** modo *frightened* con velocidad reducida — fuera de scope (no hay power pellets todavía).
- **No:** submuestrear con un contador "solo update cada N frames" — se degrada en monitores no divisores de 60.
- **No:** persistir la configuración de velocidad — no es necesaria.

## Riesgos

| Riesgo | Mitigación |
| --- | --- |
| Espiral de muerte tras pestañear la pestaña (ráfaga de updates al volver) | Acotar `elapsed` a `MAX_ELAPSED` (200 ms) y limitar los steps por tick a `MAX_STEPS_PER_TICK` (5). |
| `game.frame` se use asumiendo "un avance por RAF" en otro sitio | Hoy solo lo usa `GHOST_RELEASE_DELAYS` (medido en steps lógicos), cuya semántica coincide. Revisar el diff por si apareciera un nuevo uso. |
| Micro-temblor visual en 144 Hz (render a 144 fps, lógica a 60) | El render ya usa posiciones fraccionales (`x,y` float), por lo que no se requiere interpolación extra. Confirmar en prueba. |

## Lo que **NO** está en esta spec

- Modo *frightened* (fantasmas asustados y más lentos al comer power pellets).
- Velocidad por tipo de fantasma.
- Cambios al rendering, AI ni laberinto.
- Persistencia de configuración de velocidad.
- Ajuste de dificultad por nivel.

Cada uno, si se quiere, va en su propia spec.