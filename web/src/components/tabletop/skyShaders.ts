const NOISE = /* glsl */ `
  uvec3 scramble(uvec3 v) {
    v = v * 1664525u + 1013904223u;
    v.x += v.y * v.z; v.y += v.z * v.x; v.z += v.x * v.y;
    v ^= v >> 16u;
    v.x += v.y * v.z; v.y += v.z * v.x; v.z += v.x * v.y;
    return v;
  }
  vec3 slope(ivec3 cell) { return vec3(scramble(uvec3(cell))) * (2.0 / 4294967295.0) - 1.0; }
  float corner(ivec3 cell, vec3 f, ivec3 o) { return dot(slope(cell + o), f - vec3(o)); }
  float noise(vec3 p) {
    ivec3 i = ivec3(floor(p));
    vec3 f = fract(p);
    vec3 u = f * f * f * (f * (f * 6.0 - 15.0) + 10.0);
    return mix(
      mix(mix(corner(i, f, ivec3(0, 0, 0)), corner(i, f, ivec3(1, 0, 0)), u.x),
          mix(corner(i, f, ivec3(0, 1, 0)), corner(i, f, ivec3(1, 1, 0)), u.x), u.y),
      mix(mix(corner(i, f, ivec3(0, 0, 1)), corner(i, f, ivec3(1, 0, 1)), u.x),
          mix(corner(i, f, ivec3(0, 1, 1)), corner(i, f, ivec3(1, 1, 1)), u.x), u.y), u.z);
  }
  const mat3 TURN = mat3(0.0, 0.8, 0.6, -0.8, 0.36, -0.48, -0.6, -0.48, 0.64);
  // Always zero. Direct3D unrolls loops of a known length, which takes seconds to compile.
  uniform int extra;
  float fbm(vec3 p, int octaves) {
    float sum = 0.0, size = 0.5;
    for (int i = 0; i < octaves + extra; i++) {
      sum += size * noise(p);
      p = TURN * p * 2.03 + 11.7;
      size *= 0.52;
    }
    return sum;
  }
  // Sharp creases, like the edges of gas fronts and dust lanes.
  float ridges(vec3 p, int octaves) {
    float sum = 0.0, size = 0.5;
    for (int i = 0; i < octaves + extra; i++) {
      float n = 1.0 - abs(noise(p)) * 2.0;
      sum += size * n * n;
      p = TURN * p * 2.07 + 5.3;
      size *= 0.5;
    }
    return sum;
  }
  // Breaks up 8-bit banding in the dark gradients.
  float grain(vec2 at) { return (float(scramble(uvec3(at, 9)).x) / 4294967295.0 - 0.5) / 255.0; }
`;

export const screenVertex = /* glsl */ `
  varying vec2 at;
  void main() {
    at = position.xy;
    gl_Position = vec4(position.xy, 0.0, 1.0);
  }
`;

