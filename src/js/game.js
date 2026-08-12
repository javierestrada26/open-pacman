// game.js
// Estado y reglas. Depende de globals de maze.js: MAZE, TUNNEL_ROW,
// PACMAN_START, GHOST_STARTS.

const DIRS = {
  left: { x: -1, y: 0 },
  right: { x: 1, y: 0 },
  up: { x: 0, y: -1 },
  down: { x: 0, y: 1 },
};
const OPPOSITE = { left: 'right', right: 'left', up: 'down', down: 'up' };

// Frecuencia logica del juego (steps por segundo). Desacopla la velocidad
// del framerate del monitor: 60 Hz logicos, sin importar los RAF reales.
const STEP_HZ = 60;              // steps logicos por segundo
const STEP_DT = 1000 / STEP_HZ;  // ms por step logico (~16.67)

// Velocidades en celdas/segundo (mas legibles y desacopladas del framerate).
// A 60 Hz logicos: 7.5 celdas/s para Pacman y 5 celdas/s para los fantasmas
// (~67 % de la velocidad de Pacman). Elegidas como multiplos de 1/N con N
// entero (1/8 y 1/12 celdas/step) para preservar la alineacion por celda
// de la que depende movePacman/moveGhost.
const PACMAN_SPEED = 7.5;  // celdas/s -> 1/8  celdas/step
const GHOST_SPEED  = 5;    // celdas/s -> 1/12 celdas/step

// Crea una partida nueva. Copia MAZE (pristino) a game.grid para poder comer
// dots sin destruir el original, y reiniciar.
// Demoras de liberacion de la pen por indice de fantasma (en frames a 60fps).
//   [0] blinky -> 0 s | [1] pinky -> 3 s | [2] inky -> 7 s | [3] clyde -> 12 s
const GHOST_RELEASE_DELAYS = [ 0, 180, 420, 720 ];

// --- Power Pellet / modo powered -------------------------------------------
//   poweredTimer: frames restantes de modo powered (0 = inactivo)
//   poweredChain: fantasmas comidos en la cadena del power actual
const POWER_DURATION     = 420;   // 7 s a 60 Hz logicos
const POWER_WARN         = 120;   // ultimos 2 s parpadean
const GHOST_EATEN_SCORE  = [ 200, 400, 800, 1600 ];
const POWER_PELLET_SCORE = 50;

function createGame() {
  const grid = MAZE.map( ( row ) => row.slice() );
  // La celda de inicio de Pacman arranca sin dot.
  grid[ PACMAN_START.y ][ PACMAN_START.x ] = 0;

  let dots = 0;
  for ( const row of grid ) for ( const v of row ) if ( v === 2 || v === 4 ) dots++;

  const startFrame = 0;

  return {
    state: 'start',
    score: 0,
    lives: 3,
    dotsRemaining: dots,
    grid,
    frame: startFrame,
    poweredTimer: 0,
    poweredChain: 0,
    pacman: {
      x: PACMAN_START.x,
      y: PACMAN_START.y,
      dir: 'left',
      nextDir: null,
      speed: PACMAN_SPEED / STEP_HZ,
    },
    ghosts: GHOST_STARTS.map( ( g, i ) => ( {
      x: g.x,
      y: g.y,
      dir: 'up',
      speed: GHOST_SPEED / STEP_HZ,
      kind: g.kind,
      inPen: true,
      leaving: false,
      releaseAt: startFrame + GHOST_RELEASE_DELAYS[ i ],
      frightened: false,
      eaten: false,
    } ) ),
  };
}

function aligned( v ) {
  return Math.abs( v - Math.round( v ) ) < 1e-3;
}

// Una celda es muro para el actor dado?
//   pacman: bloqueado por pared (1) y puerta (3)
//   ghost:  bloqueado solo por pared (1)
function isWall( grid, x, y, actor ) {
  if ( y < 0 || y >= grid.length ) return true;
  if ( x < 0 || x >= grid[ 0 ].length ) return true;
  const v = grid[ y ][ x ];
  if ( v === 1 ) return true;
  if ( v === 3 && actor === 'pacman' ) return true;
  return false;
}

// Puede el actor avanzar desde (x,y) en la direccion dir?
function canMove( grid, x, y, dir, actor ) {
  const d = DIRS[ dir ];
  if ( !d ) return false;
  const tx = x + d.x;
  const ty = y + d.y;
  // Tunel: salir por un borde en la fila del tunel siempre es valido.
  if ( ty === TUNNEL_ROW && ( tx < 0 || tx >= grid[ 0 ].length ) ) return true;
  return !isWall( grid, tx, ty, actor );
}

