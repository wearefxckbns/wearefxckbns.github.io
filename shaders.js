export const backgroundVertexShader = `#version 300 es
in vec2 a_position;
out vec2 v_uv;

void main() {
  v_uv = a_position * 0.5 + 0.5;
  gl_Position = vec4(a_position, 0.0, 1.0);
}
`;
export const backgroundFragmentShader = `#version 300 es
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
  vec3 a = vec3(0.03, 0.06, 0.18);
  vec3 b = vec3(0.16, 0.38, 0.85);
  vec3 c = vec3(0.85, 0.28, 0.72);
  vec3 d = vec3(1.25, 0.82, 0.32);

  vec3 first = mix(a, b, smoothstep(0.0, 0.45, t));
  vec3 second = mix(c, d, smoothstep(0.45, 1.0, t));
  return mix(first, second, smoothstep(0.35, 0.75, t));
}

void main() {
  vec2 p = v_uv * 2.0 - 1.0;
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
  color += glow * vec3(0.45, 0.65, 0.9);

  float vignette = smoothstep(1.35, 0.35, length(p));
  color *= 0.3 + vignette * 0.95;

  outColor = vec4(color, 1.0);
}
`;
export const objectVertexShader = `#version 300 es
in vec3 a_position;
in vec3 a_normal;
in vec3 a_color;

uniform mat4 u_mvp;
uniform mat4 u_model;

out vec3 v_normal;
out vec3 v_worldPosition;
out vec3 v_color;

void main() {
  vec4 worldPosition = u_model * vec4(a_position, 1.0);
  v_worldPosition = worldPosition.xyz;
  v_normal = normalize(mat3(u_model) * a_normal);
  v_color = a_color;
  gl_Position = u_mvp * vec4(a_position, 1.0);
}
`;
export const objectFragmentShader = `#version 300 es
precision highp float;

in vec3 v_normal;
in vec3 v_worldPosition;
in vec3 v_color;

uniform vec3 u_cameraPosition;
uniform float u_time;

out vec4 outColor;

void main() {
  vec3 normal = normalize(v_normal);
  vec3 viewDirection = normalize(u_cameraPosition - v_worldPosition);

  vec3 lightDirection = normalize(vec3(0.45, 0.75, 0.65));
  float diffuse = max(dot(normal, lightDirection), 0.0);

  vec3 halfway = normalize(lightDirection + viewDirection);
  float specular = pow(max(dot(normal, halfway), 0.0), 42.0);

  float rim = pow(1.0 - max(dot(normal, viewDirection), 0.0), 2.4);
  float pulse = 0.94 + 0.06 * sin(u_time * 1.2);
  vec3 gradient = 0.5 + 0.5 * sin(v_worldPosition * 2.2 + u_time * 0.35);

  vec3 color = v_color * (0.22 + diffuse * 1.15) * pulse;
  color += gradient * 0.05;
  color += specular * vec3(0.5, 0.48, 0.45);
  color += rim * vec3(0.5, 0.65, 1.0);

  outColor = vec4(color, 1.0);
}
`;
export const tonemapVertexShader = `#version 300 es
in vec2 a_position;
out vec2 v_uv;

void main() {
  v_uv = a_position * 0.5 + 0.5;
  gl_Position = vec4(a_position, 0.0, 1.0);
}
`;
export const tonemapFragmentShader = `#version 300 es
precision highp float;

in vec2 v_uv;
out vec4 outColor;

uniform sampler2D u_texture;
uniform float u_hdrMode;
uniform float u_exposure;

vec3 aces(vec3 color) {
  return clamp((color * (2.51 * color + 0.03)) / (color * (2.43 * color + 0.59) + 0.14), 0.0, 1.0);
}

vec3 toBt2020(vec3 color) {
  mat3 bt2020Matrix = mat3(
    0.6274, 0.0691, 0.0164,
    0.3293, 0.9195, 0.0880,
    0.0433, 0.0114, 0.8956
  );
  return bt2020Matrix * color;
}

vec3 pqStyleCurve(vec3 color) {
  vec3 mapped = color / (1.0 + color);
  return pow(clamp(mapped, 0.0, 1.0), vec3(0.42));
}

void main() {
  vec3 color = texture(u_texture, v_uv).rgb;

  if (u_hdrMode > 0.5 && u_hdrMode < 1.5) {
    color = aces(color * 1.15);
    color = pow(color, vec3(1.0 / 2.2));
  } else if (u_hdrMode > 1.5 && u_hdrMode < 2.5) {
    color = pqStyleCurve(toBt2020(color * 1.2));
  } else if (u_hdrMode > 2.5) {
    color = pqStyleCurve(toBt2020(color * u_exposure));
    color = aces(color * 1.08);
    color = pow(color, vec3(1.0 / 2.2));
  } else {
    color = clamp(color, 0.0, 1.0);
  }

  outColor = vec4(color, 1.0);
}
`;
