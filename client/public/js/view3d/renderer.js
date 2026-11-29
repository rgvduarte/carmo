/**
 * Tiny WebGL 2 renderer for flat-shaded, vertex-coloured meshes.
 *
 * Passes per frame:
 * 0. shadow — depth of the shadow casters as seen from the sun (shadow map)
 * 1. sky    — full-screen gradient with sun disc, glow and horizon haze (no geometry)
 * 2. opaque — sun (shadowed, PCF-filtered) + sky/ground hemisphere light,
 *             rim light, a faint sun sheen, ground patches and grain (quality
 *             "high"), distance and height fog in the sky's own haze colour,
 *             tone mapping and a mild colour grade
 * 3. blended — water and contact shadows, depth-tested but not written
 *
 * GOCARMO Ride: the sky, haze, light balance, colour grade and ground detail
 * are this fork's (see NOTICE.md, 29.11.2026); no pass or draw call was added.
 */

/**
 * The haze at the horizon in a view direction: the horizon colour, warmed
 * towards the sun. The sky shader draws it at the horizon and the mesh shader
 * fogs into it, so far hills melt into the sky behind them.
 */
const HAZE = `
vec3 hazeColor(vec3 direction, vec3 horizon, vec3 sunDirection, vec3 sunColor) {
  vec3 level = normalize(vec3(direction.x, max(direction.y, 0.0) * 0.35, direction.z) + vec3(0.0, 1e-4, 0.0));
  float toward = max(dot(level, sunDirection), 0.0);
  return horizon + sunColor * (pow(toward, 6.0) * 0.16 + pow(toward, 24.0) * 0.12);
}`;

/** Screen-space dither (±0.5 of an 8-bit step) against banding in the sky's gradient and the fog.
 * Its hash is "Hash without Sine" hash12, © 2014 David Hoskins, MIT licence (see NOTICE.md). */
const DITHER = `
float dither(vec2 p) {
  vec3 p3 = fract(vec3(p.xyx) * 0.1031);
  p3 += dot(p3, p3.yzx + 33.33);
  return (fract((p3.x + p3.y) * p3.z) - 0.5) / 255.0;
}`;

const MESH_VERTEX = `#version 300 es
in vec3 a_position;
in vec3 a_normal;
in vec4 a_color;
uniform mat4 u_viewProjection;
uniform mat4 u_model;
uniform mat4 u_lightViewProjection;
uniform vec3 u_tint;
out vec3 v_normal;
out vec3 v_color;
out vec3 v_world;
out vec4 v_shadow;
void main() {
  vec4 world = u_model * vec4(a_position, 1.0);
  v_world = world.xyz;
  v_normal = mat3(u_model) * a_normal;
  v_color = mix(a_color.rgb, u_tint, a_color.a);
  // Normal offset against shadow acne on slopes.
  v_shadow = u_lightViewProjection * vec4(world.xyz + normalize(v_normal) * 0.06, 1.0);
  gl_Position = u_viewProjection * world;
}`;

