// plane.js — a little red-and-white high-wing aeroplane: geometry built from boxes,
// and an honest arcade flight model (throttle, lift, stalls, ground effect of one
// kind only: the ground). Forgiving, but the volcano is not.

import { Builder, forwardVector } from './gl.js';
import { heightAt, WORLD, RINGS } from './world.js';

export const PLANE = {
  minSpeed: 15,        // below this the wing gives up (m/s)
  liftSpeed: 26,       // rolling at this speed with a raised nose leaves the ground
  maxSpeed: 68,
  gearHeight: 1.25,
};

export function buildPlane(gl) {
  const b = new Builder();
  const white = [0.94, 0.93, 0.9], red = [0.85, 0.16, 0.12], dark = [0.07, 0.09, 0.15];
  b.box([0, 0, -0.4], [1.9, 1.9, 6.2], white);            // fuselage
  b.box([0, -0.1, -3.9], [1.4, 1.35, 1.6], red);          // nose cowling
  b.box([0, 0.15, 3.6], [1.15, 1.15, 2.6], white);        // tail cone
  b.box([0, 0.35, 0.4], [1.96, 0.7, 5.6], red);           // cheatline stripe
  b.box([0, 1.15, -0.7], [1.3, 0.85, 2.1], dark);         // canopy glass
  b.box([0, 0.55, -0.6], [11.6, 0.26, 1.9], white);       // main wing
  b.box([-5.2, 0.55, -0.6], [1.6, 0.3, 1.94], red);       // wing tips
  b.box([5.2, 0.55, -0.6], [1.6, 0.3, 1.94], red);
  b.box([0, 0.75, 4.5], [4.4, 0.22, 1.25], red);           // tailplane
  b.box([0, 1.5, 4.5], [0.24, 1.9, 1.35], red);           // fin
  b.box([-0.85, -1.25, -1.7], [0.34, 0.9, 0.34], dark);   // gear legs + wheels
  b.box([0.85, -1.25, -1.7], [0.34, 0.9, 0.34], dark);
  b.box([0, -1.15, 3.4], [0.3, 0.75, 0.3], dark);
  b.box([-0.85, -1.72, -1.7], [0.5, 0.42, 1.15], dark);
  b.box([0.85, -1.72, -1.7], [0.5, 0.42, 1.15], dark);
  b.box([0, -1.6, 3.4], [0.44, 0.38, 0.95], dark);
  const body = b.build(gl);

  const pb = new Builder();                                // the propeller, spun separately
  pb.box([0, 0, 0], [0.34, 4.6, 0.1], [0.12, 0.1, 0.1]);
  pb.box([0, 0, 0], [4.6, 0.34, 0.1], [0.12, 0.1, 0.1]);
  pb.cone([0, 0, -0.5], 0.42, 0.8, red, 8);
  return { body, prop: pb.build(gl) };
}

export function newFlight() {
  const r = WORLD.runway;
  return {
    pos: [r.cx - r.len / 2 + 26, r.h + PLANE.gearHeight, r.cz],
    yaw: -Math.PI / 2,           // nose pointing +X, down the runway
    pitch: 0, roll: 0,
    speed: 0, throttle: 0,
    airborne: false, landed: false, crashed: false, crashWhy: '',
    ringsDone: 0, score: 0, timeLeft: 150, elapsed: 0,
    propSpin: 0, ringFlash: 0,
    prevRingSide: 0,
  };
}

/** Is the plane over the runway strip, aligned, and gentle enough to call it a landing? */
function overRunway(f) {
  const r = WORLD.runway;
  return Math.abs(f.pos[0] - r.cx) < r.len / 2 && Math.abs(f.pos[2] - r.cz) < r.wid / 2 + 4;
}

/**
 * Advance the flight by dt seconds. input: {throttle: -1..1, pitch: -1..1, roll: -1..1, rudder: -1..1}.
 * Returns event flags: {ring: true} when a ring is threaded.
 */
