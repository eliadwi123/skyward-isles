// main.js — Skyward Isles, conducted: input, the flight loop, the cameras, the
// screens, a little synthesized engine, and the ?shot= staging the screenshots use.

import { createProgram } from './gl.js';
import { buildWorld, RINGS } from './world.js';
import { buildPlane, newFlight, stepFlight } from './plane.js';
import { renderScene, chaseCamera, cockpitCamera, titleCamera } from './render.js';
import { initHud, updateHud, drawDash, flash, setStatus } from './hud.js';
import { stageShot } from './shots.js';

const canvas = document.getElementById('gl');
const gl = canvas.getContext('webgl', { antialias: true });
if (!gl) throw new Error('WebGL is not available in this browser.');
const P = createProgram(gl);
const meshes = buildWorld(gl);
const planeMeshes = buildPlane(gl);
const els = initHud();

function resize() {
  const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
  canvas.width = Math.floor(window.innerWidth * dpr);
  canvas.height = Math.floor(window.innerHeight * dpr);
  els.dash.style.width = `${Math.min(760, window.innerWidth - 16)}px`;
}
window.addEventListener('resize', resize);
resize();

/* ---------------- input ---------------- */
const keys = new Set();
let mouseSteer = null;
window.addEventListener('keydown', (e) => {
  if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) e.preventDefault();
  keys.add(e.code);
  if (e.code === 'Enter') advance();
  if (e.code === 'KeyC' && state === 'play') view = view === 'cockpit' ? 'chase' : 'cockpit';
  if (e.code === 'KeyP' && state === 'play') paused = !paused;
});
window.addEventListener('keyup', (e) => keys.delete(e.code));
canvas.addEventListener('pointerdown', (e) => { mouseSteer = { x: e.clientX, y: e.clientY, roll: 0, pitch: 0 }; });
window.addEventListener('pointermove', (e) => {
  if (!mouseSteer) return;
  mouseSteer.roll = Math.max(-1, Math.min(1, (e.clientX - mouseSteer.x) / 130));
  mouseSteer.pitch = Math.max(-1, Math.min(1, (mouseSteer.y - e.clientY) / 130));
});
window.addEventListener('pointerup', () => { mouseSteer = null; });
canvas.addEventListener('click', () => { if (state !== 'play') advance(); });

function readInput() {
  const input = { throttle: 0, pitch: 0, roll: 0, rudder: 0 };
  if (keys.has('KeyW') || keys.has('ShiftLeft')) input.throttle += 1;
  if (keys.has('KeyS') || keys.has('ControlLeft')) input.throttle -= 1;
  if (keys.has('ArrowUp')) input.pitch += 1;     // arcade controls: up climbs, down dives
  if (keys.has('ArrowDown')) input.pitch -= 1;
  if (keys.has('ArrowLeft') || keys.has('KeyA')) { input.roll -= 1; input.rudder -= keys.has('KeyA') ? 0.7 : 0; }
  if (keys.has('ArrowRight') || keys.has('KeyD')) { input.roll += 1; input.rudder += keys.has('KeyD') ? 0.7 : 0; }
  if (mouseSteer) { input.roll = mouseSteer.roll; input.pitch = mouseSteer.pitch; }
  return input;
}

/* ---------------- tiny synthesized sound ---------------- */
let audio = null;
function ensureAudio() {
  if (audio) { audio.ctx.resume(); return; }
  try {
    const ctx = new (window.AudioContext || window.webkitAudioContext)();
    const osc = ctx.createOscillator(); osc.type = 'sawtooth'; osc.frequency.value = 52;
    const filter = ctx.createBiquadFilter(); filter.type = 'lowpass'; filter.frequency.value = 320;
    const gain = ctx.createGain(); gain.gain.value = 0;
    osc.connect(filter).connect(gain).connect(ctx.destination); osc.start();
    audio = { ctx, osc, gain };
  } catch { audio = null; }
}
function chime() {
  if (!audio) return;
  const { ctx } = audio;
  for (const [f, dt] of [[1318, 0], [1760, 0.09]]) {
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.type = 'sine'; o.frequency.value = f;
    g.gain.setValueAtTime(0.0001, ctx.currentTime + dt);
    g.gain.exponentialRampToValueAtTime(0.16, ctx.currentTime + dt + 0.02);
    g.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + dt + 0.5);
    o.connect(g).connect(ctx.destination); o.start(ctx.currentTime + dt); o.stop(ctx.currentTime + dt + 0.55);
  }
}

/* ---------------- game state ---------------- */
const CRASH_LINES = {
  sea: ['DOWN IN THE SEA', 'The fish are unimpressed. The aeroplane is a reef now.'],
  terrain: ['INTO THE MOUNTAIN', 'The volcano accepts your donation.'],
  'hard arrival': ['THAT WAS A CRASH, NOT A LANDING', 'The runway is hard. So is the lesson.'],
  'ran off the strip': ['OFF THE END OF THE STRIP', 'The runway ends. The beach begins. You found both.'],
  time: ['OUT OF SKY-TIME', 'The light fades, the rings dim, the kettle is on at home.'],
};