function wrapTunnel( a, width ) {
  if ( Math.round( a.y ) === TUNNEL_ROW ) {
    if ( a.x < 0 ) a.x += width;
    else if ( a.x >= width ) a.x -= width;
  }
}

function movePacman( game ) {
  const p = game.pacman;
  const grid = game.grid;
  const width = grid[ 0 ].length;

  if ( aligned( p.x ) && aligned( p.y ) ) {
    p.x = Math.round( p.x );
    p.y = Math.round( p.y );

    // Aplicar giro pendiente si es posible.
    if ( p.nextDir && canMove( grid, p.x, p.y, p.nextDir, 'pacman' ) ) {
      p.dir = p.nextDir;
      p.nextDir = null;
    }
    // Comer dot.
    if ( grid[ p.y ][ p.x ] === 2 ) {
      grid[ p.y ][ p.x ] = 0;
      game.score += 10;
      game.dotsRemaining--;
    }
    // Comer Power Pellet: activa modo powered.
    if ( grid[ p.y ][ p.x ] === 4 ) {
      grid[ p.y ][ p.x ] = 0;
      game.score += POWER_PELLET_SCORE;
      game.dotsRemaining--;
      game.poweredTimer = POWER_DURATION;
      game.poweredChain = 0;
      // Asusta a todos los fantasmas e invierte la direccion de los que
      // estan libres (no en pen / saliendo) y alineados por celda.
      game.ghosts.forEach( ( g ) => {
        g.frightened = true;
        if ( g.inPen || g.leaving ) return;
        if ( aligned( g.x ) && aligned( g.y ) ) {
          g.x = Math.round( g.x );
          g.y = Math.round( g.y );
          g.dir = OPPOSITE[ g.dir ];
        }
      } );
    }
    // Si no puede seguir, se detiene en la celda.
    if ( !canMove( grid, p.x, p.y, p.dir, 'pacman' ) ) return;
  }

  const d = DIRS[ p.dir ];
  p.x += d.x * p.speed;
  p.y += d.y * p.speed;
  wrapTunnel( p, width );
}

// Distancia Manhattan entre dos puntos (coordenadas redondeadas).
function manhattan( a, b ) {
  return Math.abs( Math.round( a.x ) - Math.round( b.x ) ) +
         Math.abs( Math.round( a.y ) - Math.round( b.y ) );
}

// Objetivo de cada fantasma segun su personalidad (celda destino).
function ghostTarget( game, g ) {
  const p = game.pacman;
  const px = Math.round( p.x );
  const py = Math.round( p.y );
  const pdir = DIRS[ p.dir ] || DIRS.left;

  switch ( g.kind ) {
    case 'blinky':
      return { x: px, y: py };

    case 'pinky':
      return { x: px + 4 * pdir.x, y: py + 4 * pdir.y };

    case 'inky': {
      const pivot = { x: px + 2 * pdir.x, y: py + 2 * pdir.y };
      const blinky = game.ghosts[ 0 ];
      return {
        x: 2 * pivot.x - Math.round( blinky.x ),
        y: 2 * pivot.y - Math.round( blinky.y ),
      };
    }

    case 'clyde':
      // Lejano: persigue. Cerca: huye a la esquina inferior izquierda.
      if ( manhattan( g, p ) > 8 ) return { x: px, y: py };
      return { x: 1, y: 29 };

    default:
      return { x: px, y: py };
  }
}

function decideGhost( game, g ) {
  const grid = game.grid;
  // Asustado: huye de Pacman (maximiza la distancia Manhattan). No aplica
  // las personalidades de ghostTarget.
  let tx, ty;
  if ( g.frightened ) {
    tx = Math.round( game.pacman.x );
    ty = Math.round( game.pacman.y );
  } else {
    const target = ghostTarget( game, g );
    tx = Math.round( target.x );
    ty = Math.round( target.y );
  }

  const options = Object.keys( DIRS ).filter(
    ( dir ) => dir !== OPPOSITE[ g.dir ] && canMove( grid, g.x, g.y, dir, 'ghost' )
  );
  // Sin salida (callejon): permitir el giro de 180.
  const choices = options.length ? options : [ '' + OPPOSITE[ g.dir ] ];

  let best = choices[ 0 ];
  let bestDist = g.frightened ? -Infinity : Infinity;
  for ( const dir of choices ) {
    const d = DIRS[ dir ];
    const nx = g.x + d.x;
    const ny = g.y + d.y;
    const dist = Math.abs( nx - tx ) + Math.abs( ny - ty );
    if ( g.frightened ? dist > bestDist : dist < bestDist ) {
      bestDist = dist;
      best = dir;
    }
  }
  g.dir = best;
}

