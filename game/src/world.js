// world.js — the island of Skyward Isles: one volcanic island in a warm sea, built
// from a height function so the physics and the picture always agree. A coastal
// runway in the south, a village, palm forest, terraced slopes, a lava-lit crater,
// and the eight golden rings of the course.

import { Builder } from './gl.js';

/** Deterministic RNG (mulberry32) — the island is the same on every visit. */
export function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const WORLD = {
  size: 2600,          // the terrain spans -1300..1300 in x and z
  seaLevel: 1.2,
  volcano: { x: -260, z: -330, height: 335, radius: 520 },
  runway: { cx: 0, cz: 640, len: 460, wid: 38, h: 6, dir: 0 }, // dir: heading of take-off, +X (east)
};

const smooth = (t) => t * t * (3 - 2 * t);
const clamp01 = (v) => Math.min(1, Math.max(0, v));

/** Rolling-hill noise from layered sines — smooth, cheap, and identical everywhere it is asked. */
function hills(x, z) {
  return (
    Math.sin(x * 0.0041 + 1.7) * Math.cos(z * 0.0037 - 0.6) * 26 +
    Math.sin(x * 0.0016 - 0.4) * Math.cos(z * 0.0021 + 2.1) * 34 +
    Math.sin((x + z) * 0.0073) * 9 +
    Math.sin(Math.hypot(x - 500, z + 700) * 0.005) * 12
  );
}

/** Ground height at (x, z), in metres. The one source of truth for rendering AND collisions. */
export function heightAt(x, z) {
  const d = Math.hypot(x, z);
  const island = clamp01(1 - Math.pow(Math.max(0, d - 260) / 780, 2)); // 1 inland → 0 out at sea
  let h = island * (14 + hills(x, z)) - (1 - island) * 26;

  // The volcano: a broad cone with a crater bitten out of the top.
  const vd = Math.hypot(x - WORLD.volcano.x, z - WORLD.volcano.z);
  const cone = Math.max(0, 1 - vd / WORLD.volcano.radius);
  h += Math.pow(cone, 1.6) * WORLD.volcano.height * clamp01(island + 0.35);
  h -= Math.exp(-(vd * vd) / (2 * 46 * 46)) * 34; // crater

  // The runway bench: flatten a bench on the south coast.
  const r = WORLD.runway;
  const dx = Math.abs(x - r.cx) - r.len / 2;
  const dz = Math.abs(z - r.cz) - r.wid / 2 - 26;
  const outside = Math.hypot(Math.max(dx, 0), Math.max(dz, 0));
  const blend = clamp01(1 - outside / 90);
  h = h * (1 - smooth(blend)) + r.h * smooth(blend);
  return h;
}

/** The ring course: fly east off the runway, loop the island, come home on the same axis. */
export const RINGS = [
  { pos: [330, 52, 640] },
  { pos: [580, 88, 390] },
  { pos: [440, 132, -70] },
  { pos: [60, 195, -440] },
  { pos: [-390, 235, -490] },
  { pos: [-580, 150, -60] },
  { pos: [-340, 82, 330] },
  { pos: [-310, 34, 640] },
];
// Each ring faces the pilot flying from the previous point to the next.
for (let i = 0; i < RINGS.length; i += 1) {
  const prev = i === 0 ? [0, 8, 640] : RINGS[i - 1].pos;
  const next = i === RINGS.length - 1 ? [0, 10, 640] : RINGS[i + 1].pos;
  RINGS[i].yaw = Math.atan2(-(next[0] - prev[0]), -(next[2] - prev[2]));
}

function terrainColour(x, z, h, slope) {
  const rand = rng(Math.floor(x * 3.1) * 7919 + Math.floor(z * 2.7) * 104729)();
  if (h < 3.4) return [0.93, 0.84, 0.58];                                   // beach sand
  if (slope > 0.62) return [0.42, 0.38, 0.35];                             // steep rock
  const vd = Math.hypot(x - WORLD.volcano.x, z - WORLD.volcano.z);
  if (vd < 210 && h > 150) return [0.3, 0.26, 0.25];                       // ash fields
  if (h > 235) return [0.45, 0.4, 0.38];                                   // high rock
  // Terraced rice bands on the gentler mid slopes, plain grass elsewhere.
  const band = Math.floor(h / 9) % 2 === 0;
  const terrace = band ? [0.36, 0.66, 0.3] : [0.5, 0.74, 0.32];
  const grass = [0.3 + rand * 0.08, 0.58 + rand * 0.1, 0.26];
  return h > 26 && slope < 0.34 ? terrace : grass;
}