const MESH_FRAGMENT = `#version 300 es
precision highp float;
precision highp sampler2DShadow;
in vec3 v_normal;
in vec3 v_color;
in vec3 v_world;
in vec4 v_shadow;
uniform sampler2DShadow u_shadowMap;
uniform float u_shadowStrength;
uniform float u_shadowTexel;
uniform vec3 u_sunDirection;
uniform vec3 u_sunColor;
uniform vec3 u_skyColor;
uniform vec3 u_groundColor;
uniform vec3 u_cameraPosition;
uniform vec3 u_fogColor;
uniform vec2 u_fogRange;
uniform float u_alpha;
uniform float u_unlit;
uniform float u_fogScale;
uniform float u_detail;
out vec4 outColor;
${HAZE}
${DITHER}

// Value noise on a sin-free hash (stable far from the origin on every GPU).
// hash12: "Hash without Sine", © 2014 David Hoskins, MIT licence (see NOTICE.md).
float hash12(vec2 p) {
  vec3 p3 = fract(vec3(p.xyx) * 0.1031);
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.x + p3.y) * p3.z);
}
float valueNoise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash12(i), hash12(i + vec2(1.0, 0.0)), f.x), mix(hash12(i + vec2(0.0, 1.0)), hash12(i + vec2(1.0, 1.0)), f.x), f.y);
}

vec3 toneMap(vec3 c) {
  // Gentle exposure + roll-off: whites stay white, highlights never clip harshly.
  c *= 1.16;
  c = c / (1.0 + c * 0.2);
  // Colour grade: a little more saturation and contrast, a touch warmer.
  float luma = dot(c, vec3(0.2126, 0.7152, 0.0722));
  c = mix(vec3(luma), c, 1.14);
  c = (c - 0.5) * 1.05 + 0.5;
  return clamp(c * vec3(1.02, 1.0, 0.965), 0.0, 1.0);
}

float sunVisibility() {
  vec3 p = v_shadow.xyz / v_shadow.w * 0.5 + 0.5;
  if (u_shadowStrength <= 0.0 || p.x < 0.0 || p.x > 1.0 || p.y < 0.0 || p.y > 1.0 || p.z > 1.0) return 1.0;
  // 3×3 percentage-closer filtering on top of the hardware 2×2 comparison.
  float lit = 0.0;
  for (int x = -1; x <= 1; x++) {
    for (int y = -1; y <= 1; y++) {
      lit += texture(u_shadowMap, vec3(p.xy + vec2(x, y) * u_shadowTexel, p.z - 0.0008));
    }
  }
  lit /= 9.0;
  // Fade out towards the edge of the shadow box so there is no hard border.
  float edge = smoothstep(0.0, 0.08, min(min(p.x, 1.0 - p.x), min(p.y, 1.0 - p.y)));
  return mix(1.0, mix(1.0 - u_shadowStrength, 1.0, lit), edge);
}

void main() {
  vec3 n = normalize(v_normal);
  if (!gl_FrontFacing) n = -n;
  vec3 toCamera = normalize(u_cameraPosition - v_world);
  float distance = length(v_world - u_cameraPosition);
  vec3 albedo = v_color;
  if (u_detail > 0.0) {
    // Ground only (faces that look up): patches of lighter and darker grass or
    // tarmac, and a fine grain near the camera that fades before it can shimmer.
    float up = smoothstep(0.55, 0.9, n.y) * u_detail;
    float fine = distance < 700.0 ? mix(valueNoise(v_world.xz * 0.21), 0.5, smoothstep(220.0, 700.0, distance)) : 0.5;
    float patches = valueNoise(v_world.xz * 0.055) * 0.6 + fine * 0.4;
    float grain = distance < 34.0 ? (valueNoise(v_world.xz * 3.1) - 0.5) * (1.0 - smoothstep(6.0, 34.0, distance)) : 0.0;
    albedo *= 1.0 + up * ((patches - 0.5) * 0.24 + grain * 0.14);
  }
  float shade = sunVisibility();
  // Slightly wrapped sun: the terminator is soft, low-poly facets still read.
  float sun = clamp((dot(n, u_sunDirection) + 0.08) / 1.08, 0.0, 1.0) * shade;
  // Sky light from the whole dome (zenith and horizon), not only the deep blue overhead.
  vec3 skyLight = mix(u_fogColor, u_skyColor, 0.55);
  vec3 ambient = mix(u_groundColor, skyLight, n.y * 0.5 + 0.5);
  // Soft rim light keeps silhouettes readable against the terrain.
  float rim = pow(1.0 - max(dot(n, toCamera), 0.0), 3.0) * 0.16;
  // A faint sheen where the sun glints (jerseys, frames, tarmac against the light).
  float sheen = pow(max(dot(n, normalize(u_sunDirection + toCamera)), 0.0), 28.0) * 0.1 * shade;
  vec3 lit = albedo * (ambient * 0.56 + u_sunColor * sun * 0.94) + rim * skyLight + sheen * u_sunColor;
  lit = mix(lit, albedo, u_unlit);
  float fog = smoothstep(u_fogRange.x, u_fogRange.y, distance);
  // Height fog: distant valleys get hazier than mountain tops.
  fog = clamp(fog * (1.15 - 0.3 * smoothstep(0.0, 250.0, v_world.y - u_cameraPosition.y)), 0.0, 1.0) * u_fogScale;
  vec3 color = toneMap(lit);
  // Most of what is near has no fog: only the fogged pay for the haze.
  if (fog > 0.0) color = mix(color, hazeColor(-toCamera, u_fogColor, u_sunDirection, u_sunColor), fog);
  outColor = vec4(color + dither(gl_FragCoord.xy), u_alpha);
}`;

