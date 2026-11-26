// gl.js — the smallest honest WebGL toolkit: mat4 maths, a shader program with
// lambert lighting + fog, and a geometry builder that bakes coloured, lit meshes
// into one static buffer each. No library, no network — just the GPU and us.

export const V3 = {
  add: (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]],
  sub: (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]],
  scale: (a, s) => [a[0] * s, a[1] * s, a[2] * s],
  dot: (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2],
  cross: (a, b) => [
    a[1] * b[2] - a[2] * b[1],
    a[2] * b[0] - a[0] * b[2],
    a[0] * b[1] - a[1] * b[0],
  ],
  len: (a) => Math.hypot(a[0], a[1], a[2]),
  norm: (a) => {
    const l = Math.hypot(a[0], a[1], a[2]) || 1;
    return [a[0] / l, a[1] / l, a[2] / l];
  },
  lerp: (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t],
};

export const M4 = {
  identity: () => [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1],
  mul(a, b) {
    const o = new Array(16);
    for (let c = 0; c < 4; c += 1) for (let r = 0; r < 4; r += 1) {
      o[c * 4 + r] = a[r] * b[c * 4] + a[4 + r] * b[c * 4 + 1] + a[8 + r] * b[c * 4 + 2] + a[12 + r] * b[c * 4 + 3];
    }
    return o;
  },
  perspective(fovy, aspect, near, far) {
    const f = 1 / Math.tan(fovy / 2);
    const o = new Array(16).fill(0);
    o[0] = f / aspect; o[5] = f; o[10] = (far + near) / (near - far); o[11] = -1;
    o[14] = (2 * far * near) / (near - far);
    return o;
  },
  lookAt(eye, centre, up) {
    const z = V3.norm(V3.sub(eye, centre));
    const x = V3.norm(V3.cross(up, z));
    const y = V3.cross(z, x);
    return [
      x[0], y[0], z[0], 0,
      x[1], y[1], z[1], 0,
      x[2], y[2], z[2], 0,
      -V3.dot(x, eye), -V3.dot(y, eye), -V3.dot(z, eye), 1,
    ];
  },
  translate(m, v) {
    return M4.mul(m, [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, v[0], v[1], v[2], 1]);
  },
  rotateX(m, a) {
    const c = Math.cos(a), s = Math.sin(a);
    return M4.mul(m, [1, 0, 0, 0, 0, c, s, 0, 0, -s, c, 0, 0, 0, 0, 1]);
  },
  rotateY(m, a) {
    const c = Math.cos(a), s = Math.sin(a);
    return M4.mul(m, [c, 0, -s, 0, 0, 1, 0, 0, s, 0, c, 0, 0, 0, 0, 1]);
  },
  rotateZ(m, a) {
    const c = Math.cos(a), s = Math.sin(a);
    return M4.mul(m, [c, s, 0, 0, -s, c, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]);
  },
  scale(m, v) {
    return M4.mul(m, [v[0], 0, 0, 0, 0, v[1], 0, 0, 0, 0, v[2], 0, 0, 0, 0, 1]);
  },
};

/** Euler orientation (yaw about Y, then pitch about X, then roll about Z) as a rotation matrix. */
export function eulerMatrix(yaw, pitch, roll) {
  let m = M4.rotateY(M4.identity(), yaw);
  m = M4.rotateX(m, pitch);
  m = M4.rotateZ(m, roll);
  return m;
}

/** Forward vector for a yaw/pitch pair (the game world's nose direction). */
export function forwardVector(yaw, pitch) {
  return [
    -Math.sin(yaw) * Math.cos(pitch),
    Math.sin(pitch),
    -Math.cos(yaw) * Math.cos(pitch),
  ];
}