let state = 'title';           // title | play | over | done
let paused = false;
let view = 'chase';            // chase | cockpit
let flight = newFlight();
let camSmooth = null;
let shotMode = null;

const params = new URLSearchParams(window.location.search);
if (params.has('shot')) {
  const staged = stageShot(params.get('shot'));
  flight = staged.flight;
  view = staged.view === 'title' ? 'chase' : staged.view;
  state = staged.screen === 'title' ? 'title' : 'play';
  shotMode = params.get('shot');
}

function showScreens() {
  els.title.classList.toggle('hidden', state !== 'title');
  els.over.classList.toggle('hidden', state !== 'over');
  els.done.classList.toggle('hidden', state !== 'done');
  els.hud.classList.toggle('hidden', state === 'title');
}
function startFlight() {
  flight = newFlight();
  camSmooth = null;
  state = 'play'; paused = false; view = 'chase';
  ensureAudio();
  showScreens();
  setStatus('Taking off. Eight rings to thread, then land on the runway.');
}
function advance() { if (state !== 'play') startFlight(); }

function endStats() {
  const mins = Math.floor(flight.elapsed / 60), secs = Math.floor(flight.elapsed % 60);
  return `Rings threaded: <b>${flight.ringsDone} / ${RINGS.length}</b><br>` +
    `Time in the air: <b>${mins}:${String(secs).padStart(2, '0')}</b><br>Score: <b>${flight.score}</b>`;
}
function onCrashed() {
  state = 'over';
  const [title, sub] = CRASH_LINES[flight.crashWhy] ?? CRASH_LINES.terrain;
  document.getElementById('over-title').textContent = title;
  document.getElementById('over-sub').textContent = sub;
  document.getElementById('over-stats').innerHTML = endStats();
  if (audio) audio.gain.gain.value = 0;
  showScreens();
  setStatus(`Flight over: ${title}. Press Enter to fly again.`);
}
function onLanded() {
  state = 'done';
  document.getElementById('done-stats').innerHTML =
    endStats() + `<br>Landing bonus and time bonus are already in the score. The village applauds.`;
  if (audio) audio.gain.gain.value = 0;
  showScreens();
  flash('WHEELS DOWN!');
  setStatus('Landed safely with every ring threaded. Press Enter to fly again.');
}

/* ---------------- the loop ---------------- */
let last = performance.now();
let statusTick = 0;
function frame(now) {
  requestAnimationFrame(frame);
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  const t = now / 1000;

  if (state === 'play' && !paused && !shotMode) {
    // Fixed-ish substeps keep the flight model honest at any frame rate.
    let remaining = dt;
    while (remaining > 0) {
      const step = Math.min(remaining, 1 / 60);
      const events = stepFlight(flight, readInput(), step);
      if (events.ring) { chime(); flash(`RING ${flight.ringsDone}! +150`); }
      remaining -= step;
      if (flight.crashed || flight.landed) break;
    }
    if (flight.crashed) onCrashed();
    else if (flight.landed) onLanded();
    if (audio) {
      audio.osc.frequency.value = 46 + flight.throttle * 68 + flight.speed * 0.32;
      audio.gain.gain.value = state === 'play' ? 0.028 + flight.throttle * 0.05 : 0;
    }
  }
  if (shotMode) flight.propSpin += dt * 30; // staged scenes still breathe a little

  let cam;
  if (state === 'title') cam = titleCamera(flight, shotMode ? 50 : t, shotMode ? 30 : 26, shotMode ? 13 : 0);
  else if (view === 'cockpit') cam = cockpitCamera(flight);
  else {
    const c = chaseCamera(flight, camSmooth);
    camSmooth = c._s; cam = c;
  }
  renderScene(gl, P, meshes, planeMeshes, flight, cam, t);

  if (state !== 'title') {
    updateHud(flight);
    const inCockpit = view === 'cockpit' && state === 'play';
    els.dash.style.display = inCockpit ? 'block' : 'none';
    if (inCockpit) drawDash(flight);
    if ((statusTick += dt) > 2.5 && state === 'play') {
      statusTick = 0;
      setStatus(`Altitude ${Math.round(flight.pos[1])} metres, speed ${Math.round(flight.speed * 3.6)} kilometres per hour, ${flight.ringsDone} of ${RINGS.length} rings threaded.`);
    }
  } else {
    els.dash.style.display = 'none';
  }
}
showScreens();
if (shotMode && state === 'play') { els.hud.classList.remove('hidden'); updateHud(flight); }
requestAnimationFrame(frame);