export function buildWorld(gl) {
  const rand = rng(20261127);
  const meshes = {};

  // --- Terrain ---
  {
    const b = new Builder();
    const N = 118, S = WORLD.size, half = S / 2, step = S / N;
    const H = [];
    for (let j = 0; j <= N; j += 1) {
      H.push([]);
      for (let i = 0; i <= N; i += 1) H[j].push(heightAt(-half + i * step, -half + j * step));
    }
    for (let j = 0; j < N; j += 1) for (let i = 0; i < N; i += 1) {
      const x0 = -half + i * step, z0 = -half + j * step, x1 = x0 + step, z1 = z0 + step;
      const h00 = H[j][i], h10 = H[j][i + 1], h01 = H[j + 1][i], h11 = H[j + 1][i + 1];
      const cx = x0 + step / 2, cz = z0 + step / 2, ch = (h00 + h10 + h01 + h11) / 4;
      const slope = Math.min(1, (Math.abs(h10 - h00) + Math.abs(h01 - h00)) / (step * 1.4));
      const col = terrainColour(cx, cz, ch, slope);
      b.tri([x0, h00, z0], [x1, h10, z0], [x1, h11, z1], col);
      b.tri([x0, h00, z0], [x1, h11, z1], [x0, h01, z1], col);
    }
    meshes.terrain = b.build(gl);
  }

  // --- Sea ---
  {
    const b = new Builder();
    const E = 3400, y = WORLD.seaLevel;
    b.quad([-E, y, -E], [E, y, -E], [E, y, E], [-E, y, E], [0.13, 0.4, 0.58]);
    meshes.sea = b.build(gl);
  }

  // --- Runway: asphalt, markings, edge lights ---
  {
    const b = new Builder();
    const r = WORLD.runway, y = r.h + 0.22;
    const x0 = r.cx - r.len / 2, x1 = r.cx + r.len / 2, z0 = r.cz - r.wid / 2, z1 = r.cz + r.wid / 2;
    b.quad([x0, y, z0], [x1, y, z0], [x1, y, z1], [x0, y, z1], [0.16, 0.16, 0.18]);
    for (let i = 0; i < 9; i += 1) { // centreline dashes
      const cx = x0 + 26 + i * 46;
      b.quad([cx, y + 0.03, r.cz - 1.1], [cx + 22, y + 0.03, r.cz - 1.1], [cx + 22, y + 0.03, r.cz + 1.1], [cx, y + 0.03, r.cz + 1.1], [0.92, 0.92, 0.9]);
    }
    for (const tx of [x0 + 8, x1 - 8]) { // threshold bars
      for (let k = -2; k <= 2; k += 1) {
        b.quad([tx - 3, y + 0.03, r.cz + k * 6 - 2], [tx + 3, y + 0.03, r.cz + k * 6 - 2], [tx + 3, y + 0.03, r.cz + k * 6 + 2], [tx - 3, y + 0.03, r.cz + k * 6 + 2], [0.95, 0.95, 0.93]);
      }
    }
    meshes.runway = b.build(gl);
    const lights = new Builder();
    for (let i = 0; i <= 12; i += 1) for (const side of [-1, 1]) {
      lights.box([x0 + i * (r.len / 12), y + 0.7, r.cz + side * (r.wid / 2 + 3)], [1.1, 1.4, 1.1], [1.0, 0.72, 0.25]);
    }
    meshes.runwayLights = lights.build(gl);
  }

  // --- Crater lava disc ---
  {
    const b = new Builder();
    const v = WORLD.volcano, y = heightAt(v.x, v.z) + 1.2;
    b.quad([v.x - 25, y, v.z - 25], [v.x + 25, y, v.z - 25], [v.x + 25, y, v.z + 25], [v.x - 25, y, v.z + 25], [1.0, 0.36, 0.08]);
    meshes.lava = b.build(gl);
  }

  // --- Palm forest ---
  {
    const b = new Builder();
    let placed = 0;
    while (placed < 420) {
      const x = (rand() * 2 - 1) * 1150, z = (rand() * 2 - 1) * 1150;
      const h = heightAt(x, z);
      if (h < 4 || h > 150) continue;
      if (Math.abs(z - WORLD.runway.cz) < 60 && Math.abs(x) < 320) continue;
      const s = 0.8 + rand() * 0.7;
      b.box([x, h + 3.4 * s, z], [0.7 * s, 6.8 * s, 0.7 * s], [0.4, 0.3, 0.18]);
      b.cone([x, h + 6.4 * s, z], 4.6 * s, 3.6 * s, placed % 3 ? [0.13, 0.45, 0.2] : [0.2, 0.55, 0.22], 7);
      placed += 1;
    }
    meshes.trees = b.build(gl);
  }

  // --- The village: cream houses, terracotta roofs, near the strip ---
  {
    const b = new Builder();
    for (let i = 0; i < 26; i += 1) {
      const x = 250 + (rand() * 2 - 1) * 150, z = 430 + (rand() * 2 - 1) * 90;
      const h = heightAt(x, z);
      if (h < 3) continue;
      const w = 9 + rand() * 6, d = 8 + rand() * 5, wallH = 4.5 + rand() * 1.5;
      const wall = [0.92, 0.87, 0.74], roof = [0.72, 0.32, 0.18];
      b.box([x, h + wallH / 2, z], [w, wallH, d], wall);
      b.box([x, h + wallH + 1.1, z], [w + 2.4, 0.8, d * 0.62], roof);
      b.box([x, h + wallH + 0.4, z], [w * 0.5, 0.7, d + 2.2], roof);
    }
    meshes.houses = b.build(gl);
  }

  // --- Clouds: flat-bottomed white drifts ---
  {
    const b = new Builder();
    for (let i = 0; i < 15; i += 1) {
      const x = (rand() * 2 - 1) * 1500, z = (rand() * 2 - 1) * 1500, y = 265 + rand() * 90;
      const n = 3 + Math.floor(rand() * 3);
      for (let k = 0; k < n; k += 1) {
        b.box([x + (rand() * 2 - 1) * 40, y + (rand() * 2 - 1) * 6, z + (rand() * 2 - 1) * 22],
          [42 + rand() * 44, 17 + rand() * 10, 26 + rand() * 16], [0.97, 0.98, 1.0]);
      }
    }
    meshes.clouds = b.build(gl);
  }

  // --- The rings, in three states ---
  const ringMesh = (colour) => {
    const b = new Builder();
    b.torus([0, 0, 0], 16, 1.5, colour, 30, 10);
    return b.build(gl);
  };
  meshes.ringPending = ringMesh([0.85, 0.68, 0.3]);
  meshes.ringActive = ringMesh([1.0, 0.78, 0.16]);
  meshes.ringDone = ringMesh([0.35, 0.85, 0.45]);

  return meshes;
}