export function stepFlight(f, input, dt) {
  const events = {};
  if (f.crashed || f.landed) return events;
  f.elapsed += dt;
  f.timeLeft = Math.max(0, 150 - f.elapsed);
  if (f.timeLeft <= 0) { f.crashed = true; f.crashWhy = 'time'; return events; }

  f.throttle = Math.min(1, Math.max(0, f.throttle + input.throttle * dt * 0.55));
  const targetPitch = input.pitch * 0.52;
  const targetRoll = input.roll * 1.05;
  f.pitch += (targetPitch - f.pitch) * Math.min(1, dt * 3.2);
  f.roll += (targetRoll - f.roll) * Math.min(1, dt * 3.6);

  // Turning: bank does most of it, rudder helps, and a stalled wing stops helping.
  const authority = Math.min(1, Math.max(0.25, f.speed / 30));
  f.yaw += (-f.roll * 0.85 * authority + input.rudder * 0.4) * dt;

  // Speed: engine pushes, drag and climbing bleed, diving feeds.
  f.speed += (f.throttle * 15.5 - f.speed * 0.115 - Math.sin(f.pitch) * 8.5) * dt;
  f.speed = Math.min(PLANE.maxSpeed, Math.max(0, f.speed));

  // A stalled wing drops the nose and the aeroplane.
  let sink = 0;
  if (f.airborne && f.speed < PLANE.minSpeed + 3) {
    sink = (PLANE.minSpeed + 3 - f.speed) * 1.15;
    f.pitch += (-0.22 - f.pitch) * dt * 1.4;
  }

  const fwd = forwardVector(f.yaw, f.pitch);
  const prev = [...f.pos];
  f.pos[0] += fwd[0] * f.speed * dt;
  f.pos[1] += fwd[1] * f.speed * dt - sink * dt;
  f.pos[2] += fwd[2] * f.speed * dt;
  f.propSpin += dt * (4 + f.throttle * 55);

  // --- The ground ---
  const ground = heightAt(f.pos[0], f.pos[2]);
  const floor = ground + PLANE.gearHeight;
  if (f.pos[1] <= floor) {
    const descent = (prev[1] - f.pos[1]) / Math.max(dt, 0.001);
    if (!f.airborne) {
      // Rolling on the runway: lift off when fast and the nose is up.
      f.pos[1] = floor;
      if (f.speed > PLANE.liftSpeed && f.pitch > 0.045) { f.airborne = true; }
      else if (!overRunway(f) && f.speed > 12) { f.crashed = true; f.crashWhy = 'ran off the strip'; }
    } else if (overRunway(f) && Math.abs(Math.sin(f.yaw + Math.PI / 2)) < 0.42 && descent < 7.5 && f.speed < 40) {
      f.pos[1] = floor;
      if (f.ringsDone >= RINGS.length) { f.landed = true; f.score += 300 + Math.round(f.timeLeft) * 4; }
      else { f.airborne = false; f.pitch = 0; } // touched down early: roll and go around
    } else {
      f.crashed = true;
      f.crashWhy = ground <= WORLD.seaLevel + 0.6 ? 'sea' : descent >= 7.5 ? 'hard arrival' : 'terrain';
    }
  } else if (f.pos[1] > floor + 2.5) f.airborne = true;

  // --- Rings ---
  if (f.ringsDone < RINGS.length) {
    const ring = RINGS[f.ringsDone];
    const normal = forwardVector(ring.yaw, 0);
    const rel = [f.pos[0] - ring.pos[0], f.pos[1] - ring.pos[1], f.pos[2] - ring.pos[2]];
    const side = Math.sign(rel[0] * normal[0] + rel[1] * normal[1] + rel[2] * normal[2]);
    if (f.prevRingSide !== 0 && side !== 0 && side !== f.prevRingSide) {
      const dist = Math.hypot(rel[0], rel[1], rel[2]);
      if (dist < 15.2) {
        f.ringsDone += 1; f.score += 150; f.ringFlash = 1;
        events.ring = true; f.prevRingSide = 0;
      }
    }
    if (side !== 0) f.prevRingSide = side;
  }
  f.ringFlash = Math.max(0, f.ringFlash - dt * 1.4);
  return events;
}