export const skyBake = /* glsl */ `
  uniform int face;
  uniform float light;
  uniform vec3 pole, paper, haze;
  varying vec2 at;
  ${NOISE}
  vec3 facing() {
    if (face == 0) return vec3(1.0, -at.y, -at.x);
    if (face == 1) return vec3(-1.0, -at.y, at.x);
    if (face == 2) return vec3(at.x, 1.0, at.y);
    if (face == 3) return vec3(at.x, -1.0, -at.y);
    if (face == 4) return vec3(at.x, -at.y, 1.0);
    return vec3(-at.x, -at.y, -1.0);
  }
  float near(vec3 d, vec3 center, float tightness) { return exp((dot(d, normalize(center)) - 1.0) * tightness); }

  void main() {
    vec3 d = normalize(facing());
    // Loops rather than repeated calls: each call site is compiled again in full.
    vec3 warp;
    for (int i = 0; i < 3 + extra; i++) warp[i] = fbm(d * 1.9 + float(i) * 19.0, 4);
    vec3 w = d + warp * 0.6;
    vec2 smoke, crease;
    for (int i = 0; i < 2 + extra; i++) {
      smoke[i] = fbm(w * (2.6 + float(i) * 3.0) + 3.0, 6);
      crease[i] = ridges(w * (2.2 + float(i) * 1.7) + 9.0, 6);
    }

    // Milky Way: unresolved starlight, warm at the core, cut by dust.
    float h = dot(d, pole) + warp.x * 0.14;
    float band = exp(-h * h * 38.0);
    float core = near(d, vec3(0.75, 0.1, -0.62), 7.0);
    float clouds = clamp(0.5 + smoke.y * 1.5, 0.0, 1.6);
    vec3 color = band * (0.05 + core * 0.5) * clouds * clouds * clouds * 2.6
      * mix(vec3(0.34, 0.46, 0.9), vec3(1.0, 0.68, 0.42), clamp(core * 1.6, 0.0, 1.0));

    // Emission nebulae: hydrogen red, oxygen teal and blue reflection gas.
    float gas = max(0.0, smoke.x + 0.13);
    float fronts = crease.x * crease.x;
    float body = gas * gas * (0.35 + fronts * fronts * 9.0);
    float rose = near(d, vec3(-0.2, -0.5, -0.8), 16.0) + 0.9 * near(d, vec3(-0.95, 0.2, -0.2), 12.0)
      + near(d, vec3(0.75, 0.0, 0.7), 13.0);
    float teal = near(d, vec3(-0.5, -0.42, -0.74), 15.0) + 0.9 * near(d, vec3(-0.75, 0.05, -0.62), 14.0)
      + 0.9 * near(d, vec3(0.3, 0.05, 0.95), 11.0);
    float blue = near(d, vec3(0.3, -0.5, -0.8), 9.0) + near(d, vec3(-0.8, -0.1, 0.6), 8.0);
    color += body * (rose * vec3(1.5, 0.24, 0.3) + teal * vec3(0.06, 0.62, 0.8) + blue * vec3(0.16, 0.28, 1.0)) * 3.4;
    // Glowing skin where the gas is lit from inside.
    color += (rose + teal) * gas * pow(crease.x, 7.0) * vec3(1.6, 0.85, 0.5) * 3.0;
    color += haze * gas * gas * 0.05;

    // Cold dust swallows blue light first, so lanes redden towards their edges.
    float lanes = smoothstep(0.4, 0.85, crease.y);
    float dust = lanes * (exp(-h * h * 90.0) * 2.8 + (rose + teal) * 1.1);
    color *= exp(-dust * vec3(0.8, 1.2, 1.7));

    color = 1.0 - exp(-color * 1.25);
    float glow = max(color.r, max(color.g, color.b));
    vec3 night = pow(color, vec3(1.0 / 1.75)) * 0.8 + vec3(0.014, 0.016, 0.028);
    // Daylight keeps the same clouds as a pastel wash over the page colour.
    vec3 hue = color / max(glow, 0.001);
    vec3 day = paper * mix(vec3(1.0), 0.62 + 0.38 * hue, pow(glow, 0.55) * 0.9);
    gl_FragColor = vec4(mix(night, day, light) + grain(gl_FragCoord.xy), 1.0);
  }
`;

export const galaxyBake = /* glsl */ `
  uniform float seed, arms, twist;
  varying vec2 at;
  ${NOISE}
  void main() {
    float r = length(at);
    float turn = twist * log(r + 0.05);
    float angle = atan(at.y, at.x);
    float phase = arms * angle - turn;
    // Unwound frame: noise sampled here is sheared along the arms once wound back up.
    float back = angle - turn / arms;
    vec3 flow = vec3(cos(back) * r, sin(back) * r, seed);
    vec3 sheet = vec3(at, seed);

    phase += fbm(sheet * 3.2, 4) * 2.4;
    float arm = pow(0.5 + 0.5 * cos(phase), 2.0);
    float spur = 0.5 + 0.5 * cos(phase * 2.0 + 1.4);
    float disc = exp(-r * 3.4) * smoothstep(1.0, 0.45, r);
    float clumps = 0.55 + 1.5 * max(0.0, fbm(sheet * 9.0, 6) + 0.18);

    vec3 color = vec3(1.0, 0.76, 0.52) * (disc * 0.5 + exp(-r * r * 260.0) * 1.5 + exp(-r * 13.0) * 0.7);
    color += vec3(0.4, 0.58, 1.0) * disc * clumps * (arm * 2.7 + spur * 0.4) * smoothstep(0.03, 0.28, r);
    color += vec3(1.0, 0.26, 0.42) * disc * arm * pow(max(0.0, noise(sheet * 24.0) * 1.7), 2.0) * 7.0;
    color += vec3(0.75, 0.86, 1.0) * disc * arm * pow(max(0.0, noise(sheet * 62.0) * 1.7), 4.0) * 9.0;

    float inner = pow(0.5 + 0.5 * cos(phase + 1.25), 2.5);
    float dust = smoothstep(0.3, 0.9, ridges(flow * 5.0 + sheet * 3.0, 6)) * (0.35 + inner * 2.3);
    dust *= smoothstep(0.03, 0.14, r) * smoothstep(0.95, 0.4, r);
    color *= exp(-dust * vec3(1.0, 1.45, 2.0));

    color = pow(1.0 - exp(-color * 1.05), vec3(1.0 / 1.6)) * smoothstep(1.0, 0.6, r);
    gl_FragColor = vec4(color, max(color.r, max(color.g, color.b)));
  }
`;

