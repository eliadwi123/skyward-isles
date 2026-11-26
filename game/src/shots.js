// shots.js — the screenshot scenes behind ?shot=title|chase|cockpit|approach.
// Each one places the real aeroplane in a real moment of the course (rings already
// threaded behind it, the next one lit ahead), so a screenshot is the game itself,
// staged — never drawn or composited. shots.json at the entry root lists them.

import { newFlight } from './plane.js';
import { RINGS } from './world.js';

/** Aim a flight at a point: position it `back` metres before the target, flying at it. */
function aimAt(flight, target, back, drop = 0) {
  const prev = flight.ringsDone > 0 ? RINGS[flight.ringsDone - 1].pos : [0, 8, 640];
  const dir = [
    target[0] - prev[0], target[1] - prev[1], target[2] - prev[2],
  ];
  const len = Math.hypot(dir[0], dir[1], dir[2]) || 1;
  const d = [dir[0] / len, dir[1] / len, dir[2] / len];
  flight.pos = [target[0] - d[0] * back, target[1] - d[1] * back + drop, target[2] - d[2] * back];
  flight.yaw = Math.atan2(-d[0], -d[2]);
  flight.pitch = Math.asin(Math.max(-0.6, Math.min(0.6, d[1])));
  flight.airborne = true;
}

export function stageShot(name) {
  const flight = newFlight();
  if (name === 'chase') {
    flight.ringsDone = 3; flight.score = 450; flight.elapsed = 54; flight.timeLeft = 96;
    aimAt(flight, RINGS[3].pos, 120, -4);
    flight.speed = 38; flight.throttle = 0.72; flight.roll = -0.16;
    flight.prevRingSide = 0;
    return { flight, view: 'chase', screen: 'play' };
  }
  if (name === 'cockpit') {
    flight.ringsDone = 5; flight.score = 750; flight.elapsed = 79; flight.timeLeft = 71;
    aimAt(flight, RINGS[5].pos, 135, 2);
    flight.speed = 41; flight.throttle = 0.8; flight.roll = 0.12;
    return { flight, view: 'cockpit', screen: 'play' };
  }
  if (name === 'approach') {
    flight.ringsDone = 8; flight.score = 1200; flight.elapsed = 112; flight.timeLeft = 38;
    flight.pos = [-520, 47, 640]; flight.yaw = -Math.PI / 2; flight.pitch = -0.055;
    flight.speed = 30; flight.throttle = 0.3; flight.airborne = true;
    return { flight, view: 'chase', screen: 'play' };
  }
  // 'title' and anything else: parked on the strip, ready to go.
  return { flight, view: 'title', screen: 'title' };
}
