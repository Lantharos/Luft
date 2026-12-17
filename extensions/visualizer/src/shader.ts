export const BANDS = 24;

export const STYLES = { glow: 0, wave: 1, bars: 2 } as const;

export type Style = keyof typeof STYLES;

export const DECLARATIONS = `
uniform float vis_bands[${BANDS}];
uniform vec4 vis_strip[6];
uniform vec4 vis_moment;
uniform vec3 vis_color;

#define vis_across vis_strip[0].xy
#define vis_along vis_strip[0].zw
#define vis_rise_start vis_strip[1].x
#define vis_along_start vis_strip[1].y
#define vis_length vis_strip[1].z
#define vis_depth vis_strip[1].w
#define vis_shared_ends vis_strip[2].xy
#define vis_bar_count vis_strip[2].z
#define vis_piece_count vis_strip[2].w

#define vis_level vis_moment.x
#define vis_time vis_moment.y
#define vis_strength vis_moment.z
#define vis_style vis_moment.w

const float VIS_MITER_SOFTNESS = 48.0;

float vis_surface(float x, float rise, float half_width) {
  float distance_to_edge = rise;
  for (int i = 0; i < 3; i++) {
    if (float(i) >= vis_piece_count) break;
    vec4 piece = vis_strip[3 + i];
    float side = max(piece.x - x, x - piece.y);
    float radius = piece.w;
    float above = rise - piece.z;
    if (half_width > 0.0) {
      if (side >= half_width) continue;
      float inset = max(0.0, side - half_width + radius);
      above += radius - sqrt(max(0.0, radius * radius - inset * inset));
    } else {
      vec2 q = vec2(side, above) + radius;
      above = min(max(q.x, q.y), 0.0) + length(max(q, 0.0)) - radius;
    }
    distance_to_edge = min(distance_to_edge, above);
  }
  return distance_to_edge;
}

// Bass sits in the middle and the highs reach out to both edges, so the shape stays balanced
float vis_spectrum(float x) {
  float along = abs(x / vis_length - 0.5) * 2.0;
  float position = along * ${BANDS - 1}.0;
  int first = int(max(floor(position) - 1.0, 0.0));
  int last = int(min(floor(position) + 2.0, ${BANDS - 1}.0));
  float total = 0.0;
  float weight = 0.0;
  for (int i = first; i <= last; i++) {
    float offset = position - float(i);
    float w = max(0.0, 1.0 - offset * offset / 4.0);
    w *= w;
    total += vis_bands[i] * w;
    weight += w;
  }
  return total / max(weight, 0.0001);
}

// Two bands meeting at a corner each paint their side of the diagonal, and fade across it into one another
float vis_mitered(float from_end, float rise, float adjacent) {
  return max(1.0 - adjacent, clamp(0.5 + (from_end - max(rise, 0.0)) / VIS_MITER_SOFTNESS, 0.0, 1.0));
}

// Partly additive, so the glow lights up the wallpaper instead of covering it
vec4 vis_paint(float alpha, float rise, float x, float vis_height) {
  float a = clamp(alpha, 0.0, 0.9) * (1.0 - smoothstep(vis_height * 0.55, vis_height, rise));
  a *= vis_mitered(x, rise, vis_shared_ends.x) * vis_mitered(vis_length - x, rise, vis_shared_ends.y);
  return vec4(vis_color * a, a * 0.6);
}
`;

export const SHADER = `
float from_edge = dot(vis_across, layer_position) + vis_rise_start;
float x = dot(vis_along, layer_position) + vis_along_start;
float width = vis_length / vis_bar_count;
float centre = (floor(x / width) + 0.5) * width;
float half_width = width * 0.22;
bool bars = vis_style > 1.5;
float rise = vis_surface(bars ? centre : x, from_edge, bars ? half_width : 0.0);
float vis_height = max(1.0, vis_depth - (from_edge - rise));
if (vis_style < 0.5) {
  float s = vis_spectrum(x);
  float ripple = 1.0 + 0.05 * sin(x * 0.006 + vis_time * 0.9) + 0.03 * sin(x * 0.017 - vis_time * 1.7);
  float reach = vis_height * (0.09 + 0.91 * s) * ripple;
  float height = max(rise, 0.0);
  float glow = exp(-1.8 * height / max(reach, 1.0));
  float base = exp(-height / (vis_height * 0.06)) * (0.3 + 0.7 * vis_level);
  layer_color = vis_paint((glow * (0.35 + 0.65 * s) + 0.35 * base) * vis_strength, rise, x, vis_height);
} else if (vis_style < 1.5) {
  float s = vis_spectrum(x);
  float sway = sin(x * 0.004 + vis_time * 1.3) * 0.08 + sin(x * 0.011 - vis_time * 0.7) * 0.05;
  float crest = vis_height * (0.05 + 0.75 * s) * (1.0 + sway);
  float echo = vis_height * (0.035 + 0.5 * s) * (1.0 - sway * 1.6);
  float line = 1.0 - smoothstep(0.0, 2.2, abs(rise - crest));
  float faint = (1.0 - smoothstep(0.0, 1.6, abs(rise - echo))) * 0.45;
  float fill = rise >= 0.0 && rise < crest ? 0.18 * (1.0 - rise / max(crest, 1.0)) : 0.0;
  layer_color = vis_paint((max(line, faint) * 0.85 + fill) * vis_strength, rise, x, vis_height);
} else {
  float s = vis_spectrum(centre);
  float top = vis_height * (0.025 + 0.875 * s);
  float radius = min(half_width, top * 0.5);
  vec2 q = abs(vec2(x - centre, rise - (top - radius) * 0.5)) - vec2(half_width, (top + radius) * 0.5) + radius;
  float outside = length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - radius;
  float shape = rise < 0.0 ? 0.0 : 1.0 - smoothstep(-0.8, 0.8, outside);
  float shade = 0.45 + 0.55 * (1.0 - rise / max(top, 1.0));
  layer_color = vis_paint(shape * shade * 0.7 * vis_strength, rise, x, vis_height);
}
`;