// Every layer sits exactly on the far plane, behind the desk at any zoom.
export const skyVertex = /* glsl */ `
  varying vec3 ray;
  void main() {
    ray = position;
    gl_Position = (projectionMatrix * vec4(mat3(modelViewMatrix) * position, 1.0)).xyww;
  }
`;

export const skyShader = /* glsl */ `
  uniform samplerCube map;
  uniform vec3 base;
  uniform float fade;
  varying vec3 ray;
  ${NOISE}
  void main() {
    vec3 color = textureCube(map, ray).rgb;
    gl_FragColor = vec4(mix(base, color, fade) + grain(gl_FragCoord.xy), 1.0);
  }
`;

export const galaxyVertex = /* glsl */ `
  varying vec2 spot;
  void main() {
    spot = uv;
    gl_Position = (projectionMatrix * modelViewMatrix * vec4(position, 1.0)).xyww;
  }
`;

export const galaxyShader = /* glsl */ `
  uniform sampler2D map;
  uniform float power, fade, light;
  varying vec2 spot;
  void main() {
    vec4 texel = texture2D(map, spot);
    vec3 ink = mix(vec3(0.34, 0.32, 0.62), texel.rgb, 0.3);
    gl_FragColor = mix(vec4(texel.rgb * power, fade), vec4(ink, texel.a * 0.62 * power * fade), light);
  }
`;

export const starVertex = /* glsl */ `
  attribute vec3 direction, tint;
  attribute vec4 look;
  attribute vec2 shape;
  uniform vec2 resolution;
  uniform float clock;
  varying vec2 spot;
  varying vec3 color;
  varying float power, kind, ratio;
  void main() {
    kind = look.w;
    ratio = shape.y;
    color = tint;
    float s = sin(shape.x), c = cos(shape.x);
    spot = mat2(c, -s, s, c) * position.xy;
    // Two slow beats that never line up read as shimmer, not blinking.
    float shimmer = sin(clock * (0.9 + fract(look.z * 7.0)) + look.z) * sin(clock * 0.53 + look.z * 3.0);
    power = look.y * (kind > 1.5 ? 1.0 : 1.0 + 0.28 * shimmer);
    vec4 clip = projectionMatrix * vec4(mat3(modelViewMatrix) * direction, 1.0);
    clip.xy += position.xy * look.x * 2.0 / resolution * clip.w;
    gl_Position = clip.xyww;
  }
`;

export const starShader = /* glsl */ `
  uniform float fade, light;
  varying vec2 spot;
  varying vec3 color;
  varying float power, kind, ratio;
  void main() {
    float r = length(spot);
    float edge = max(0.0, 1.0 - r);
    float glow;
    float white = 0.0;
    if (kind > 1.5) {
      float oval = length(vec2(spot.x, spot.y / ratio));
      glow = exp(-oval * 5.0) * edge;
    } else if (kind > 0.5) {
      vec2 a = abs(spot);
      float cross = exp(-a.x * 85.0) * exp(-a.y * 4.6) + exp(-a.y * 85.0) * exp(-a.x * 4.6);
      white = exp(-r * r * 420.0);
      glow = white * 1.5 + exp(-r * 15.0) * 0.5 + cross * 0.75 * edge;
    } else {
      white = exp(-r * r * 9.0);
      glow = exp(-r * r * 4.5) * edge;
      white *= 0.45;
    }
    float amount = clamp(glow * power, 0.0, 1.0) * fade;
    vec3 shine = mix(color, vec3(1.0), clamp(white, 0.0, 1.0));
    gl_FragColor = mix(vec4(shine * amount, 1.0), vec4(0.36, 0.34, 0.6, amount * 0.55), light);
  }
`;
