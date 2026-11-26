// render.js — draws the island, the sea, the rings and the aeroplane, from either
// the chase camera or the pilot's seat. Warm tropical light, long haze, flat facets.

import { M4, V3, drawMesh, eulerMatrix } from './gl.js';
import { RINGS, WORLD } from './world.js';

export const SKY = [0.58, 0.76, 0.94];
const FOG = [0.74, 0.83, 0.93];
const SUN = V3.norm([0.55, 0.75, 0.4]);

export function renderScene(gl, P, meshes, planeMeshes, flight, cam, t) {
  gl.viewport(0, 0, gl.canvas.width, gl.canvas.height);
  gl.clearColor(SKY[0], SKY[1], SKY[2], 1);
  gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
  gl.enable(gl.DEPTH_TEST);
  gl.useProgram(P.prog);
  gl.uniform3fv(P.uSun, SUN);
  gl.uniform3fv(P.uSky, SKY);
  gl.uniform3fv(P.uFog, FOG);
  gl.uniform1f(P.uFogNear, 520);
  gl.uniform1f(P.uFogFar, 3300);

  const proj = M4.perspective(1.15, gl.canvas.width / gl.canvas.height, 0.3, 6000);
  const view = M4.lookAt(cam.eye, cam.center, cam.up);
  const vp = M4.mul(proj, view);
  const I = M4.identity();
  const draw = (mesh, model = I, opts) => drawMesh(gl, P, mesh, model, vp, opts);

  draw(meshes.sea);
  draw(meshes.terrain);
  draw(meshes.runway);
  draw(meshes.runwayLights, I, { emissive: 0.55 });
  draw(meshes.lava, I, { emissive: 0.5 });
  draw(meshes.trees);
  draw(meshes.houses);
  draw(meshes.clouds, I, { emissive: 0.32 });

  // Rings: done ones green, the next one bright and breathing, the rest pale gold.
  for (let i = 0; i < RINGS.length; i += 1) {
    const ring = RINGS[i];
    let model = M4.translate(I, ring.pos);
    model = M4.rotateY(model, ring.yaw);
    let mesh = meshes.ringPending, opts = { emissive: 0.06 };
    if (i < flight.ringsDone) { mesh = meshes.ringDone; opts = { emissive: 0.12 }; }
    else if (i === flight.ringsDone) {
      const pulse = 1 + Math.sin(t * 4.2) * 0.045 + flight.ringFlash * 0.25;
      model = M4.scale(model, [pulse, pulse, pulse]);
      mesh = meshes.ringActive; opts = { emissive: 0.4 + flight.ringFlash * 0.5 };
    }
    draw(mesh, model, opts);
  }

  // The aeroplane (hidden in cockpit view — you ARE the aeroplane).
  if (!cam.cockpit) {
    let model = M4.translate(I, flight.pos);
    model = M4.mul(model, eulerMatrix(flight.yaw, flight.pitch, flight.roll));
    draw(planeMeshes.body, model);
    let prop = M4.translate(model, [0, -0.1, -4.85]);
    prop = M4.rotateZ(prop, flight.propSpin);
    draw(planeMeshes.prop, prop);
  }
}

/** Chase camera: behind and above the tail, eased toward where the plane is heading. */
export function chaseCamera(flight, smoothed) {
  const back = [
    Math.sin(flight.yaw) * Math.cos(flight.pitch),
    -Math.sin(flight.pitch),
    Math.cos(flight.yaw) * Math.cos(flight.pitch),
  ];
  const eye = [
    flight.pos[0] + back[0] * 19,
    flight.pos[1] + back[1] * 19 + 6.5,
    flight.pos[2] + back[2] * 19,
  ];
  if (smoothed) {
    smoothed.eye = V3.lerp(smoothed.eye, eye, 0.08);
  } else smoothed = { eye };
  const center = [
    flight.pos[0] - back[0] * 26,
    flight.pos[1] - back[1] * 26 + 2,
    flight.pos[2] - back[2] * 26,
  ];
  return { eye: smoothed.eye, center, up: [0, 1, 0], cockpit: false, _s: smoothed };
}

/** Cockpit camera: the pilot's eyes, rolling with the plane. */
export function cockpitCamera(flight) {
  const fwd = [
    -Math.sin(flight.yaw) * Math.cos(flight.pitch),
    Math.sin(flight.pitch),
    -Math.cos(flight.yaw) * Math.cos(flight.pitch),
  ];
  const eye = [
    flight.pos[0] + fwd[0] * 0.6,
    flight.pos[1] + 1.75,
    flight.pos[2] + fwd[2] * 0.6,
  ];
  const center = V3.add(eye, V3.scale(fwd, 60));
  // Roll the horizon with the plane: up vector tilted by roll around the nose axis.
  const up0 = [0, 1, 0];
  const right = V3.norm(V3.cross(fwd, up0));
  const up = V3.add(V3.scale(up0, Math.cos(flight.roll)), V3.scale(right, Math.sin(flight.roll)));
  return { eye, center, up, cockpit: true };
}

/** A slow cinematic orbit for the title screen, around the parked plane.
 *  `lift` raises the look-at point so the plane sits low in frame (used by the
 *  title screenshot, where the title card owns the centre of the screen). */
export function titleCamera(flight, t, dist = 26, lift = 0) {
  const a = t * 0.11;
  const eye = [
    flight.pos[0] + Math.cos(a) * dist,
    flight.pos[1] + 6.5 + Math.sin(t * 0.23) * 1.6 + lift * 0.35,
    flight.pos[2] + Math.sin(a) * dist,
  ];
  return { eye, center: [flight.pos[0], flight.pos[1] + 1.5 + lift, flight.pos[2]], up: [0, 1, 0], cockpit: false };
}

export function runwayAhead(flight) {
  const r = WORLD.runway;
  return Math.hypot(flight.pos[0] - r.cx, flight.pos[2] - r.cz);
}