const DEPTH_VERTEX = `#version 300 es
in vec3 a_position;
uniform mat4 u_lightViewProjection;
uniform mat4 u_model;
void main() {
  gl_Position = u_lightViewProjection * u_model * vec4(a_position, 1.0);
}`;

const DEPTH_FRAGMENT = `#version 300 es
precision mediump float;
void main() {}`;

const SKY_VERTEX = `#version 300 es
const vec2 corners[3] = vec2[3](vec2(-1.0, -1.0), vec2(3.0, -1.0), vec2(-1.0, 3.0));
out vec2 v_ndc;
void main() {
  v_ndc = corners[gl_VertexID];
  gl_Position = vec4(v_ndc, 1.0, 1.0);
}`;

const SKY_FRAGMENT = `#version 300 es
precision highp float;
in vec2 v_ndc;
uniform mat4 u_inverseViewProjection;
uniform vec3 u_cameraPosition;
uniform vec3 u_sunDirection;
uniform vec3 u_zenithColor;
uniform vec3 u_horizonColor;
uniform vec3 u_sunColor;
out vec4 outColor;
${HAZE}
${DITHER}
void main() {
  vec4 far = u_inverseViewProjection * vec4(v_ndc, 1.0, 1.0);
  vec3 direction = normalize(far.xyz / far.w - u_cameraPosition);
  float height = clamp(direction.y, -0.1, 1.0);
  // A bright band of haze along the horizon, then the blue deepens quickly.
  vec3 haze = hazeColor(direction, u_horizonColor, u_sunDirection, u_sunColor);
  vec3 sky = mix(haze, u_zenithColor, pow(smoothstep(-0.02, 0.62, height), 0.62));
  float sunAmount = max(dot(direction, u_sunDirection), 0.0);
  // Sun disc with a soft edge, a tight halo and a wide glow.
  float disc = smoothstep(0.99945, 0.99975, sunAmount);
  sky += u_sunColor * (disc * 1.3 + pow(sunAmount, 420.0) * 0.45 + pow(sunAmount, 12.0) * 0.14);
  outColor = vec4(sky + dither(gl_FragCoord.xy), 1.0);
}`;

export const WEATHER_VERTEX = `#version 300 es
in vec2 a_corner;
in vec4 a_seed;
uniform mat4 u_viewProjection;
uniform vec3 u_cameraPosition;
uniform vec3 u_cameraRight;
uniform vec3 u_cameraUp;
uniform vec3 u_box;
uniform vec2 u_fall;
uniform vec2 u_drift;
uniform vec2 u_size;
uniform float u_time;
out vec2 v_corner;
void main() {
  float speed = mix(u_fall.x, u_fall.y, a_seed.w);
  vec3 seed = a_seed.xyz * u_box;
  vec3 drift = vec3(u_drift.x, 0.0, u_drift.y) * u_time;
  vec3 world;
  world.x = mod(seed.x + drift.x - u_cameraPosition.x, u_box.x) + u_cameraPosition.x - u_box.x * 0.5;
  world.z = mod(seed.z + drift.z - u_cameraPosition.z, u_box.z) + u_cameraPosition.z - u_box.z * 0.5;
  world.y = u_cameraPosition.y - u_box.y * 0.5 + mod(seed.y - u_time * speed - u_cameraPosition.y, u_box.y);
  float size = mix(u_size.x, u_size.y, fract(a_seed.w * 7.13));
  world += (u_cameraRight * a_corner.x + u_cameraUp * a_corner.y) * size;
  v_corner = a_corner;
  gl_Position = u_viewProjection * vec4(world, 1.0);
}`;

const WEATHER_FRAGMENT = `#version 300 es
precision highp float;
in vec2 v_corner;
uniform vec4 u_color;
out vec4 outColor;
void main() {
  float d = length(v_corner);
  if (d > 1.0) discard;
  outColor = vec4(u_color.rgb, u_color.a * (1.0 - smoothstep(0.55, 1.0, d)));
}`;