function moveGhost( game, g ) {
  const grid = game.grid;
  const width = grid[ 0 ].length;

  // --- Encierro en la pen: liberacion escalonada por temporizador.
  if ( g.inPen ) {
    if ( game.frame >= g.releaseAt ) {
      // Se libera: arranca la fase de salida hacia la puerta (y disminuye).
      g.inPen = false;
      g.leaving = true;
      g.dir = 'up';
    } else {
      // Encerrado: rebote vertical entre y=13 e y=15 dentro de la pen.
      if ( aligned( g.x ) && aligned( g.y ) ) {
        g.x = Math.round( g.x );
        g.y = Math.round( g.y );
        if ( g.y <= 13 ) g.dir = 'down';
        else if ( g.y >= 15 ) g.dir = 'up';
      }
      g.y += DIRS[ g.dir ].y * g.speed;
      return;
    }
  }

  // --- Salida de la pen: subida recta hasta alcanzar el corredor (y <= 11).
  //     Evita que decideGhost desvie al fantasma dentro de la estructura.
  if ( g.leaving ) {
    if ( aligned( g.y ) ) {
      g.y = Math.round( g.y );
      if ( g.y <= 11 ) {
        g.leaving = false; // Alcanzado el corredor: operacion normal.
      }
    }
    if ( g.leaving ) {
      g.y -= g.speed;
      return;
    }
  }

  // --- Operacion normal: decide + move.
  if ( aligned( g.x ) && aligned( g.y ) ) {
    g.x = Math.round( g.x );
    g.y = Math.round( g.y );
    decideGhost( game, g );
    if ( !canMove( grid, g.x, g.y, g.dir, 'ghost' ) ) return;
  }

  const d = DIRS[ g.dir ];
  g.x += d.x * g.speed;
  g.y += d.y * g.speed;
  wrapTunnel( g, width );
}

function resetPositions( game ) {
  const p = game.pacman;
  p.x = PACMAN_START.x;
  p.y = PACMAN_START.y;
  p.dir = 'left';
  p.nextDir = null;
  // Cancela el modo powered al perder una vida.
  game.poweredTimer = 0;
  game.poweredChain = 0;
  // Tras perder una vida: los 4 vuelven a la pen y rearrancan los
  // temporizadores con demora 0 (no esperan otro ciclo completo).
  game.ghosts.forEach( ( g, i ) => {
    g.x = GHOST_STARTS[ i ].x;
    g.y = GHOST_STARTS[ i ].y;
    g.dir = 'up';
    g.inPen = true;
    g.leaving = false;
    g.releaseAt = game.frame;
    g.frightened = false;
    g.eaten = false;
  } );
}

function collides( a, b ) {
  return Math.abs( a.x - b.x ) < 0.5 && Math.abs( a.y - b.y ) < 0.5;
}

function update( game ) {
  game.frame++;
  movePacman( game );
  game.ghosts.forEach( ( g ) => moveGhost( game, g ) );

  // --- Modo powered: contar temporizador y apagarlo al expirar.
  if ( game.poweredTimer > 0 ) {
    game.poweredTimer--;
    if ( game.poweredTimer <= 0 ) {
      game.poweredTimer = 0;
      game.poweredChain = 0;
      game.ghosts.forEach( ( g ) => { g.frightened = false; } );
    }
  }

  for ( const g of game.ghosts ) {
    if ( !collides( game.pacman, g ) ) continue;
    if ( g.frightened ) {
      // Come al fantasma asustado: puntaje encadenado y reubicacion a la pen.
      g.eaten = true;
      game.score += GHOST_EATEN_SCORE[ game.poweredChain % 4 ];
      game.poweredChain++;
      const idx = game.ghosts.indexOf( g );
      g.x = GHOST_STARTS[ idx ].x;
      g.y = GHOST_STARTS[ idx ].y;
      g.dir = 'up';
      g.inPen = true;
      g.leaving = false;
      g.releaseAt = game.frame;
      g.frightened = false;
      g.eaten = false;
    } else {
      game.lives--;
      if ( game.lives <= 0 ) {
        game.state = 'lost';
        return;
      }
      resetPositions( game );
      break;
    }
  }

  if ( game.dotsRemaining <= 0 ) game.state = 'won';
}

window.createGame = createGame;
window.update = update;
window.DIRS = DIRS;
window.STEP_HZ = STEP_HZ;
window.STEP_DT = STEP_DT;
window.POWER_WARN = POWER_WARN;
