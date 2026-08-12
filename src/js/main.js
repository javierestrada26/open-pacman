// main.js
// Bucle, teclado y pantallas. Usa createGame/update/draw (globals).

const canvas = document.getElementById( 'game' );
const ctx = canvas.getContext( '2d' );
const overlay = document.getElementById( 'overlay' );
const actionBtn = document.getElementById( 'action-btn' );

let game = createGame();
let frame = 0;

// Timestep fijo con acumulador: la logica avanza a 60 Hz constantes
// independientemente del RAF del monitor (60/120/144 Hz...).
let acc = 0;
let last = performance.now();
const MAX_ELAPSED = 200;        // cap anti-espiral (ms) al volver de un tab
const MAX_STEPS_PER_TICK = 5;   // tope de steps logicos por RAF

const KEY_DIR = {
  ArrowLeft: 'left',
  ArrowRight: 'right',
  ArrowUp: 'up',
  ArrowDown: 'down',
};

document.addEventListener( 'keydown', ( e ) => {
  const dir = KEY_DIR[ e.key ];
  if ( !dir ) return;
  e.preventDefault();
  if ( game.state === 'playing' ) game.pacman.nextDir = dir;
} );

function showOverlay( title, cls, btnLabel ) {
  overlay.innerHTML =
    '<h1' + ( cls ? ' class="' + cls + '"' : '' ) + '>' + title + '</h1>' +
    '<button id="action-btn">' + btnLabel + '</button>';
  overlay.classList.add( 'show' );
  document.getElementById( 'action-btn' ).addEventListener( 'click', startGame );
}

function startGame() {
  game = createGame();
  game.state = 'playing';
  // Reiniciar el acumulador para no disparar un burst de steps al arrancar.
  acc = 0;
  last = performance.now();
  overlay.classList.remove( 'show' );
}

if ( actionBtn ) actionBtn.addEventListener( 'click', startGame );

function loop() {
  const now = performance.now();
  const elapsed = Math.min( now - last, MAX_ELAPSED );
  last = now;

  if ( game.state === 'playing' ) {
    acc += elapsed;
    let steps = 0;
    while ( acc >= STEP_DT && steps < MAX_STEPS_PER_TICK ) {
      update( game );
      frame++;
      acc -= STEP_DT;
      steps++;
      if ( game.state !== 'playing' ) break;
    }
    if ( game.state === 'won' ) showOverlay( 'GANASTE', 'win', 'Reiniciar' );
    else if ( game.state === 'lost' ) showOverlay( 'PERDISTE', 'lose', 'Reiniciar' );
  }

  draw( ctx, game, frame );
  requestAnimationFrame( loop );
}

loop();