const VERT = `
attribute vec3 aPos; attribute vec3 aNorm; attribute vec3 aCol;
uniform mat4 uMVP; uniform mat4 uModel;
varying vec3 vCol; varying vec3 vNorm; varying float vDist;
void main() {
  vec4 world = uModel * vec4(aPos, 1.0);
  vNorm = normalize(mat3(uModel) * aNorm);
  vCol = aCol;
  vec4 clip = uMVP * vec4(aPos, 1.0);
  vDist = clip.w;
  gl_Position = clip;
}`;

const FRAG = `
precision mediump float;
uniform vec3 uSun; uniform vec3 uSky; uniform vec3 uFog; uniform float uFogNear; uniform float uFogFar;
uniform float uEmissive;
varying vec3 vCol; varying vec3 vNorm; varying float vDist;
void main() {
  float lambert = max(dot(normalize(vNorm), normalize(uSun)), 0.0);
  float light = 0.38 + 0.72 * lambert;
  vec3 col = vCol * light + vCol * uEmissive;
  col += uSky * 0.06;
  float f = smoothstep(uFogNear, uFogFar, vDist);
  gl_FragColor = vec4(mix(col, uFog, f), 1.0);
}`;

export function createProgram(gl) {
  const compile = (type, src) => {
    const sh = gl.createShader(type);
    gl.shaderSource(sh, src);
    gl.compileShader(sh);
    if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(sh));
    return sh;
  };
  const prog = gl.createProgram();
  gl.attachShader(prog, compile(gl.VERTEX_SHADER, VERT));
  gl.attachShader(prog, compile(gl.FRAGMENT_SHADER, FRAG));
  gl.linkProgram(prog);
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(prog));
  return {
    prog,
    aPos: gl.getAttribLocation(prog, 'aPos'),
    aNorm: gl.getAttribLocation(prog, 'aNorm'),
    aCol: gl.getAttribLocation(prog, 'aCol'),
    uMVP: gl.getUniformLocation(prog, 'uMVP'),
    uModel: gl.getUniformLocation(prog, 'uModel'),
    uSun: gl.getUniformLocation(prog, 'uSun'),
    uSky: gl.getUniformLocation(prog, 'uSky'),
    uFog: gl.getUniformLocation(prog, 'uFog'),
    uFogNear: gl.getUniformLocation(prog, 'uFogNear'),
    uFogFar: gl.getUniformLocation(prog, 'uFogFar'),
    uEmissive: gl.getUniformLocation(prog, 'uEmissive'),
  };
}

/**
 * Geometry builder: push triangles as (positions, colour) and it computes flat
 * normals, so every mesh has that crisp low-poly facet look on purpose.
 */
