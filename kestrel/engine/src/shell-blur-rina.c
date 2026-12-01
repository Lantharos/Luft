/* shell-blur-rina.c
 *
 * The bend along the edge of Rina glass started as a GLSL port of liquidass
 * 0.1.1b (Tweak.mm kShaderSrc) from Liquid (Gl)ass by winaviation
 * (https://github.com/winaviation-tweaks/liquid-ass), by way of Blur my
 * Shell's Liquid Glass effect (https://github.com/aunetx/blur-my-shell).
 *
 * The copyright holder explicitly granted, in email and in pull request #987
 * (2026-09-10), that this ported shader file may be re-licensed and
 * redistributed under the GNU GPL v3 for Blur my Shell, with the same rights
 * extending to anyone who reuses it from this repository. The original
 * upstream project remains licensed under CC BY-NC 4.0
 * (https://creativecommons.org/licenses/by-nc/4.0/).
 *
 * The widened bend around rounded corners is Blur my Shell's, not part of
 * the original shader.
 *
 * This program is free software: you can redistribute it and/or modify
 * it under the terms of the GNU General Public License as published by
 * the Free Software Foundation, either version 3 of the License, or
 * (at your option) any later version.
 *
 * This program is distributed in the hope that it will be useful,
 * but WITHOUT ANY WARRANTY; without even the implied warranty of
 * MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE.  See the
 * GNU General Public License for more details.
 *
 * You should have received a copy of the GNU General Public License
 * along with this program.  If not, see <http://www.gnu.org/licenses/>.
 *
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

#include "shell-blur-rina.h"

#include <string.h>

#include "st.h"

#define LENSES 16

static const char *rina_globals =
"vec2 rina_nudge = vec2(0.0);\n";

static const char *rina_declarations =
"uniform float rina;\n"
"uniform vec4 surface_map;\n"

"uniform sampler2D rina_texture;\n"
"uniform vec4 rina_sample_map;\n"
"uniform vec4 rina_sample_bounds;\n"
"uniform vec4 rina_sharp_map;\n"
"uniform vec4 rina_sharp_bounds;\n"
"uniform float rina_frost;\n"
"uniform vec4 rina_open;\n"
"uniform vec4 rina_room;\n"
"uniform int rina_lens_count;\n"
"uniform vec4 rina_lens_box[" G_STRINGIFY (LENSES) "];\n"
"uniform vec4 rina_lens_clip[" G_STRINGIFY (LENSES) "];\n"
"uniform vec2 rina_lens_shape[" G_STRINGIFY (LENSES) "];\n"
"const float RINA_BEZEL_SHARE = " G_STRINGIFY (SHELL_BLUR_RINA_BEZEL_SHARE) ";\n"
"const float RINA_BEZEL_MIN = " G_STRINGIFY (SHELL_BLUR_RINA_BEZEL_MIN) ";\n"
"const float RINA_BEZEL_MAX = " G_STRINGIFY (SHELL_BLUR_RINA_BEZEL_MAX) ";\n"
"const float RINA_BEZEL_FIT = " G_STRINGIFY (SHELL_BLUR_RINA_BEZEL_FIT) ";\n"
"const float RINA_REACH = " G_STRINGIFY (SHELL_BLUR_RINA_REACH) ";\n"
"const float RINA_BODY_SHARE = " G_STRINGIFY (SHELL_BLUR_RINA_BODY_SHARE) ";\n"
"const float RINA_BODY_MAX = " G_STRINGIFY (SHELL_BLUR_RINA_BODY_MAX) ";\n"
"const float RINA_BODY_PEAK = 0.8443;\n"
"const float RINA_BODY_SWELL = " G_STRINGIFY (SHELL_BLUR_RINA_BODY_SWELL) ";\n"
"const float RINA_BODY_CREST = " G_STRINGIFY (SHELL_BLUR_RINA_BODY_CREST) ";\n"
"const float RINA_INNER_BEZEL_MIN = 5.0;\n"
"const float RINA_INNER_BEZEL_MAX = 10.0;\n"
"const float RINA_INNER_REACH = 1.2;\n"
"const float RINA_DISPERSION = " G_STRINGIFY (SHELL_BLUR_RINA_DISPERSION) ";\n"
"const float RINA_WIDEST_FRINGE = " G_STRINGIFY (SHELL_BLUR_RINA_WIDEST_FRINGE) ";\n"
"const float RINA_IOR = 1.5;\n"
"const float RINA_THICKNESS = 0.6;\n"
"const float RINA_PROFILE_PEAK = 0.985;\n"
"const float RINA_CLOSED = 10000.0;\n"
"const vec2 RINA_LIGHT = vec2(-0.7071, -0.7071);\n"
"const float RINA_RIM = 1.2;\n"
"const float RINA_FOCUS = 3.0;\n"
"const float RINA_SWEEP = 1.5;\n"
"const float RINA_RETURN = 0.6;\n"
"const float RINA_AMBIENT = 0.1;\n"
"const float RINA_SHINE = 0.5;\n"
"const float RINA_INNER_SHINE = 0.46;\n"
"const float RINA_GLOW = 0.78;\n"
"const float RINA_GLOW_CHROMA = 1.3;\n"
"const float RINA_WHITE = 0.08;\n"
"const float RINA_GROOVE = 0.23;\n"
"const float RINA_FRESNEL = 0.3;\n"
"vec4 rina_edge;\n"
"vec3 rina_lens;\n"
"vec4 rina_inner;\n"
"float rina_inner_bezel;\n"
"vec2 rina_inner_aim;\n"
"vec2 rina_normal;\n"
"vec2 rina_point;\n"
"vec2 rina_half;\n"
"float rina_reach;\n"
"float rina_rise;\n"
"vec4 rina_sample (vec2 position) {\n"
"  vec2 uv = rina_sample_map.xy + position * rina_sample_map.zw;\n"
"  return texture2D(rina_texture, clamp(uv, rina_sample_bounds.xy, rina_sample_bounds.zw));\n"
"}\n"
"vec4 rina_sharp (vec2 position) {\n"
"  vec2 uv = rina_sharp_map.xy + position * rina_sharp_map.zw;\n"
"  return texture2D(cogl_sampler" G_STRINGIFY (SHELL_BLUR_RINA_SHARP_LAYER) ",\n"
"                   clamp(uv, rina_sharp_bounds.xy, rina_sharp_bounds.zw));\n"
"}\n"
"float rina_luma (vec3 color) {\n"
"  return dot(color, vec3(0.2126, 0.7152, 0.0722));\n"
"}\n"
"float rina_box (vec2 q, float radius) {\n"
"  return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - radius;\n"
"}\n"
"vec2 rina_outward (vec2 p, vec2 core, vec2 q) {\n"
"  vec2 delta = p - clamp(p, -core, core);\n"
"  return dot(delta, delta) > 1e-6 ? normalize(delta) :\n"
"    (q.x > q.y ? vec2(sign(p.x), 0.0) : vec2(0.0, sign(p.y)));\n"
"}\n"
"vec3 rina_band_edge (vec2 p, float radius, float band, float distance, vec2 normal) {\n"
"  vec2 core = max(rina_half - vec2(band), vec2(0.0));\n"
"  vec2 delta = max(abs(p) - core, vec2(0.0));\n"
"  float reach = length(delta);\n"
"  if (reach < 0.001)\n"
"    return vec3(distance, normal);\n"
"  vec2 ray = delta / reach;\n"
"  vec2 side_hits = (rina_half - core) / max(ray, vec2(0.0001));\n"
"  float hit = min(side_hits.x, side_hits.y);\n"
"  vec2 arc_center = rina_half - vec2(radius);\n"
"  vec2 point = core + ray * hit;\n"
"  if (point.x > arc_center.x && point.y > arc_center.y) {\n"
"    vec2 from_arc = core - arc_center;\n"
"    float b = dot(from_arc, ray);\n"
"    hit = -b + sqrt(max(b * b - dot(from_arc, from_arc) + radius * radius, 0.0));\n"
"  }\n"
"  return vec3(max(hit - reach, 0.0), sign(p) * ray);\n"
"}\n"
"vec4 rina_find_edge () {\n"
"  vec4 grown = (1.0 - rina_open) * RINA_CLOSED;\n"
"  rina_half = (surface_size + grown.xy + grown.zw) * 0.5;\n"
"  rina_point = surface_position + grown.xy - rina_half;\n"
"  float narrow = min(surface_size.x, surface_size.y);\n"
"  float r = min(corner_radius, narrow * 0.5);\n"
"  vec2 core = max(rina_half - vec2(r), vec2(0.0));\n"
"  vec2 q = abs(rina_point) - core;\n"
"  float d = rina_box(q, r);\n"
"  rina_normal = rina_outward(rina_point, core, q);\n"
"  float band = min(clamp(r * RINA_BEZEL_SHARE, RINA_BEZEL_MIN, RINA_BEZEL_MAX), narrow * RINA_BEZEL_FIT);\n"
"  rina_lens = rina_band_edge(rina_point, r, band, max(-d, 0.0), rina_normal);\n"
"  return vec4(max(-d, 0.0), band, rina_normal);\n"
"}\n"
"void rina_find_inner () {\n"
"  rina_inner = vec4(1.0, 0.0, 0.0, 0.0);\n"
"  rina_inner_bezel = 1.0;\n"
"  for (int i = 0; i < " G_STRINGIFY (LENSES) "; i++) {\n"
"    if (i >= rina_lens_count)\n"
"      break;\n"
"    vec4 box = rina_lens_box[i];\n"
"    vec4 clip = rina_lens_clip[i];\n"
"    vec2 p = surface_position - box.xy;\n"
"    vec2 outside = abs(p) - box.zw;\n"
"    if (max(outside.x, outside.y) >= 1.0 ||\n"
"        any(lessThan(surface_position, clip.xy)) || any(greaterThan(surface_position, clip.zw)))\n"
"      continue;\n"
"    float narrow = min(box.z, box.w);\n"
"    float r = min(rina_lens_shape[i].x, narrow);\n"
"    vec2 core = box.zw - vec2(r);\n"
"    vec2 q = abs(p) - core;\n"
"    float d = rina_box(q, r);\n"
"    float covered = clamp(0.5 - d * rina, 0.0, 1.0);\n"
"    if (covered <= 0.0)\n"
"      continue;\n"
"    rina_inner = vec4(max(-d, 0.0), rina_outward(p, core, q), rina_lens_shape[i].y * covered);\n"
"    rina_inner_aim = p / box.zw;\n"
"    rina_inner_bezel = min(clamp(r * RINA_BEZEL_SHARE, RINA_INNER_BEZEL_MIN, RINA_INNER_BEZEL_MAX), narrow);\n"
"    break;\n"
"  }\n"
"}\n"
"float rina_deflect (float slope) {\n"
"  float leaving = slope * inversesqrt(1.0 + slope * slope) / RINA_IOR;\n"
"  float turned = leaving * inversesqrt(1.0 - leaving * leaving);\n"
"  return (slope - turned) / (1.0 + slope * turned);\n"
"}\n"
"vec2 rina_profile (float inside, float bezel) {\n"
"  float s = 1.0 - clamp(inside / bezel, 0.004, 1.0);\n"
"  float height = pow(1.0 - s * s * s * s, 0.25);\n"
"  return vec2(height, s * s * s / max(height * height * height, 1e-4));\n"
"}\n"
"vec2 rina_bend (float inside, float bezel, vec2 normal) {\n"
"  vec2 profile = rina_profile(inside, bezel);\n"
"  return normal * rina_deflect(profile.y) * (RINA_THICKNESS + profile.x) / RINA_PROFILE_PEAK * bezel;\n"
"}\n"
"vec2 rina_body () {\n"
"  vec4 grown = (1.0 - rina_open) * vec4(surface_size, surface_size);\n"
"  vec2 extent = (surface_size + grown.xy + grown.zw) * 0.5;\n"
"  vec2 p = surface_position + grown.xy - extent;\n"
"  vec2 q = min(abs(p) / extent, vec2(1.0));\n"
"  vec2 cubed = q * q * q;\n"
"  vec2 rise = sign(p) * cubed / extent;\n"
"  vec2 swell = sign(p) * q / extent;\n"
"  float amplitude = min(min(extent.x, extent.y) * RINA_BODY_SHARE, RINA_BODY_MAX);\n"
"  rina_reach = amplitude * RINA_BODY_CREST + rina_edge.y * RINA_REACH;\n"
"  rina_rise = 0.0;\n"
"  if (dot(swell, swell) < 1e-12)\n"
"    return vec2(0.0);\n"
"  float s = min(sqrt(sqrt(dot(cubed, q))), 0.999);\n"
"  rina_rise = s;\n"
"  float height = pow(1.0 - s * s * s, 1.0 / 3.0);\n"
"  float slope = s * s / (height * height);\n"
"  float round_ = min(dot(q, q), 1.0);\n"
"  vec2 lens = dot(rise, rise) < 1e-12 ? vec2(0.0) :\n"
"    normalize(rise) * rina_deflect(slope) * (RINA_THICKNESS + height) / RINA_BODY_PEAK;\n"
"  return (lens + normalize(swell) * RINA_BODY_SWELL * round_ * (1.0 - round_)) * amplitude;\n"
"}\n"
"vec2 rina_fit (vec2 shift) {\n"
"  vec2 start = (rina_sharp_bounds.xy - rina_sharp_map.xy) / rina_sharp_map.zw;\n"
"  vec2 end = (rina_sharp_bounds.zw - rina_sharp_map.xy) / rina_sharp_map.zw;\n"
"  vec4 room = min(rina_room, vec4(-start, end - surface_size));\n"
"  vec2 side = mix(room.xy, room.zw, step(0.0, shift));\n"
"  return shift * clamp(side / rina_reach, 0.0, 1.0);\n"
"}\n"
"vec4 rina_refract () {\n"
"  vec2 shift = rina_fit(rina_body() + rina_bend(rina_lens.x, rina_edge.y, rina_lens.yz) * RINA_REACH) +\n"
"    rina_bend(rina_inner.x, rina_inner_bezel, rina_inner.yz) * RINA_INNER_REACH * rina_inner.w;\n"
"  vec2 at = surface_position + rina_nudge * surface_map.zw + shift;\n"
"  vec2 fringe = shift * min(RINA_DISPERSION, RINA_WIDEST_FRINGE / max(length(shift), 0.001));\n"
"  vec4 green = rina_sharp(at);\n"
"  vec4 color = vec4(rina_sharp(at - fringe).r, green.g, rina_sharp(at + fringe).b, green.a);\n"
"  if (rina_frost > 0.0)\n"
"    color = mix(color, rina_sample(at), rina_frost * (1.0 - pow(rina_rise, 4.0)));\n"
"  return color;\n"
"}\n"
"vec3 rina_fresnel (vec3 color, float inside, float bezel, float strength) {\n"
"  float slope = rina_profile(inside, bezel).y;\n"
"  float facing = inversesqrt(1.0 + slope * slope);\n"
"  float grazing = pow(1.0 - facing, 5.0);\n"
"  return mix(color, vec3(1.0), grazing * strength);\n"
"}\n"
"vec3 rina_rim (vec3 color, float inside, vec2 normal, vec2 aim, float shine) {\n"
"  float width = max(RINA_RIM, 1.5 / rina);\n"
"  if (inside > width * 4.0)\n"
"    return color;\n"
"  float facing = dot(normalize(normal + aim * RINA_SWEEP), RINA_LIGHT);\n"
"  float lobe = pow(abs(facing), RINA_FOCUS) * (facing > 0.0 ? 1.0 : RINA_RETURN);\n"
"  float line = clamp(1.0 - inside / width, 0.0, 1.0) +\n"
"    0.21 * clamp(1.0 - inside / (4.0 * width), 0.0, 1.0);\n"
"  float luma = rina_luma(color);\n"
"  float groove = smoothstep(0.5 * width, 1.5 * width, inside) *\n"
"    (1.0 - smoothstep(1.5 * width, 3.5 * width, inside));\n"
"  float shade = groove * RINA_GROOVE * smoothstep(0.45, 0.85, luma) * (1.0 - lobe) * shine;\n"
"  color = mix(vec3(luma), color, 1.0 + shade) * (1.0 - shade);\n"
"  float peak = max(max(color.r, color.g), color.b);\n"
"  vec3 hue = mix(vec3(1.0), color / max(peak, 0.001), smoothstep(0.0, 0.08, peak));\n"
"  hue = mix(vec3(rina_luma(hue)), hue, RINA_GLOW_CHROMA);\n"
"  vec3 glare = mix(mix(color, hue, RINA_GLOW), vec3(1.0), RINA_WHITE * lobe * lobe);\n"
"  float lit = line * mix(RINA_AMBIENT, 1.0, lobe) * shine;\n"
"  return clamp(mix(color, glare, min(lit, 1.0)), 0.0, 1.0);\n"
"}\n"
"vec3 rina_light (vec3 color) {\n"
"  color = rina_fresnel(color, rina_lens.x, rina_edge.y, RINA_FRESNEL);\n"
"  if (rina_open == vec4(1.0))\n"
"    color = rina_rim(color, rina_edge.x, rina_normal, rina_point / rina_half, RINA_SHINE);\n"
"  if (rina_inner.w > 0.0) {\n"
"    color = rina_fresnel(color, rina_inner.x, rina_inner_bezel, RINA_FRESNEL * rina_inner.w);\n"
"    color = rina_rim(color, rina_inner.x, rina_inner.yz, rina_inner_aim, RINA_INNER_SHINE * rina_inner.w);\n"
"  }\n"
"  return color;\n"
"}\n";

static const char *rina_refraction =
"  if (rina > 0.0) {\n"
"    rina_edge = rina_find_edge();\n"
"    rina_find_inner();\n"
"    cogl_color_out = rina_refract() * cogl_color_in;\n"
"  }\n";

static const char *rina_lighting =
"  if (rina > 0.0 && cogl_color_out.a > 0.0)\n"
"    cogl_color_out.rgb = rina_light(cogl_color_out.rgb / cogl_color_out.a) *\n"
"                         cogl_color_out.a;\n";

float
shell_blur_rina_reach (float corner_radius,
                       float width,
                       float height)
{
  float narrow = MIN (width, height);
  float radius = MIN (corner_radius, narrow / 2.f);
  float bezel = MIN (CLAMP (radius * SHELL_BLUR_RINA_BEZEL_SHARE,
                            SHELL_BLUR_RINA_BEZEL_MIN, SHELL_BLUR_RINA_BEZEL_MAX),
                     narrow * SHELL_BLUR_RINA_BEZEL_FIT);

  float body = MIN (narrow * SHELL_BLUR_RINA_BODY_SHARE, SHELL_BLUR_RINA_BODY_MAX) *
    SHELL_BLUR_RINA_BODY_CREST;

  return body + bezel * SHELL_BLUR_RINA_REACH + SHELL_BLUR_RINA_WIDEST_FRINGE;
}

void
shell_blur_rina_add_refraction (CoglPipeline *pipeline)
{
  static CoglSnippet *globals;
  static CoglSnippet *snippet;

  if (!snippet)
    {
      globals = cogl_snippet_new (COGL_SNIPPET_HOOK_FRAGMENT_GLOBALS, rina_globals, NULL);
      snippet = cogl_snippet_new (COGL_SNIPPET_HOOK_FRAGMENT, rina_declarations, rina_refraction);
    }

  cogl_pipeline_set_layer_null_texture (pipeline, SHELL_BLUR_RINA_SHARP_LAYER);
  cogl_pipeline_set_layer_filters (pipeline, SHELL_BLUR_RINA_SHARP_LAYER,
                                   COGL_PIPELINE_FILTER_LINEAR, COGL_PIPELINE_FILTER_LINEAR);
  cogl_pipeline_set_layer_wrap_mode (pipeline, SHELL_BLUR_RINA_SHARP_LAYER,
                                     COGL_PIPELINE_WRAP_MODE_CLAMP_TO_EDGE);
  cogl_pipeline_set_layer_combine (pipeline, SHELL_BLUR_RINA_SHARP_LAYER,
                                   "RGBA = REPLACE(PREVIOUS)", NULL);
  cogl_pipeline_add_snippet (pipeline, globals);
  cogl_pipeline_add_snippet (pipeline, snippet);
}

void
shell_blur_rina_add_lighting (CoglPipeline *pipeline)
{
  static CoglSnippet *snippet;

  if (!snippet)
    snippet = cogl_snippet_new (COGL_SNIPPET_HOOK_FRAGMENT, NULL, rina_lighting);

  cogl_pipeline_add_snippet (pipeline, snippet);
  cogl_pipeline_set_uniform_1i (pipeline,
                                cogl_pipeline_get_uniform_location (pipeline, "rina_texture"),
                                0);
}

static void
box_within (ClutterActor          *actor,
            ClutterActor          *surface,
            const ClutterActorBox *box,
            ClutterActorBox       *within)
{
  graphene_point3d_t start = GRAPHENE_POINT3D_INIT (box->x1, box->y1, 0.f);
  graphene_point3d_t end = GRAPHENE_POINT3D_INIT (box->x2, box->y2, 0.f);

  clutter_actor_apply_relative_transform_to_point (actor, surface, &start, &start);
  clutter_actor_apply_relative_transform_to_point (actor, surface, &end, &end);
  *within = (ClutterActorBox) { start.x, start.y, end.x, end.y };
}

static gboolean
view_box (ClutterActor    *actor,
          ClutterActorBox *box)
{
  StAdjustment *horizontal, *vertical;
  ClutterActorBox allocation;
  float x, y;

  if (!ST_IS_VIEWPORT (actor) || !st_viewport_get_clip_to_view (ST_VIEWPORT (actor)))
    return FALSE;

  st_scrollable_get_adjustments (ST_SCROLLABLE (actor), &horizontal, &vertical);
  if (!horizontal && !vertical)
    return FALSE;

  clutter_actor_get_allocation_box (actor, &allocation);
  st_theme_node_get_content_box (st_widget_get_theme_node (ST_WIDGET (actor)), &allocation, box);
  x = (horizontal ? st_adjustment_get_value (horizontal) : 0.f) - allocation.x1;
  y = (vertical ? st_adjustment_get_value (vertical) : 0.f) - allocation.y1;
  box->x1 += x;
  box->x2 += x;
  box->y1 += y;
  box->y2 += y;
  return TRUE;
}

static void
clip_within (ClutterActor    *lens,
             ClutterActor    *surface,
             ClutterActorBox *clip)
{
  ClutterActor *ancestor;

  clutter_actor_get_size (surface, &clip->x2, &clip->y2);
  clip->x1 = 0.f;
  clip->y1 = 0.f;
  for (ancestor = clutter_actor_get_parent (lens); ancestor != surface;
       ancestor = clutter_actor_get_parent (ancestor))
    {
      ClutterActorBox view, shown;

      if (!view_box (ancestor, &view))
        continue;

      box_within (ancestor, surface, &view, &shown);
      clip->x1 = MAX (clip->x1, shown.x1);
      clip->y1 = MAX (clip->y1, shown.y1);
      clip->x2 = MIN (clip->x2, shown.x2);
      clip->y2 = MIN (clip->y2, shown.y2);
    }
}

static unsigned int
place_lenses (ClutterActor *surface,
              GPtrArray    *lenses,
              float        *boxes,
              float        *clips,
              float        *shapes)
{
  unsigned int count = 0;
  unsigned int i;

  for (i = 0; i < lenses->len && count < LENSES; i++)
    {
      ClutterActor *lens = g_ptr_array_index (lenses, i);
      ClutterActorBox own = { 0 }, box, clip;
      StThemeNode *node;

      if (!clutter_actor_is_mapped (lens) || !clutter_actor_contains (surface, lens))
        continue;

      clutter_actor_get_size (lens, &own.x2, &own.y2);
      if (own.x2 <= 0.f || own.y2 <= 0.f)
        continue;

      box_within (lens, surface, &own, &box);
      clip_within (lens, surface, &clip);
      if (MAX (clip.x1, box.x1) >= MIN (clip.x2, box.x2) ||
          MAX (clip.y1, box.y1) >= MIN (clip.y2, box.y2))
        continue;

      node = st_widget_get_theme_node (ST_WIDGET (lens));
      boxes[count * 4] = (box.x1 + box.x2) / 2.f;
      boxes[count * 4 + 1] = (box.y1 + box.y2) / 2.f;
      boxes[count * 4 + 2] = (box.x2 - box.x1) / 2.f;
      boxes[count * 4 + 3] = (box.y2 - box.y1) / 2.f;
      memcpy (&clips[count * 4], &clip, sizeof (ClutterActorBox));
      shapes[count * 2] = st_theme_node_get_border_radius (node, ST_CORNER_TOPLEFT) *
        (box.x2 - box.x1) / own.x2;
      shapes[count * 2 + 1] = clutter_actor_get_paint_opacity (lens) /
        (float) MAX (clutter_actor_get_paint_opacity (surface), 1);
      count++;
    }

  return count;
}

static void
set_lenses (CoglPipeline *pipeline,
            ClutterActor *surface,
            GPtrArray    *lenses)
{
  float boxes[LENSES * 4], clips[LENSES * 4], shapes[LENSES * 2];
  unsigned int count = place_lenses (surface, lenses, boxes, clips, shapes);

  cogl_pipeline_set_uniform_1i (pipeline,
                                cogl_pipeline_get_uniform_location (pipeline, "rina_lens_count"),
                                count);
  if (count == 0)
    return;

  cogl_pipeline_set_uniform_float (pipeline,
                                   cogl_pipeline_get_uniform_location (pipeline, "rina_lens_box"),
                                   4, count, boxes);
  cogl_pipeline_set_uniform_float (pipeline,
                                   cogl_pipeline_get_uniform_location (pipeline, "rina_lens_clip"),
                                   4, count, clips);
  cogl_pipeline_set_uniform_float (pipeline,
                                   cogl_pipeline_get_uniform_location (pipeline, "rina_lens_shape"),
                                   2, count, shapes);
}

static void
source_map (const float               *map,
            const ShellBlurRinaSource *source,
            float                     *sample_map)
{
  sample_map[0] = -map[0] * source->extent[0] / map[2];
  sample_map[1] = -map[1] * source->extent[1] / map[3];
  sample_map[2] = source->extent[0] / map[2];
  sample_map[3] = source->extent[1] / map[3];
}

void
shell_blur_rina_set_uniforms (CoglPipeline              *pipeline,
                              float                      scale,
                              const float               *map,
                              const ShellBlurRinaSource *frosted,
                              const ShellBlurRinaSource *sharp,
                              const float               *open,
                              const float               *room,
                              ClutterActor              *surface,
                              GPtrArray                 *lenses)
{
  float sample_map[4];

  cogl_pipeline_set_uniform_1f (pipeline,
                                cogl_pipeline_get_uniform_location (pipeline, "rina"),
                                scale);
  if (scale <= 0.f)
    return;

  source_map (map, sharp, sample_map);
  cogl_pipeline_set_uniform_float (pipeline,
                                   cogl_pipeline_get_uniform_location (pipeline, "rina_sharp_map"),
                                   4, 1, sample_map);
  cogl_pipeline_set_uniform_float (pipeline,
                                   cogl_pipeline_get_uniform_location (pipeline, "rina_sharp_bounds"),
                                   4, 1, sharp->bounds);
  cogl_pipeline_set_uniform_1f (pipeline,
                                cogl_pipeline_get_uniform_location (pipeline, "rina_frost"),
                                frosted ? SHELL_BLUR_RINA_FROST : 0.f);
  if (frosted)
    {
      source_map (map, frosted, sample_map);
      cogl_pipeline_set_uniform_float (pipeline,
                                       cogl_pipeline_get_uniform_location (pipeline, "rina_sample_map"),
                                       4, 1, sample_map);
      cogl_pipeline_set_uniform_float (pipeline,
                                       cogl_pipeline_get_uniform_location (pipeline, "rina_sample_bounds"),
                                       4, 1, frosted->bounds);
    }
  cogl_pipeline_set_uniform_float (pipeline,
                                   cogl_pipeline_get_uniform_location (pipeline, "rina_open"),
                                   4, 1, open);
  cogl_pipeline_set_uniform_float (pipeline,
                                   cogl_pipeline_get_uniform_location (pipeline, "rina_room"),
                                   4, 1, room);
  set_lenses (pipeline, surface, lenses);
}
