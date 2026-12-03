export const vertexShader = `#version 300 es
in vec2 a_position;
out vec2 v_uv;

void main() {
  v_uv = a_position * 0.5 + 0.5;
  gl_Position = vec4(a_position, 0.0, 1.0);
}
`;
export const fragmentShader = `#version 300 es
precision highp float;

in vec2 v_uv;
out vec4 outColor;

uniform float u_time;
uniform vec2 u_resolution;
uniform vec2 u_mouse;

float hash(vec2 p) {
  return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
}

float noise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);

  float a = hash(i);
  float b = hash(i + vec2(1.0, 0.0));
  float c = hash(i + vec2(0.0, 1.0));
  float d = hash(i + vec2(1.0, 1.0));

  return mix(a, b, u.x) + (c - a) * u.y * (1.0 - u.x) + (d - b) * u.x * u.y;
}

float fbm(vec2 p) {
  float value = 0.0;
  float amplitude = 0.5;

  for (int i = 0; i < 4; i++) {
    value += amplitude * noise(p);
    p = p * 2.03 + vec2(19.7, 7.3);
    amplitude *= 0.5;
  }

  return value;
}

vec3 palette(float t) {
  vec3 a = vec3(0.08, 0.12, 0.28);
  vec3 b = vec3(0.35, 0.55, 0.85);
  vec3 c = vec3(0.95, 0.45, 0.75);
  vec3 d = vec3(1.0, 0.85, 0.45);

  vec3 first = mix(a, b, smoothstep(0.0, 0.45, t));
  vec3 second = mix(c, d, smoothstep(0.45, 1.0, t));
  return mix(first, second, smoothstep(0.35, 0.75, t));
}

void main() {
  vec2 uv = v_uv;
  vec2 p = uv * 2.0 - 1.0;
  p.x *= u_resolution.x / max(u_resolution.y, 1.0);

  float time = u_time * 0.12;
  vec2 warp = vec2(
    fbm(p * 1.6 + vec2(time, -time * 0.7)),
    fbm(p * 1.6 + vec2(-time * 0.8, time))
  );

  float field = fbm(p * 2.2 + warp * 2.4 + vec2(time * 0.6, 0.0));
  float waves = sin((field * 6.0 + length(p) * 2.0 - u_time * 0.35) * 3.14159) * 0.5 + 0.5;

  vec2 mouse = u_mouse * 2.0 - 1.0;
  mouse.x *= u_resolution.x / max(u_resolution.y, 1.0);
  float glow = smoothstep(0.85, 0.0, length(p - mouse));

  vec3 color = palette(field * 0.75 + waves * 0.25);
  color += glow * vec3(0.25, 0.35, 0.45);

  float vignette = smoothstep(1.35, 0.35, length(p));
  color *= 0.35 + vignette * 0.85;

  outColor = vec4(color, 1.0);
}
`;