export function createContext(canvas) {
  return canvas.getContext("webgl2", { antialias: true, alpha: false, powerPreference: "high-performance" });
}

export class Renderer {
  /** Occlusion queries by key: `{query, pending, seen}`. */
  #queries = new Map();

  /** @param {WebGL2RenderingContext} gl */
  constructor(gl) {
    this.gl = gl;
    this.program = link(gl, compile(gl, gl.VERTEX_SHADER, MESH_VERTEX), compile(gl, gl.FRAGMENT_SHADER, MESH_FRAGMENT), {
      a_position: 0,
      a_normal: 1,
      a_color: 2,
    });
    this.skyProgram = link(gl, compile(gl, gl.VERTEX_SHADER, SKY_VERTEX), compile(gl, gl.FRAGMENT_SHADER, SKY_FRAGMENT));
    this.weatherProgram = link(gl, compile(gl, gl.VERTEX_SHADER, WEATHER_VERTEX), compile(gl, gl.FRAGMENT_SHADER, WEATHER_FRAGMENT), {
      a_corner: 0,
      a_seed: 1,
    });
    // The depth program shares attribute 0 for positions with the mesh program.
    this.depthProgram = link(gl, compile(gl, gl.VERTEX_SHADER, DEPTH_VERTEX), compile(gl, gl.FRAGMENT_SHADER, DEPTH_FRAGMENT), {
      a_position: 0,
    });
    this.attributes = {
      position: gl.getAttribLocation(this.program, "a_position"),
      normal: gl.getAttribLocation(this.program, "a_normal"),
      color: gl.getAttribLocation(this.program, "a_color"),
    };
    this.uniforms = uniforms(gl, this.program, [
      "u_viewProjection",
      "u_model",
      "u_tint",
      "u_sunDirection",
      "u_sunColor",
      "u_skyColor",
      "u_groundColor",
      "u_cameraPosition",
      "u_fogColor",
      "u_fogRange",
      "u_alpha",
      "u_unlit",
      "u_fogScale",
      "u_lightViewProjection",
      "u_shadowMap",
      "u_shadowStrength",
      "u_shadowTexel",
      "u_detail",
    ]);
    this.depthUniforms = uniforms(gl, this.depthProgram, ["u_lightViewProjection", "u_model"]);
    this.weatherAttributes = {
      corner: gl.getAttribLocation(this.weatherProgram, "a_corner"),
      seed: gl.getAttribLocation(this.weatherProgram, "a_seed"),
    };
    this.weatherUniforms = uniforms(gl, this.weatherProgram, [
      "u_viewProjection",
      "u_cameraPosition",
      "u_cameraRight",
      "u_cameraUp",
      "u_box",
      "u_fall",
      "u_drift",
      "u_size",
      "u_time",
      "u_color",
    ]);
    this.shadow = null;
    this.skyUniforms = uniforms(gl, this.skyProgram, [
      "u_inverseViewProjection",
      "u_cameraPosition",
      "u_sunDirection",
      "u_zenithColor",
      "u_horizonColor",
      "u_sunColor",
    ]);
    this.emptyVao = gl.createVertexArray();
    gl.enable(gl.DEPTH_TEST);
    gl.disable(gl.CULL_FACE);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
  }

