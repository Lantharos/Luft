/* shell-blur-rina.c
 *
 * The way the bevel of Rina glass turns round its corners started as a GLSL
 * port of liquidass 0.1.1b (Tweak.mm kShaderSrc) from Liquid (Gl)ass by
 * winaviation (https://github.com/winaviation-tweaks/liquid-ass), by way of
 * Blur my Shell's Liquid Glass effect (https://github.com/aunetx/blur-my-shell).
 *
 * The copyright holder explicitly granted, in email and in pull request #987
 * (2026-09-10), that this ported shader file may be re-licensed and
 * redistributed under the GNU GPL v3 for Blur my Shell, with the same rights
 * extending to anyone who reuses it from this repository. The original
 * upstream project remains licensed under CC BY-NC 4.0
 * (https://creativecommons.org/licenses/by-nc/4.0/).
 *
 * The widened bend around rounded corners is Blur my Shell's, not part of
 * the original shader. The bevel's pull, fringe and glint follow Glisse by
 * Kelvin Zhang (https://github.com/0kzh/glisse, MIT).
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
"uniform float rina_frost;\n"
"uniform sampler2D rina_texture;\n"
"uniform vec4 rina_sample_map;\n"
"uniform vec4 rina_sample_bounds;\n"
"uniform vec4 rina_sharp_map;\n"
"uniform vec4 rina_sharp_bounds;\n"
"uniform vec4 rina_open;\n"
"uniform int rina_lens_count;\n"
"uniform vec4 rina_lens_box[" G_STRINGIFY (LENSES) "];\n"
"uniform vec4 rina_lens_clip[" G_STRINGIFY (LENSES) "];\n"
"uniform vec2 rina_lens_shape[" G_STRINGIFY (LENSES) "];\n"
"const float RINA_BEVEL_SHARE = " G_STRINGIFY (SHELL_BLUR_RINA_BEVEL_SHARE) ";\n"
"const float RINA_BEVEL_MAX = " G_STRINGIFY (SHELL_BLUR_RINA_BEVEL_MAX) ";\n"
"const float RINA_INNER_BEVEL_SHARE = " G_STRINGIFY (SHELL_BLUR_RINA_INNER_BEVEL_SHARE) ";\n"
"const float RINA_INNER_BEVEL_MAX = " G_STRINGIFY (SHELL_BLUR_RINA_INNER_BEVEL_MAX) ";\n"
"const float RINA_PULL = " G_STRINGIFY (SHELL_BLUR_RINA_PULL) ";\n"
"const float RINA_DISPERSION = " G_STRINGIFY (SHELL_BLUR_RINA_DISPERSION) ";\n"
"const float RINA_WIDEST_FRINGE = " G_STRINGIFY (SHELL_BLUR_RINA_WIDEST_FRINGE) ";\n"
"const float RINA_SPLIT = 0.2;\n"
"const float RINA_FRINGE_SHARE = 0.6;\n"
"const float RINA_CLOSED = 10000.0;\n"
"const vec2 RINA_LIGHT = vec2(-0.7071, -0.7071);\n"
"const float RINA_ECHO = 0.6;\n"
"const float RINA_FOCUS = 6.0;\n"
"const float RINA_LINE = 1.2;\n"
"const float RINA_GLOW = 0.35;\n"
"const float RINA_SHINE = " G_STRINGIFY (SHELL_BLUR_RINA_SHINE) ";\n"
"vec4 rina_edge;\n"
"vec3 rina_lens;\n"
"vec4 rina_inner;\n"
"float rina_inner_bevel;\n"
"float rina_inner_reach;\n"
"float rina_inner_line;\n"
"vec4 rina_sample (vec2 position) {\n"
"  vec2 uv = rina_sample_map.xy + position * rina_sample_map.zw;\n"
"  return texture2D(rina_texture, clamp(uv, rina_sample_bounds.xy, rina_sample_bounds.zw));\n"
"}\n"
"vec4 rina_sharp (vec2 position) {\n"
"  vec2 uv = rina_sharp_map.xy + position * rina_sharp_map.zw;\n"
"  return texture2D(cogl_sampler" G_STRINGIFY (SHELL_BLUR_RINA_SHARP_LAYER) ",\n"
"                   clamp(uv, rina_sharp_bounds.xy, rina_sharp_bounds.zw));\n"
"}\n"
"float rina_box (vec2 q, float radius) {\n"
"  return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - radius;\n"
"}\n"
"vec3 rina_bevel (vec2 p, vec2 half_size, float radius, float bevel) {\n"
"  vec2 core = max(half_size - vec2(bevel), vec2(0.0));\n"
"  vec2 delta = max(abs(p) - core, vec2(0.0));\n"
"  float reach = length(delta);\n"
"  if (reach < 0.001)\n"
"    return vec3(bevel, 0.0, 0.0);\n"
"  vec2 ray = delta / reach;\n"
"  vec2 side_hits = (half_size - core) / max(ray, vec2(0.0001));\n"
"  float hit = min(side_hits.x, side_hits.y);\n"
"  vec2 arc_center = half_size - vec2(radius);\n"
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
"  vec2 half_size = (surface_size + grown.xy + grown.zw) * 0.5;\n"
"  vec2 p = surface_position + grown.xy - half_size;\n"
"  float narrow = min(surface_size.x, surface_size.y);\n"
"  float r = min(corner_radius, narrow * 0.5);\n"
"  float bevel = min(narrow * RINA_BEVEL_SHARE, RINA_BEVEL_MAX);\n"
"  rina_lens = rina_bevel(p, half_size, r, bevel);\n"
"  return vec4(max(-rina_box(abs(p) - half_size + vec2(r), r), 0.0), bevel, narrow * 0.5, 0.0);\n"
"}\n"
"void rina_find_inner () {\n"
"  rina_inner = vec4(1.0, 0.0, 0.0, 0.0);\n"
"  rina_inner_bevel = 1.0;\n"
"  rina_inner_reach = 0.0;\n"
"  rina_inner_line = 1.0;\n"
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
"    float d = rina_box(abs(p) - box.zw + vec2(r), r);\n"
"    float covered = clamp(0.5 - d * rina, 0.0, 1.0);\n"
"    if (covered <= 0.0)\n"
"      continue;\n"
"    rina_inner_bevel = min(narrow * RINA_INNER_BEVEL_SHARE, RINA_INNER_BEVEL_MAX);\n"
"    rina_inner_reach = narrow;\n"
"    rina_inner = vec4(rina_bevel(p, box.zw, r, rina_inner_bevel), rina_lens_shape[i].y * covered);\n"
"    rina_inner_line = max(-d, 0.0);\n"
"    break;\n"
"  }\n"
"}\n"
"vec2 rina_pull (vec3 bevel_at, float bevel, float most) {\n"
"  float x = clamp(bevel_at.x / bevel, 0.0, 1.0);\n"
"  return -bevel_at.yz * min(bevel * RINA_PULL, most) * (1.0 - sqrt((2.0 - x) * x));\n"
"}\n"
"vec4 rina_refract () {\n"
"  vec2 shift = rina_pull(rina_lens, rina_edge.y, rina_edge.z) +\n"
"    rina_pull(rina_inner.xyz, rina_inner_bevel, rina_inner_reach) * rina_inner.w;\n"
"  vec2 at = surface_position + rina_nudge * surface_map.zw + shift;\n"
"  vec4 color = rina_sharp(at);\n"
"  vec2 fringe = shift * min(RINA_DISPERSION, RINA_WIDEST_FRINGE / max(length(shift), 0.001));\n"
"  if (dot(fringe, fringe) * rina * rina >= RINA_SPLIT * RINA_SPLIT)\n"
"    color.rb = mix(color.rb, vec2(rina_sharp(at - fringe).r, rina_sharp(at + fringe).b), RINA_FRINGE_SHARE);\n"
"  return rina_frost > 0.0 ? mix(color, rina_sample(at), rina_frost) : color;\n"
"}\n"
"vec3 rina_glint (vec3 color, float line_at, float bevel_at, float bevel, vec2 normal, float shine) {\n"
"  float facing = pow(max(max(dot(normal, RINA_LIGHT), 0.0), RINA_ECHO * max(dot(normal, -RINA_LIGHT), 0.0)), RINA_FOCUS);\n"
"  float line = clamp(1.0 - line_at / max(RINA_LINE, 1.0 / rina), 0.0, 1.0);\n"
"  float glow = pow(clamp(1.0 - bevel_at / bevel, 0.0, 1.0), 3.0) * RINA_GLOW;\n"
"  return mix(color, vec3(1.0), shine * facing * max(line, glow));\n"
"}\n"
"vec3 rina_light (vec3 color) {\n"
"  if (rina_open == vec4(1.0))\n"
"    color = rina_glint(color, rina_edge.x, rina_lens.x, rina_edge.y, rina_lens.yz, RINA_SHINE);\n"
"  if (rina_inner.w > 0.0)\n"
"    color = rina_glint(color, rina_inner_line, rina_inner.x, rina_inner_bevel, rina_inner.yz, RINA_SHINE * rina_inner.w);\n"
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
                              float                      frost,
                              const ShellBlurRinaSource *frosted,
                              const ShellBlurRinaSource *sharp,
                              const float               *open,
                              ClutterActor              *surface,
                              GPtrArray                 *lenses)
{
  float sample_map[4];

  cogl_pipeline_set_uniform_1f (pipeline,
                                cogl_pipeline_get_uniform_location (pipeline, "rina"),
                                scale);
  if (scale <= 0.f)
    return;

  cogl_pipeline_set_uniform_1f (pipeline,
                                cogl_pipeline_get_uniform_location (pipeline, "rina_frost"),
                                frost);
  if (frost > 0.f)
    {
      source_map (map, frosted, sample_map);
      cogl_pipeline_set_uniform_float (pipeline,
                                       cogl_pipeline_get_uniform_location (pipeline, "rina_sample_map"),
                                       4, 1, sample_map);
      cogl_pipeline_set_uniform_float (pipeline,
                                       cogl_pipeline_get_uniform_location (pipeline, "rina_sample_bounds"),
                                       4, 1, frosted->bounds);
    }
  source_map (map, sharp, sample_map);
  cogl_pipeline_set_uniform_float (pipeline,
                                   cogl_pipeline_get_uniform_location (pipeline, "rina_sharp_map"),
                                   4, 1, sample_map);
  cogl_pipeline_set_uniform_float (pipeline,
                                   cogl_pipeline_get_uniform_location (pipeline, "rina_sharp_bounds"),
                                   4, 1, sharp->bounds);
  cogl_pipeline_set_uniform_float (pipeline,
                                   cogl_pipeline_get_uniform_location (pipeline, "rina_open"),
                                   4, 1, open);
  set_lenses (pipeline, surface, lenses);
}