export class Builder {
  constructor() { this.pos = []; this.norm = []; this.col = []; }
  tri(a, b, c, colour) {
    const n = V3.norm(V3.cross(V3.sub(b, a), V3.sub(c, a)));
    for (const p of [a, b, c]) { this.pos.push(p[0], p[1], p[2]); this.norm.push(n[0], n[1], n[2]); this.col.push(colour[0], colour[1], colour[2]); }
    return this;
  }
  quad(a, b, c, d, colour) { return this.tri(a, b, c, colour).tri(a, c, d, colour); }
  /** Axis-aligned box centred at c with size s, optionally rotated by a matrix. */
  box(c, s, colour, matrix = null) {
    const [hx, hy, hz] = [s[0] / 2, s[1] / 2, s[2] / 2];
    const corner = (x, y, z) => {
      const p = [c[0] + x, c[1] + y, c[2] + z];
      if (!matrix) return p;
      return [
        matrix[0] * p[0] + matrix[4] * p[1] + matrix[8] * p[2] + matrix[12],
        matrix[1] * p[0] + matrix[5] * p[1] + matrix[9] * p[2] + matrix[13],
        matrix[2] * p[0] + matrix[6] * p[1] + matrix[10] * p[2] + matrix[14],
      ];
    };
    const v = [
      corner(-hx, -hy, -hz), corner(hx, -hy, -hz), corner(hx, hy, -hz), corner(-hx, hy, -hz),
      corner(-hx, -hy, hz), corner(hx, -hy, hz), corner(hx, hy, hz), corner(-hx, hy, hz),
    ];
    this.quad(v[0], v[1], v[2], v[3], colour); this.quad(v[5], v[4], v[7], v[6], colour);
    this.quad(v[4], v[0], v[3], v[7], colour); this.quad(v[1], v[5], v[6], v[2], colour);
    this.quad(v[3], v[2], v[6], v[7], colour); this.quad(v[4], v[5], v[1], v[0], colour);
    return this;
  }
  /** A ring (torus) in the XY plane facing +Z, centred at c. */
  torus(c, radius, tube, colour, segments = 28, sides = 10) {
    for (let i = 0; i < segments; i += 1) {
      const a0 = (i / segments) * Math.PI * 2, a1 = ((i + 1) / segments) * Math.PI * 2;
      for (let j = 0; j < sides; j += 1) {
        const b0 = (j / sides) * Math.PI * 2, b1 = ((j + 1) / sides) * Math.PI * 2;
        const pt = (a, b) => [
          c[0] + (radius + tube * Math.cos(b)) * Math.cos(a),
          c[1] + (radius + tube * Math.cos(b)) * Math.sin(a),
          c[2] + tube * Math.sin(b),
        ];
        this.quad(pt(a0, b0), pt(a1, b0), pt(a1, b1), pt(a0, b1), colour);
      }
    }
    return this;
  }
  /** A simple cone (tree tops, volcano ash plume markers) — apex up. */
  cone(c, radius, height, colour, segments = 8) {
    const apex = [c[0], c[1] + height, c[2]];
    for (let i = 0; i < segments; i += 1) {
      const a0 = (i / segments) * Math.PI * 2, a1 = ((i + 1) / segments) * Math.PI * 2;
      this.tri(
        [c[0] + radius * Math.cos(a0), c[1], c[2] + radius * Math.sin(a0)],
        [c[0] + radius * Math.cos(a1), c[1], c[2] + radius * Math.sin(a1)],
        apex, colour,
      );
    }
    return this;
  }
  build(gl) {
    const buffer = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    const interleaved = new Float32Array(this.pos.length * 3);
    for (let i = 0, v = 0; i < this.pos.length; i += 3, v += 9) {
      interleaved[v] = this.pos[i]; interleaved[v + 1] = this.pos[i + 1]; interleaved[v + 2] = this.pos[i + 2];
      interleaved[v + 3] = this.norm[i]; interleaved[v + 4] = this.norm[i + 1]; interleaved[v + 5] = this.norm[i + 2];
      interleaved[v + 6] = this.col[i]; interleaved[v + 7] = this.col[i + 1]; interleaved[v + 8] = this.col[i + 2];
    }
    gl.bufferData(gl.ARRAY_BUFFER, interleaved, gl.STATIC_DRAW);
    return { buffer, count: this.pos.length / 3 };
  }
}

export function drawMesh(gl, P, mesh, model, viewProj, opts = {}) {
  gl.bindBuffer(gl.ARRAY_BUFFER, mesh.buffer);
  const stride = 36;
  gl.enableVertexAttribArray(P.aPos); gl.vertexAttribPointer(P.aPos, 3, gl.FLOAT, false, stride, 0);
  gl.enableVertexAttribArray(P.aNorm); gl.vertexAttribPointer(P.aNorm, 3, gl.FLOAT, false, stride, 12);
  gl.enableVertexAttribArray(P.aCol); gl.vertexAttribPointer(P.aCol, 3, gl.FLOAT, false, stride, 24);
  gl.uniformMatrix4fv(P.uModel, false, model);
  gl.uniformMatrix4fv(P.uMVP, false, M4.mul(viewProj, model));
  gl.uniform1f(P.uEmissive, opts.emissive ?? 0);
  gl.drawArrays(gl.TRIANGLES, 0, mesh.count);
}