  /** Creates the sun's depth texture. Returns false if the device cannot render depth. */
  createShadowMap(size = 2048) {
    const gl = this.gl;
    const texture = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.texStorage2D(gl.TEXTURE_2D, 1, gl.DEPTH_COMPONENT24, size, size);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_COMPARE_FUNC, gl.LEQUAL);
    const framebuffer = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, framebuffer);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, texture, 0);
    const complete = gl.checkFramebufferStatus(gl.FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE;
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    if (!complete) {
      gl.deleteFramebuffer(framebuffer);
      gl.deleteTexture(texture);
      return false;
    }
    this.shadow = { texture, framebuffer, size, lightViewProjection: null, strength: 0 };
    return true;
  }

  /** Starts rendering shadow casters into the shadow map. */
  beginShadows(lightViewProjection) {
    const gl = this.gl;
    if (!this.shadow) return false;
    this.shadow.lightViewProjection = lightViewProjection;
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.shadow.framebuffer);
    gl.viewport(0, 0, this.shadow.size, this.shadow.size);
    gl.clear(gl.DEPTH_BUFFER_BIT);
    gl.useProgram(this.depthProgram);
    gl.uniformMatrix4fv(this.depthUniforms.u_lightViewProjection, false, lightViewProjection);
    gl.enable(gl.POLYGON_OFFSET_FILL);
    gl.polygonOffset(1.5, 3);
    return true;
  }

  drawShadowCaster(handle, model) {
    const gl = this.gl;
    gl.uniformMatrix4fv(this.depthUniforms.u_model, false, model);
    gl.bindVertexArray(handle.vao);
    gl.drawArrays(gl.TRIANGLES, 0, handle.count);
  }

  endShadows() {
    const gl = this.gl;
    gl.disable(gl.POLYGON_OFFSET_FILL);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, gl.canvas.width, gl.canvas.height);
  }

  /** Uploads a mesh from MeshBuilder.build() and returns a handle. */
  upload(mesh) {
    const gl = this.gl;
    const vao = gl.createVertexArray();
    gl.bindVertexArray(vao);
    const buffers = [];
    const attribute = (location, data, size) => {
      const buffer = gl.createBuffer();
      buffers.push(buffer);
      gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
      gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);
      gl.enableVertexAttribArray(location);
      gl.vertexAttribPointer(location, size, gl.FLOAT, false, 0, 0);
    };
    attribute(this.attributes.position, mesh.positions, 3);
    attribute(this.attributes.normal, mesh.normals, 3);
    attribute(this.attributes.color, mesh.colors, 4);
    gl.bindVertexArray(null);
    return { vao, buffers, count: mesh.vertexCount };
  }

  /** Uploads camera-local weather particles: six vertices per flake, six floats each. */
  uploadWeather(data) {
    const gl = this.gl;
    const vao = gl.createVertexArray();
    const buffer = gl.createBuffer();
    gl.bindVertexArray(vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);
    const stride = 6 * 4;
    gl.enableVertexAttribArray(this.weatherAttributes.corner);
    gl.vertexAttribPointer(this.weatherAttributes.corner, 2, gl.FLOAT, false, stride, 0);
    gl.enableVertexAttribArray(this.weatherAttributes.seed);
    gl.vertexAttribPointer(this.weatherAttributes.seed, 4, gl.FLOAT, false, stride, 2 * 4);
    gl.bindVertexArray(null);
    return { vao, buffers: [buffer], count: data.length / 6 };
  }

  /** Draws the weather field around the camera; `style` is the biome's weather data. */
  drawWeather(handle, { viewProjection, camera, right, up, timeS, style }) {
    const gl = this.gl;
    gl.useProgram(this.weatherProgram);
    const u = this.weatherUniforms;
    gl.uniformMatrix4fv(u.u_viewProjection, false, viewProjection);
    gl.uniform3fv(u.u_cameraPosition, camera);
    gl.uniform3fv(u.u_cameraRight, right);
    gl.uniform3fv(u.u_cameraUp, up);
    gl.uniform3fv(u.u_box, style.box);
    gl.uniform2fv(u.u_fall, style.fall);
    gl.uniform2fv(u.u_drift, style.drift);
    gl.uniform2fv(u.u_size, style.size);
    gl.uniform1f(u.u_time, timeS);
    gl.uniform4fv(u.u_color, style.color);
    gl.enable(gl.BLEND);
    gl.depthMask(false);
    gl.bindVertexArray(handle.vao);
    gl.drawArrays(gl.TRIANGLES, 0, handle.count);
    gl.bindVertexArray(null);
    gl.depthMask(true);
    gl.disable(gl.BLEND);
    gl.useProgram(this.program);
  }

  dispose(handle) {
    this.gl.deleteVertexArray(handle.vao);
    handle.buffers.forEach((buffer) => this.gl.deleteBuffer(buffer));
  }

  resize(width, height) {
    const canvas = this.gl.canvas;
    if (canvas.width !== width || canvas.height !== height) {
      canvas.width = width;
      canvas.height = height;
    }
    this.gl.viewport(0, 0, width, height);
  }

  /**
   * Draws the following passes into `rect` of the canvas (device pixels, from
   * the bottom left) and clears only there; null goes back to the whole canvas.
   * @param {{x: number, y: number, width: number, height: number} | null} rect
   */
  viewport(rect) {
    const gl = this.gl;
    if (rect) {
      gl.enable(gl.SCISSOR_TEST);
      gl.scissor(rect.x, rect.y, rect.width, rect.height);
      gl.viewport(rect.x, rect.y, rect.width, rect.height);
    } else {
      gl.disable(gl.SCISSOR_TEST);
      gl.viewport(0, 0, gl.canvas.width, gl.canvas.height);
    }
  }

  /**
   * Starts a frame: clears, draws the sky and sets the shared uniforms.
   * @param {{viewProjection: Float32Array, inverseViewProjection: Float32Array, camera: number[],
   *          zenith: number[], horizon: number[], ground: number[], sun: number[], sunColor: number[], fog: number[],
   *          shadowStrength?: number, detail?: number}} frame
   *   `detail`: ground patches and grain, 0 (off) to 1; meshes that move turn it off with `setDetail(0)`.
   */
  begin({ viewProjection, inverseViewProjection, camera, zenith, horizon, ground, sun, sunColor, fog, shadowStrength = 0.6, detail = 0 }) {
    const gl = this.gl;
    gl.clearColor(horizon[0], horizon[1], horizon[2], 1);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);

    gl.useProgram(this.skyProgram);
    const s = this.skyUniforms;
    gl.uniformMatrix4fv(s.u_inverseViewProjection, false, inverseViewProjection);
    gl.uniform3fv(s.u_cameraPosition, camera);
    gl.uniform3fv(s.u_sunDirection, sun);
    gl.uniform3fv(s.u_zenithColor, zenith);
    gl.uniform3fv(s.u_horizonColor, horizon);
    gl.uniform3fv(s.u_sunColor, sunColor);
    gl.depthMask(false);
    gl.bindVertexArray(this.emptyVao);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.depthMask(true);

    gl.useProgram(this.program);
    const u = this.uniforms;
    gl.uniformMatrix4fv(u.u_viewProjection, false, viewProjection);
    gl.uniform3fv(u.u_cameraPosition, camera);
    gl.uniform3fv(u.u_sunDirection, sun);
    gl.uniform3fv(u.u_sunColor, sunColor);
    gl.uniform3fv(u.u_skyColor, zenith);
    gl.uniform3fv(u.u_groundColor, ground);
    gl.uniform3fv(u.u_fogColor, horizon);
    gl.uniform2fv(u.u_fogRange, fog);
    gl.uniform1f(u.u_alpha, 1);
    gl.uniform1f(u.u_unlit, 0);
    gl.uniform1f(u.u_fogScale, 1);
    gl.uniform1f(u.u_detail, detail);
    const shadow = this.shadow;
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, shadow?.texture ?? null);
    gl.uniform1i(u.u_shadowMap, 0);
    gl.uniform1f(u.u_shadowStrength, shadow?.lightViewProjection ? shadowStrength : 0);
    gl.uniform1f(u.u_shadowTexel, shadow ? 1 / shadow.size : 0);
    gl.uniformMatrix4fv(u.u_lightViewProjection, false, shadow?.lightViewProjection ?? IDENTITY);
  }

  /** Ground detail (patches, grain) for the following draws: the world's chunks only, never riders or water. */
  setDetail(detail) {
    this.gl.uniform1f(this.uniforms.u_detail, detail);
  }

  /** Draws with partial self-illumination (signage that should read in shade). */
  drawBright(handle, model, unlit = 0.45) {
    this.gl.uniform1f(this.uniforms.u_unlit, unlit);
    this.draw(handle, model);
    this.gl.uniform1f(this.uniforms.u_unlit, 0);
  }

  draw(handle, model, tint = [1, 1, 1]) {
    const gl = this.gl;
    gl.uniformMatrix4fv(this.uniforms.u_model, false, model);
    gl.uniform3fv(this.uniforms.u_tint, tint);
    gl.bindVertexArray(handle.vao);
    gl.drawArrays(gl.TRIANGLES, 0, handle.count);
  }

  /** Clouds: bright, softly lit and only lightly fogged so they stay visible far away. */
  drawCloudLayer(handle, model, tint = [1, 1, 1]) {
    const gl = this.gl;
    gl.uniform1f(this.uniforms.u_fogScale, 0.35);
    gl.uniform1f(this.uniforms.u_unlit, 0.8);
    this.draw(handle, model, tint);
    gl.uniform1f(this.uniforms.u_fogScale, 1);
    gl.uniform1f(this.uniforms.u_unlit, 0);
  }

  /**
   * Asks the GPU whether any of `handle` at `model` is in sight, against the
   * depth drawn so far (call after the opaque meshes). Nothing is drawn. The
   * answer comes a frame or two later through `occlusion(key)`; one query
   * per key is in flight at a time, so this is cheap to call every frame.
   */
  queryOcclusion(key, handle, model) {
    const gl = this.gl;
    let entry = this.#queries.get(key);
    if (!entry) {
      entry = { query: gl.createQuery(), pending: false, seen: undefined };
      this.#queries.set(key, entry);
    }
    if (entry.pending) {
      // Never block on the GPU: read only what is ready.
      if (!gl.getQueryParameter(entry.query, gl.QUERY_RESULT_AVAILABLE)) return;
      entry.seen = gl.getQueryParameter(entry.query, gl.QUERY_RESULT) > 0;
      entry.pending = false;
    }
    gl.colorMask(false, false, false, false);
    gl.depthMask(false);
    gl.beginQuery(gl.ANY_SAMPLES_PASSED_CONSERVATIVE, entry.query);
    this.draw(handle, model);
    gl.endQuery(gl.ANY_SAMPLES_PASSED_CONSERVATIVE);
    gl.depthMask(true);
    gl.colorMask(true, true, true, true);
    entry.pending = true;
  }

  /** The latest answer for `key`: true (partly in sight), false (hidden) or undefined (none yet). */
  occlusion(key) {
    return this.#queries.get(key)?.seen;
  }

  /** Drops the queries of keys not in `keys`. */
  keepOcclusion(keys) {
    for (const [key, entry] of this.#queries) {
      if (keys.has(key)) continue;
      this.gl.deleteQuery(entry.query);
      this.#queries.delete(key);
    }
  }

  /**
   * Draws a blended mesh (shadows, water). Call after all opaque meshes.
   * `unlit` = 1 uses the vertex colour as is (shadows), 0 applies lighting.
   */
  drawTransparent(handle, model, { alpha, unlit = 0, tint = [1, 1, 1] }) {
    const gl = this.gl;
    gl.enable(gl.BLEND);
    gl.depthMask(false);
    gl.enable(gl.POLYGON_OFFSET_FILL);
    gl.polygonOffset(-1, -2);
    gl.uniform1f(this.uniforms.u_alpha, alpha);
    gl.uniform1f(this.uniforms.u_unlit, unlit);
    this.draw(handle, model, tint);
    gl.uniform1f(this.uniforms.u_alpha, 1);
    gl.uniform1f(this.uniforms.u_unlit, 0);
    gl.disable(gl.POLYGON_OFFSET_FILL);
    gl.depthMask(true);
    gl.disable(gl.BLEND);
  }
}

function uniforms(gl, program, names) {
  return Object.fromEntries(names.map((name) => [name, gl.getUniformLocation(program, name)]));
}

function compile(gl, type, source) {
  const shader = gl.createShader(type);
  gl.shaderSource(shader, source);
  gl.compileShader(shader);
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) throw new Error(`Shader error: ${gl.getShaderInfoLog(shader)}`);
  return shader;
}

const IDENTITY = new Float32Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]);

function link(gl, vertex, fragment, bindings = {}) {
  const program = gl.createProgram();
  gl.attachShader(program, vertex);
  gl.attachShader(program, fragment);
  for (const [name, location] of Object.entries(bindings)) gl.bindAttribLocation(program, location, name);
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw new Error(`Program error: ${gl.getProgramInfoLog(program)}`);
  return program;
}
