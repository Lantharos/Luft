/* shell-blur-effect.c
 *
 * Copyright 2019 Georges Basile Stavracas Neto <georges.stavracas@gmail.com>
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

#include <string.h>

#include <meta/compositor.h>
#include <meta/display.h>
#include <mtk/mtk.h>

#include "shell-blur-effect.h"
#include "shell-backdrop.h"
#include "shell-blur-flutes.h"
#include "shell-blur-outline.h"
#include "shell-blur-rina.h"
#include "shell-blur-layer.h"
#include "shell-global.h"

#include "shell-enum-types.h"
#include "st.h"

/**
 * ShellBlurEffect:
 *
 * Blur effect for actors
 *
 * #ShellBlurEffect is a blur implementation based on Clutter. It also has
 * an optional brightness property.
 *
 * # Modes
 *
 * #ShellBlurEffect can work in @SHELL_BLUR_MODE_BACKGROUND and @SHELL_BLUR_MODE_ACTOR
 * modes. The actor mode blurs the actor itself, and all of its children. The
 * background mode blurs the pixels beneath the actor, but not the actor itself.
 *
 * In @SHELL_BLUR_MODE_BACKGROUND, the @SHELL_BLUR_STYLE_LUCA style blurs what
 * is beneath the actor again whenever it changes, and keeps the result while it
 * doesn't. @SHELL_BLUR_STYLE_WALLPAPER shows the compositor's blurred wallpaper
 * instead, and @SHELL_BLUR_STYLE_MARIS its wide one under the glass surface
 * colour, see meta_compositor_add_frosted_wallpaper().
 * @SHELL_BLUR_STYLE_NIKO and @SHELL_BLUR_STYLE_NIKO_WALLPAPER blur the same
 * way as Luca and its wallpaper, and take the lightness of the Niko tint.
 *
 * A #ShellBlurEffect:fluted effect shows its blur through upright ribs that
 * each mirror and compress what is behind them like a cylindrical lens, toned
 * to the lightness of the glass surface colour.
 *
 * @SHELL_BLUR_STYLE_RINA and @SHELL_BLUR_STYLE_RINA_WALLPAPER bend what is
 * behind them, unblurred, across the whole surface like a lens, frost it
 * lightly with a blur like Luca's, light it along the edge, and bend and light
 * along the edge of every lens added with shell_blur_effect_add_lens() too.
 */

static const gchar *position_glsl_declarations =
"uniform vec4 surface_map;                                                 \n"
"varying vec2 surface_position;                                            \n";

static const gchar *position_glsl =
"  surface_position = surface_map.xy + cogl_tex_coord0_in.xy * surface_map.zw; \n";

static const gchar *surface_glsl_declarations =
"varying vec2 surface_position;                                            \n"
"uniform vec2 surface_size;                                                \n"
"uniform float corner_radius;                                              \n";

static const gchar *brightness_glsl_declarations =
"uniform float brightness;                                                 \n"
"uniform float bright_dim;                                                 \n"
"uniform float dark_lift;                                                  \n"
"uniform float saturation;                                                 \n"
"uniform vec4 surface_tint;                                                \n"
"uniform float surface_luminosity;                                         \n"
"uniform float surface_hue;                                                \n"
"uniform vec4 surface_cancel;                                              \n"
"uniform float speckle;                                                    \n"
"uniform float grain;                                                      \n"
"float lum(vec3 color) {                                                   \n"
"  return dot(color, vec3(0.3, 0.59, 0.11));                               \n"
"}                                                                         \n"
"vec3 set_lum(vec3 color, float target) {                                  \n"
"  color += target - lum(color);                                           \n"
"  float low = min(min(color.r, color.g), color.b);                        \n"
"  float high = max(max(color.r, color.g), color.b);                       \n"
"  if (low < 0.0)                                                          \n"
"    color = target + (color - target) * target / (target - low);          \n"
"  if (high > 1.0)                                                         \n"
"    color = target + (color - target) * (1.0 - target) / (high - target); \n"
"  return color;                                                           \n"
"}                                                                         \n";

static const gchar *result_area_declarations =
"uniform vec2 result_area_end;                                             \n";

static const gchar *result_area_lookup =
"  cogl_tex_coord.st = min(cogl_tex_coord.st, result_area_end);            \n";

static const gchar *brightness_glsl =
"  cogl_color_out.rgb *= brightness;                                       \n"
"  float luma = dot(cogl_color_out.rgb, vec3(0.2126, 0.7152, 0.0722)) /    \n"
"               max(cogl_color_out.a, 0.001);                             \n"
"  cogl_color_out.rgb *= 1.0 - bright_dim * smoothstep(0.3, 0.95, luma);   \n"
"  cogl_color_out.rgb = mix(cogl_color_out.rgb, vec3(cogl_color_out.a),     \n"
"                           dark_lift * (1.0 - smoothstep(0.1, 0.9, luma))); \n"
"  float lifted = dot(cogl_color_out.rgb, vec3(0.2126, 0.7152, 0.0722));    \n"
"  cogl_color_out.rgb = clamp(mix(vec3(lifted), cogl_color_out.rgb,         \n"
"                                 saturation), 0.0, cogl_color_out.a);      \n"
"  cogl_color_out.rgb = mix(cogl_color_out.rgb,                            \n"
"    set_lum(cogl_color_out.rgb / max(cogl_color_out.a, 0.001),            \n"
"            lum(surface_tint.rgb)) * cogl_color_out.a,                    \n"
"    surface_luminosity);                                                  \n"
"  cogl_color_out.rgb = mix(cogl_color_out.rgb,                            \n"
"                           surface_tint.rgb * cogl_color_out.a,           \n"
"                           surface_tint.a);                               \n"
"  cogl_color_out.rgb = mix(cogl_color_out.rgb,                            \n"
"    set_lum(surface_tint.rgb,                                             \n"
"            lum(cogl_color_out.rgb / max(cogl_color_out.a, 0.001))) *     \n"
"      cogl_color_out.a,                                                   \n"
"    surface_hue);                                                         \n"
"  vec2 grain_cell = mod(floor(gl_FragCoord.xy), 64.0);                    \n"
"  float noise = texture2D(cogl_sampler1, (grain_cell + 0.5) / 64.0).r +   \n"
"    texture2D(cogl_sampler1,                                              \n"
"      (mod(grain_cell + vec2(32.0, 21.0), 64.0) + 0.5) / 64.0).r;          \n"
"  float grain_luma = dot(cogl_color_out.rgb, vec3(0.2126, 0.7152, 0.0722))\n"
"                     / max(cogl_color_out.a, 0.001);                      \n"
"  cogl_color_out.rgb = clamp(cogl_color_out.rgb + (noise - 1.0) * grain * \n"
"                             mix(0.5, 1.0, grain_luma) * cogl_color_out.a,\n"
"                             0.0, cogl_color_out.a);                      \n"
"  cogl_color_out.rgb = mix(cogl_color_out.rgb,                            \n"
"                           vec3(noise * 0.5) * cogl_color_out.a, speckle); \n"
"  cogl_color_out.rgb = clamp((cogl_color_out.rgb -                        \n"
"                              surface_cancel.rgb * cogl_color_out.a) /    \n"
"                             (1.0 - surface_cancel.a),                    \n"
"                             0.0, cogl_color_out.a);                      \n"
"  vec2 half_size = surface_size * 0.5;                                    \n"
"  float r = min(corner_radius, min(half_size.x, half_size.y));              \n"
"  vec2 p = abs(surface_position - half_size);                              \n"
"  vec2 q = p - half_size + vec2(r);                                        \n"
"  float d = length(max(q, vec2(0.0))) + min(max(q.x, q.y), 0.0) - r;       \n"
"  if (corner_radius > 0.0)                                                \n"
"    cogl_color_out *= 1.0 - smoothstep(-0.5, 0.5, d * max(rina, 1.0));    \n";

#define RESULT_SIZE_STEP 64
#define GRAIN 0.005f
#define NIKO_SPECKLE 0.02f
#define RINA_BACKGROUND 0.35f
#define RINA_SHADING 0.4f

static const ShellBlurRinaSource WHOLE = { { 1.f, 1.f }, { 0.f, 0.f, 1.f, 1.f } };

typedef enum
{
  ACTOR_PAINTED = 1 << 0,
  BLUR_APPLIED = 1 << 1,
} CacheFlags;

typedef struct
{
  CoglFramebuffer *framebuffer;
  CoglPipeline *pipeline;
  CoglTexture *texture;
} FramebufferData;

struct _ShellBlurEffect
{
  ClutterEffect parent_instance;

  ClutterActor *actor;

  unsigned int tex_width;
  unsigned int tex_height;
  unsigned int result_width;
  unsigned int result_height;
  ShellBlurRinaSource result;
  ShellBlurRinaSource sharp;
  float open_edges[4];
  float room[4];
  float scale;
  GPtrArray *lenses;
  ClutterActorBox paint_box;

  /* The cached contents */
  FramebufferData actor_fb;
  CacheFlags cache_flags;

  GHashTable *backdrops;
  CoglPipeline *last_backdrop;
  ShellBackdropSpread *spread;
  FramebufferData brightness_fb;
  GPtrArray *wallpaper_pipelines;
  int brightness_uniform;
  int surface_size_uniform;
  int surface_map_uniform;
  int corner_radius_uniform;
  float corner_radius;
  int bright_dim_uniform;
  float bright_dim;
  int dark_lift_uniform;
  float dark_lift;
  int saturation_uniform;
  float saturation;
  int surface_tint_uniform;
  int surface_luminosity_uniform;
  int surface_hue_uniform;
  int surface_cancel_uniform;
  int speckle_uniform;
  int result_area_end_uniform;
  int grain_uniform;

  ShellBlurOutline outline;

  ShellBlurMode mode;
  ShellBlurStyle style;
  float brightness;
  int radius;
  gboolean fluted;
};

G_DEFINE_TYPE (ShellBlurEffect, shell_blur_effect, CLUTTER_TYPE_EFFECT)

static GList *surfaces;

enum {
  PROP_0,
  PROP_RADIUS,
  PROP_BRIGHTNESS,
  PROP_CORNER_RADIUS,
  PROP_BRIGHT_DIM,
  PROP_DARK_LIFT,
  PROP_SATURATION,
  PROP_MODE,
  PROP_STYLE,
  PROP_FLUTED,
  N_PROPS
};

static GParamSpec *properties [N_PROPS] = { NULL, };

static CoglContext *
get_cogl_context (void)
{
  ShellGlobal *global = shell_global_get ();
  ClutterStage *stage = shell_global_get_stage (global);
  ClutterContext *clutter_context =
    clutter_actor_get_context (CLUTTER_ACTOR (stage));
  ClutterBackend *backend =
    clutter_context_get_backend (clutter_context);

  return clutter_backend_get_cogl_context (backend);
}

static CoglPipeline*
create_base_pipeline (CoglContext *ctx)
{
  static CoglPipelineKey base_pipeline_key = "shell-blur-effect-base";
  CoglPipeline *base_pipeline =
    cogl_context_get_named_pipeline (ctx, &base_pipeline_key);

  if (G_UNLIKELY (base_pipeline == NULL))
    {
      base_pipeline = cogl_pipeline_new (ctx);
      cogl_pipeline_set_layer_null_texture (base_pipeline, 0);
      cogl_pipeline_set_layer_filters (base_pipeline,
                                       0,
                                       COGL_PIPELINE_FILTER_LINEAR,
                                       COGL_PIPELINE_FILTER_LINEAR);
      cogl_pipeline_set_layer_wrap_mode (base_pipeline,
                                         0,
                                         COGL_PIPELINE_WRAP_MODE_CLAMP_TO_EDGE);
      cogl_context_set_named_pipeline (ctx, &base_pipeline_key, base_pipeline);
    }

  return cogl_pipeline_copy (base_pipeline);
}

static CoglPipeline*
create_brightness_pipeline (CoglContext *ctx,
                            gboolean     fluted)
{
  static CoglPipelineKey brightness_pipeline_key = "shell-blur-effect-brightness";
  static CoglPipelineKey fluted_pipeline_key = "shell-blur-effect-brightness-fluted";
  CoglPipelineKey *key = fluted ? &fluted_pipeline_key : &brightness_pipeline_key;
  CoglPipeline *brightness_pipeline =
    cogl_context_get_named_pipeline (ctx, key);

  if (G_UNLIKELY (brightness_pipeline == NULL))
    {
      CoglSnippet *snippet;

      brightness_pipeline = create_base_pipeline (ctx);
      cogl_pipeline_set_layer_texture (brightness_pipeline, 1,
                                       clutter_blur_node_get_grain (ctx));
      cogl_pipeline_set_layer_filters (brightness_pipeline, 1,
                                       COGL_PIPELINE_FILTER_NEAREST,
                                       COGL_PIPELINE_FILTER_NEAREST);
      cogl_pipeline_set_layer_combine (brightness_pipeline, 1,
                                       "RGBA = REPLACE(PREVIOUS)", NULL);

      snippet = cogl_snippet_new (COGL_SNIPPET_HOOK_VERTEX,
                                  position_glsl_declarations,
                                  position_glsl);
      cogl_pipeline_add_snippet (brightness_pipeline, snippet);
      g_object_unref (snippet);

      snippet = cogl_snippet_new (COGL_SNIPPET_HOOK_FRAGMENT,
                                  surface_glsl_declarations,
                                  NULL);
      cogl_pipeline_add_snippet (brightness_pipeline, snippet);
      g_object_unref (snippet);
      shell_blur_rina_add_refraction (brightness_pipeline);
      snippet = fluted ?
        shell_blur_fluted_snippet (brightness_glsl_declarations, brightness_glsl) :
        cogl_snippet_new (COGL_SNIPPET_HOOK_FRAGMENT,
                          brightness_glsl_declarations,
                          brightness_glsl);
      cogl_pipeline_add_snippet (brightness_pipeline, snippet);
      g_object_unref (snippet);
      shell_blur_rina_add_lighting (brightness_pipeline);
      cogl_context_set_named_pipeline (ctx, key, brightness_pipeline);
    }

  return cogl_pipeline_copy (brightness_pipeline);
}

static CoglSnippet *
result_area_snippet (void)
{
  static CoglSnippet *snippet;

  if (!snippet)
    {
      snippet = cogl_snippet_new (COGL_SNIPPET_HOOK_TEXTURE_LOOKUP,
                                  result_area_declarations, NULL);
      cogl_snippet_set_pre (snippet, result_area_lookup);
    }

  return snippet;
}

static void
create_pipelines (ShellBlurEffect *self,
                  CoglContext     *ctx)
{
  self->actor_fb.pipeline = create_base_pipeline (ctx);
  self->brightness_fb.pipeline = create_brightness_pipeline (ctx, self->fluted);
  self->brightness_uniform =
    cogl_pipeline_get_uniform_location (self->brightness_fb.pipeline, "brightness");
  self->surface_size_uniform =
    cogl_pipeline_get_uniform_location (self->brightness_fb.pipeline, "surface_size");
  self->surface_map_uniform =
    cogl_pipeline_get_uniform_location (self->brightness_fb.pipeline, "surface_map");
  self->corner_radius_uniform =
    cogl_pipeline_get_uniform_location (self->brightness_fb.pipeline, "corner_radius");
  self->bright_dim_uniform =
    cogl_pipeline_get_uniform_location (self->brightness_fb.pipeline, "bright_dim");
  self->dark_lift_uniform =
    cogl_pipeline_get_uniform_location (self->brightness_fb.pipeline, "dark_lift");
  self->saturation_uniform =
    cogl_pipeline_get_uniform_location (self->brightness_fb.pipeline, "saturation");
  self->surface_tint_uniform =
    cogl_pipeline_get_uniform_location (self->brightness_fb.pipeline, "surface_tint");
  self->surface_luminosity_uniform =
    cogl_pipeline_get_uniform_location (self->brightness_fb.pipeline, "surface_luminosity");
  self->surface_hue_uniform =
    cogl_pipeline_get_uniform_location (self->brightness_fb.pipeline, "surface_hue");
  self->surface_cancel_uniform =
    cogl_pipeline_get_uniform_location (self->brightness_fb.pipeline, "surface_cancel");
  self->speckle_uniform =
    cogl_pipeline_get_uniform_location (self->brightness_fb.pipeline, "speckle");
  cogl_pipeline_add_layer_snippet (self->brightness_fb.pipeline, 0, result_area_snippet ());
  self->result_area_end_uniform =
    cogl_pipeline_get_uniform_location (self->brightness_fb.pipeline, "result_area_end");
  self->grain_uniform =
    cogl_pipeline_get_uniform_location (self->brightness_fb.pipeline, "grain");
}

static void
clear_framebuffer_data (FramebufferData *fb_data)
{
  g_clear_object (&fb_data->texture);
  g_clear_object (&fb_data->framebuffer);
}

static void
clear_framebuffers (ShellBlurEffect *self)
{
  clear_framebuffer_data (&self->actor_fb);
  clear_framebuffer_data (&self->brightness_fb);
  self->tex_width = 0;
  self->tex_height = 0;
  self->result_width = 0;
  self->result_height = 0;
  self->cache_flags = 0;
}

static void
clear_graphics (ShellBlurEffect *self)
{
  clear_framebuffers (self);
  g_clear_object (&self->actor_fb.pipeline);
  g_clear_object (&self->brightness_fb.pipeline);
  g_ptr_array_set_size (self->wallpaper_pipelines, 0);
  g_hash_table_remove_all (self->backdrops);
  g_clear_object (&self->last_backdrop);
}

static void
ensure_pipelines (ShellBlurEffect *self)
{
  CoglContext *ctx = get_cogl_context ();

  if (self->actor_fb.pipeline &&
      cogl_pipeline_get_context (self->actor_fb.pipeline) == ctx)
    return;

  clear_graphics (self);
  create_pipelines (self, ctx);
}


static MetaCompositor *
get_compositor (void)
{
  return meta_display_get_compositor (shell_global_get_display (shell_global_get ()));
}

static gboolean
is_niko (ShellBlurStyle style)
{
  return style == SHELL_BLUR_STYLE_NIKO || style == SHELL_BLUR_STYLE_NIKO_WALLPAPER;
}

static gboolean
is_rina (ShellBlurStyle style)
{
  return style == SHELL_BLUR_STYLE_RINA || style == SHELL_BLUR_STYLE_RINA_WALLPAPER;
}

static gboolean
is_live (ShellBlurStyle style)
{
  return style == SHELL_BLUR_STYLE_LUCA || style == SHELL_BLUR_STYLE_NIKO ||
    style == SHELL_BLUR_STYLE_RINA;
}

static void
own_background (ShellBlurEffect *self,
                CoglColor       *background)
{
  cogl_color_init_from_4f (background, 0.f, 0.f, 0.f, 0.f);
  if (ST_IS_WIDGET (self->actor))
    st_theme_node_get_background_color (st_widget_get_theme_node (ST_WIDGET (self->actor)),
                                        background);
}

typedef struct
{
  float tint[4];
  float luminosity;
  float hue;
  float cancel[4];
} SurfaceShade;

static void
copy_color (const CoglColor *color,
            float           *out)
{
  out[0] = cogl_color_get_red (color);
  out[1] = cogl_color_get_green (color);
  out[2] = cogl_color_get_blue (color);
}

static void
cancel_background (const CoglColor *background,
                   float            kept,
                   float           *cancel)
{
  float alpha = cogl_color_get_alpha (background);
  float shown = alpha * kept;

  copy_color (background, cancel);
  cancel[0] *= (alpha - shown) / (1.f - shown);
  cancel[1] *= (alpha - shown) / (1.f - shown);
  cancel[2] *= (alpha - shown) / (1.f - shown);
  cancel[3] = 1.f - (1.f - alpha) / (1.f - shown);
}

static SurfaceShade
surface_shade (ShellBlurEffect *self)
{
  MetaCompositor *compositor = get_compositor ();
  SurfaceShade shade = { 0 };
  const CoglColor *tint;
  CoglColor background;

  if (self->style == SHELL_BLUR_STYLE_MARIS)
    {
      tint = meta_compositor_get_glass_surface (compositor, &shade.luminosity);
      own_background (self, &background);
      copy_color (tint, shade.tint);
      shade.tint[3] = MAX (0.f, 1.f - (1.f - cogl_color_get_alpha (tint)) /
                                  (1.f - cogl_color_get_alpha (&background)));
    }
  else if (is_niko (self->style))
    {
      tint = meta_compositor_get_niko_tint (compositor, &shade.luminosity);
      own_background (self, &background);
      copy_color (tint, shade.tint);
      shade.hue = cogl_color_get_alpha (tint);
      cancel_background (&background, 0.f, shade.cancel);
    }
  else if (is_rina (self->style))
    {
      own_background (self, &background);
      cancel_background (&background, RINA_BACKGROUND, shade.cancel);
    }

  return shade;
}

static gboolean
find_open_edges (ShellBlurEffect *self,
                 float           *open)
{
  MetaDisplay *display = shell_global_get_display (shell_global_get ());
  graphene_rect_t extents;
  MtkRectangle area, monitor;

  clutter_actor_get_transformed_extents (self->actor, &extents);
  mtk_rectangle_from_graphene_rect (&extents, MTK_ROUNDING_STRATEGY_ROUND, &area);
  meta_display_get_monitor_geometry (display,
                                     meta_display_get_monitor_index_for_rect (display, &area),
                                     &monitor);
  open[0] = area.x > monitor.x;
  open[1] = area.y > monitor.y;
  open[2] = area.x + area.width < monitor.x + monitor.width;
  open[3] = area.y + area.height < monitor.y + monitor.height;
  return open[0] && open[1] && open[2] && open[3];
}

static void
update_brightness (ShellBlurEffect           *self,
                   CoglPipeline              *pipeline,
                   const float               *map,
                   const ShellBlurRinaSource *frosted,
                   const ShellBlurRinaSource *sharp,
                   uint8_t                    paint_opacity)
{
  gboolean shaded = self->style == SHELL_BLUR_STYLE_LUCA || self->style == SHELL_BLUR_STYLE_WALLPAPER ||
    is_rina (self->style);
  gboolean background = self->mode == SHELL_BLUR_MODE_BACKGROUND;
  gboolean rina = background && is_rina (self->style) && !self->fluted;
  float shading = is_rina (self->style) ? RINA_SHADING : 1.f;
  SurfaceShade shade = surface_shade (self);
  CoglColor color;
  float luminosity;
  float size[2];

  clutter_actor_get_size (self->actor, &size[0], &size[1]);
  cogl_pipeline_set_uniform_float (pipeline, self->surface_size_uniform, 2, 1, size);
  cogl_pipeline_set_uniform_float (pipeline, self->surface_map_uniform, 4, 1, map);
  cogl_pipeline_set_uniform_1f (pipeline, self->corner_radius_uniform, self->corner_radius);
  cogl_pipeline_set_uniform_1f (pipeline, self->bright_dim_uniform, shaded ? self->bright_dim * shading : 0.f);
  cogl_pipeline_set_uniform_1f (pipeline, self->dark_lift_uniform, shaded ? self->dark_lift * shading : 0.f);
  cogl_pipeline_set_uniform_1f (pipeline, self->saturation_uniform,
                                shaded ? 1.f + (self->saturation - 1.f) * shading : 1.f);
  cogl_pipeline_set_uniform_1f (pipeline, self->brightness_uniform, self->brightness);
  cogl_pipeline_set_uniform_float (pipeline, self->surface_tint_uniform, 4, 1, shade.tint);
  cogl_pipeline_set_uniform_1f (pipeline, self->surface_luminosity_uniform, shade.luminosity);
  cogl_pipeline_set_uniform_1f (pipeline, self->surface_hue_uniform, shade.hue);
  cogl_pipeline_set_uniform_float (pipeline, self->surface_cancel_uniform, 4, 1, shade.cancel);
  cogl_pipeline_set_uniform_1f (pipeline, self->grain_uniform,
                                background && !is_niko (self->style) ? GRAIN : 0.f);
  cogl_pipeline_set_uniform_1f (pipeline, self->speckle_uniform,
                                background && is_niko (self->style) ? NIKO_SPECKLE : 0.f);
  if (self->fluted)
    shell_blur_set_flutes (pipeline, meta_compositor_get_glass_surface (get_compositor (), &luminosity));
  shell_blur_rina_set_uniforms (pipeline, rina ? self->scale : 0.f, map, frosted, sharp,
                                self->open_edges, self->room, self->actor, self->lenses);

  cogl_color_init_from_4f (&color,
                           paint_opacity / 255.0, paint_opacity / 255.0,
                           paint_opacity / 255.0, paint_opacity / 255.0);
  cogl_pipeline_set_color (pipeline, &color);
}

static void
setup_projection_matrix (CoglFramebuffer *framebuffer,
                         float            width,
                         float            height)
{
  graphene_matrix_t projection;

  graphene_matrix_init_translate (&projection,
                                  &GRAPHENE_POINT3D_INIT (-width / 2.0,
                                                          -height / 2.0,
                                                          0.f));
  graphene_matrix_scale (&projection, 2.0 / width, -2.0 / height, 1.f);

  cogl_framebuffer_set_projection_matrix (framebuffer, &projection);
}

static gboolean
update_fbo (FramebufferData *data,
            unsigned int     width,
            unsigned int     height)
{
  CoglContext *ctx = get_cogl_context ();
  g_autoptr (CoglTexture) texture = cogl_texture_2d_new_with_size (ctx, width, height);
  g_autoptr (CoglOffscreen) offscreen = cogl_offscreen_new_with_texture (texture);
  g_autoptr (GError) error = NULL;

  if (!cogl_framebuffer_allocate (COGL_FRAMEBUFFER (offscreen), &error))
    {
      g_warning ("Could not blur a %ux%u area: %s", width, height, error->message);
      return FALSE;
    }

  data->texture = g_steal_pointer (&texture);
  data->framebuffer = COGL_FRAMEBUFFER (g_steal_pointer (&offscreen));
  cogl_pipeline_set_layer_texture (data->pipeline, 0, data->texture);
  setup_projection_matrix (data->framebuffer, width, height);

  return TRUE;
}

static unsigned int
result_capacity (unsigned int size)
{
  return (size + RESULT_SIZE_STEP - 1) / RESULT_SIZE_STEP * RESULT_SIZE_STEP;
}

static gboolean
result_fits (CoglTexture  *texture,
             unsigned int  width,
             unsigned int  height)
{
  return texture &&
    cogl_texture_get_width (texture) >= width &&
    cogl_texture_get_height (texture) >= height &&
    cogl_texture_get_width (texture) <= result_capacity (width) + RESULT_SIZE_STEP &&
    cogl_texture_get_height (texture) <= result_capacity (height) + RESULT_SIZE_STEP;
}

static void
show_result_area (ShellBlurEffect *self)
{
  float width = cogl_texture_get_width (self->brightness_fb.texture);
  float height = cogl_texture_get_height (self->brightness_fb.texture);
  float end[2] = {
    (self->result_width - 0.5f) / width,
    (self->result_height - 0.5f) / height,
  };
  graphene_matrix_t matrix;

  graphene_matrix_init_scale (&matrix, self->result_width / width, self->result_height / height, 1.f);
  cogl_pipeline_set_layer_matrix (self->brightness_fb.pipeline, 0, &matrix);
  cogl_pipeline_set_uniform_float (self->brightness_fb.pipeline, self->result_area_end_uniform, 2, 1, end);
  self->result.extent[0] = self->result_width / width;
  self->result.extent[1] = self->result_height / height;
  self->result.bounds[0] = 0.5f / width;
  self->result.bounds[1] = 0.5f / height;
  self->result.bounds[2] = end[0];
  self->result.bounds[3] = end[1];
}

static float
blur_reach (ShellBlurEffect *self)
{
  return ceilf (1.5f * self->radius);
}

static float
lens_band (ShellBlurEffect *self)
{
  float width, height;

  if (self->mode != SHELL_BLUR_MODE_BACKGROUND || !is_rina (self->style))
    return 0.f;

  clutter_actor_get_size (self->actor, &width, &height);
  return shell_blur_rina_reach (self->corner_radius, width, height);
}

static gboolean
lies_beside (ShellBlurEffect *self,
             ShellBlurEffect *other)
{
  return other != self && other->mode == SHELL_BLUR_MODE_BACKGROUND &&
    clutter_actor_is_mapped (other->actor) &&
    clutter_actor_get_paint_opacity (other->actor) > 0 &&
    !clutter_actor_contains (other->actor, self->actor) &&
    !clutter_actor_contains (self->actor, other->actor);
}

static void
find_room (ShellBlurEffect *self)
{
  float reach = lens_band (self);
  graphene_rect_t own, grown;
  GList *l;

  self->room[0] = self->room[1] = self->room[2] = self->room[3] = reach;
  if (self->style != SHELL_BLUR_STYLE_RINA)
    return;

  clutter_actor_get_transformed_extents (self->actor, &own);
  graphene_rect_inset_r (&own, -reach, -reach, &grown);
  for (l = surfaces; l; l = l->next)
    {
      ShellBlurEffect *other = l->data;
      graphene_rect_t box;
      float left, top, right, bottom;

      if (!lies_beside (self, other))
        continue;

      clutter_actor_get_transformed_extents (other->actor, &box);
      if (!graphene_rect_intersection (&grown, &box, NULL))
        continue;

      left = own.origin.x - (box.origin.x + box.size.width);
      top = own.origin.y - (box.origin.y + box.size.height);
      right = box.origin.x - (own.origin.x + own.size.width);
      bottom = box.origin.y - (own.origin.y + own.size.height);
      if (left >= 0.f)
        self->room[0] = MIN (self->room[0], left);
      if (top >= 0.f)
        self->room[1] = MIN (self->room[1], top);
      if (right >= 0.f)
        self->room[2] = MIN (self->room[2], right);
      if (bottom >= 0.f)
        self->room[3] = MIN (self->room[3], bottom);
    }
}

static void
pad_area (ClutterPaintContext *paint_context,
          ClutterActorBox     *area,
          float                pad)
{
  CoglFramebuffer *framebuffer = clutter_paint_context_get_framebuffer (paint_context);

  area->x1 = MIN (area->x1, MAX (area->x1 - pad, 0.f));
  area->y1 = MIN (area->y1, MAX (area->y1 - pad, 0.f));
  area->x2 = MAX (area->x2, MIN (area->x2 + pad, cogl_framebuffer_get_width (framebuffer)));
  area->y2 = MAX (area->y2, MIN (area->y2 + pad, cogl_framebuffer_get_height (framebuffer)));
}

static void
sync_spread (ShellBlurEffect *self)
{
  gboolean spreads = self->actor &&
    self->mode == SHELL_BLUR_MODE_BACKGROUND &&
    is_live (self->style);

  if (spreads && !self->spread)
    self->spread = shell_backdrop_spread_new (CLUTTER_ACTOR_META (self), self->backdrops);
  else if (!spreads)
    g_clear_pointer (&self->spread, shell_backdrop_spread_free);
}

static void
shell_blur_effect_set_actor (ClutterActorMeta *meta,
                             ClutterActor     *actor)
{
  ShellBlurEffect *self = SHELL_BLUR_EFFECT (meta);
  ClutterActorMetaClass *meta_class;

  meta_class = CLUTTER_ACTOR_META_CLASS (shell_blur_effect_parent_class);
  meta_class->set_actor (meta, actor);

  /* clear out the previous state */
  clear_framebuffers (self);
  g_hash_table_remove_all (self->backdrops);
  g_clear_object (&self->last_backdrop);

  /* we keep a back pointer here, to avoid going through the ActorMeta */
  self->actor = clutter_actor_meta_get_actor (meta);
  surfaces = g_list_remove (surfaces, self);
  if (self->actor)
    surfaces = g_list_prepend (surfaces, self);
  sync_spread (self);
}

static float
stage_to_framebuffer (ShellBlurEffect     *self,
                      ClutterPaintContext *paint_context,
                      float               *offset_x,
                      float               *offset_y)
{
  ClutterStageView *stage_view = clutter_paint_context_get_stage_view (paint_context);
  CoglFramebuffer *framebuffer;
  ClutterActor *stage;
  MtkRectangle layout;
  float scale;

  if (stage_view)
    {
      scale = clutter_stage_view_get_scale (stage_view);
      clutter_stage_view_get_layout (stage_view, &layout);
      *offset_x = -layout.x * scale;
      *offset_y = -layout.y * scale;
      return scale;
    }

  framebuffer = clutter_paint_context_get_framebuffer (paint_context);
  stage = clutter_actor_get_stage (self->actor);
  *offset_x = cogl_framebuffer_get_viewport_x (framebuffer);
  *offset_y = cogl_framebuffer_get_viewport_y (framebuffer);
  return cogl_framebuffer_get_viewport_width (framebuffer) / clutter_actor_get_width (stage);
}

static float
update_actor_box (ShellBlurEffect     *self,
                  ClutterPaintContext *paint_context,
                  ClutterActorBox     *source_actor_box)
{
  float scale = 1.0f;
  float offset_x, offset_y;
  float origin_x, origin_y;
  float width, height;

  switch (self->mode)
    {
    case SHELL_BLUR_MODE_ACTOR:
      clutter_actor_get_allocation_box (self->actor, source_actor_box);
      break;

    case SHELL_BLUR_MODE_BACKGROUND:
      scale = stage_to_framebuffer (self, paint_context, &offset_x, &offset_y);
      clutter_actor_get_transformed_position (self->actor, &origin_x, &origin_y);
      clutter_actor_get_transformed_size (self->actor, &width, &height);

      clutter_actor_box_set_origin (source_actor_box,
                                    origin_x * scale + offset_x,
                                    origin_y * scale + offset_y);
      clutter_actor_box_set_size (source_actor_box, width * scale, height * scale);
      break;
    }

  clutter_actor_box_clamp_to_pixel (source_actor_box);
  return scale;
}

static gboolean
fit_to_framebuffer (ClutterPaintContext *paint_context,
                    ClutterActorBox     *area)
{
  CoglFramebuffer *framebuffer = clutter_paint_context_get_framebuffer (paint_context);
  float width = cogl_framebuffer_get_width (framebuffer);
  float height = cogl_framebuffer_get_height (framebuffer);

  if (area->x2 - area->x1 > width)
    {
      area->x1 = MAX (area->x1, 0.f);
      area->x2 = MIN (area->x2, width);
    }
  if (area->y2 - area->y1 > height)
    {
      area->y1 = MAX (area->y1, 0.f);
      area->y2 = MIN (area->y2, height);
    }

  return area->x1 < area->x2 && area->y1 < area->y2 &&
         area->x1 < width && area->x2 > 0.f &&
         area->y1 < height && area->y2 > 0.f;
}

static void
update_paint_box (ShellBlurEffect       *self,
                  const ClutterActorBox *actor_box,
                  const ClutterActorBox *area)
{
  float width, height, scale_x, scale_y;

  clutter_actor_get_size (self->actor, &width, &height);
  scale_x = width / (actor_box->x2 - actor_box->x1);
  scale_y = height / (actor_box->y2 - actor_box->y1);
  self->paint_box = (ClutterActorBox) {
    (area->x1 - actor_box->x1) * scale_x,
    (area->y1 - actor_box->y1) * scale_y,
    (area->x2 - actor_box->x1) * scale_x,
    (area->y2 - actor_box->y1) * scale_y,
  };
}

static void
paint_box_map (ShellBlurEffect *self,
               float           *map)
{
  map[0] = self->paint_box.x1;
  map[1] = self->paint_box.y1;
  map[2] = self->paint_box.x2 - self->paint_box.x1;
  map[3] = self->paint_box.y2 - self->paint_box.y1;
}

static void
add_shown_rectangle (ShellBlurEffect  *self,
                     ClutterPaintNode *node)
{
  const ClutterActorBox *box = &self->paint_box;
  float box_width = box->x2 - box->x1;
  float box_height = box->y2 - box->y1;
  float width, height;
  ClutterActorBox shown;

  clutter_actor_get_size (self->actor, &width, &height);
  shown = (ClutterActorBox) {
    MAX (box->x1, 0.f), MAX (box->y1, 0.f),
    MIN (box->x2, width), MIN (box->y2, height),
  };
  clutter_paint_node_add_texture_rectangle (node, &shown,
                                            (shown.x1 - box->x1) / box_width,
                                            (shown.y1 - box->y1) / box_height,
                                            (shown.x2 - box->x1) / box_width,
                                            (shown.y2 - box->y1) / box_height);
}

static void
add_blurred_pipeline (ShellBlurEffect  *self,
                      ClutterPaintNode *node,
                      uint8_t           paint_opacity)
{
  g_autoptr (ClutterPaintNode) pipeline_node = NULL;
  float map[4];

  paint_box_map (self, map);
  update_brightness (self, self->brightness_fb.pipeline, map,
                     &self->result, &self->sharp, paint_opacity);

  pipeline_node = clutter_pipeline_node_new (self->brightness_fb.pipeline);
  clutter_paint_node_set_static_name (pipeline_node, "ShellBlurEffect (final)");
  clutter_paint_node_add_child (node, pipeline_node);

  add_shown_rectangle (self, pipeline_node);
}

static ClutterPaintNode *
create_blur_nodes (ShellBlurEffect  *self,
                   ClutterPaintNode *node,
                   uint8_t           paint_opacity)
{
  g_autoptr (ClutterPaintNode) brightness_node = NULL;
  g_autoptr (ClutterPaintNode) blur_node = NULL;
  float map[4];

  paint_box_map (self, map);
  update_brightness (self, self->brightness_fb.pipeline, map,
                     &self->result, &self->sharp, paint_opacity);
  brightness_node = clutter_layer_node_new_to_framebuffer (self->brightness_fb.framebuffer,
                                                           self->brightness_fb.pipeline);
  clutter_paint_node_set_static_name (brightness_node, "ShellBlurEffect (brightness)");
  clutter_paint_node_add_child (node, brightness_node);
  add_shown_rectangle (self, brightness_node);

  blur_node = clutter_blur_node_new (self->tex_width, self->tex_height, self->radius);
  clutter_paint_node_set_static_name (blur_node, "ShellBlurEffect (blur)");
  clutter_paint_node_add_child (brightness_node, blur_node);
  clutter_paint_node_add_rectangle (blur_node,
                                    &(ClutterActorBox) {
                                      0.f, 0.f,
                                      self->result_width,
                                      self->result_height,
                                    });

  self->cache_flags |= BLUR_APPLIED;

  return g_steal_pointer (&blur_node);
}

static void
paint_background (ShellBlurEffect     *self,
                  ClutterPaintNode    *node,
                  CoglPipeline        *pipeline)
{
  g_autoptr (ClutterPaintNode) background_node = clutter_pipeline_node_new (pipeline);

  clutter_paint_node_set_static_name (background_node, "ShellBlurEffect (backdrop)");
  clutter_paint_node_add_child (node, background_node);
  clutter_paint_node_add_rectangle (background_node,
                                    &(ClutterActorBox) {
                                      0.f, 0.f,
                                      self->tex_width,
                                      self->tex_height,
                                    });
}

static gboolean
texture_fits (CoglTexture  *texture,
              unsigned int  width,
              unsigned int  height)
{
  return texture &&
    cogl_texture_get_width (texture) == width &&
    cogl_texture_get_height (texture) == height;
}

static gboolean
update_framebuffers (ShellBlurEffect *self,
                     ClutterActorBox *area)
{
  unsigned int result_width, result_height;
  float width, height;

  clutter_actor_box_get_size (area, &width, &height);

  if (width <= 0 || height <= 0)
    return FALSE;

  if (self->tex_width == width && self->tex_height == height)
    return self->brightness_fb.framebuffer != NULL;

  result_width = ((unsigned int) width + 1) / 2;
  result_height = ((unsigned int) height + 1) / 2;
  self->cache_flags = 0;

  if (!result_fits (self->brightness_fb.texture, result_width, result_height))
    {
      clear_framebuffer_data (&self->brightness_fb);
      if (!update_fbo (&self->brightness_fb,
                       result_capacity (result_width), result_capacity (result_height)))
        return FALSE;
    }

  if (self->mode == SHELL_BLUR_MODE_ACTOR &&
      !texture_fits (self->actor_fb.texture, width, height))
    {
      clear_framebuffer_data (&self->actor_fb);
      if (!update_fbo (&self->actor_fb, width, height))
        return FALSE;
    }

  self->tex_width = width;
  self->tex_height = height;
  self->result_width = result_width;
  self->result_height = result_height;
  show_result_area (self);

  return TRUE;
}

static void
add_actor_node (ShellBlurEffect  *self,
                ClutterPaintNode *node,
                int               opacity)
{
  g_autoptr (ClutterPaintNode) actor_node = NULL;

  actor_node = clutter_actor_node_new (self->actor, opacity);
  clutter_paint_node_add_child (node, actor_node);
}

static void
paint_actor_offscreen (ShellBlurEffect         *self,
                       ClutterPaintNode        *node,
                       ClutterEffectPaintFlags  flags)
{
  gboolean actor_dirty;

  actor_dirty = (flags & CLUTTER_EFFECT_PAINT_ACTOR_DIRTY) != 0;

  /* The actor offscreen framebuffer is updated already */
  if (actor_dirty || !(self->cache_flags & ACTOR_PAINTED))
    {
      g_autoptr (ClutterPaintNode) layer_node = NULL;

      layer_node = clutter_layer_node_new_to_framebuffer (self->actor_fb.framebuffer,
                                                          self->actor_fb.pipeline);
      clutter_paint_node_set_static_name (layer_node, "ShellBlurEffect (actor offscreen)");
      clutter_paint_node_add_child (node, layer_node);
      clutter_paint_node_add_rectangle (layer_node,
                                        &(ClutterActorBox) {
                                          0.f, 0.f,
                                          self->tex_width,
                                          self->tex_height,
                                        });

      add_actor_node (self, layer_node, 255);

      self->cache_flags |= ACTOR_PAINTED;
    }
  else
    {
      g_autoptr (ClutterPaintNode) pipeline_node = NULL;

      pipeline_node = clutter_pipeline_node_new (self->actor_fb.pipeline);
      clutter_paint_node_set_static_name (pipeline_node,
                                          "ShellBlurEffect (actor texture)");
      clutter_paint_node_add_child (node, pipeline_node);
      clutter_paint_node_add_rectangle (pipeline_node,
                                        &(ClutterActorBox) {
                                          0.f, 0.f,
                                          self->tex_width,
                                          self->tex_height,
                                        });
    }
}

static gboolean
needs_repaint (ShellBlurEffect         *self,
               ClutterEffectPaintFlags  flags,
               gboolean                 background_changed)
{
  gboolean actor_cached;
  gboolean blur_cached;
  gboolean actor_dirty;

  actor_dirty = (flags & CLUTTER_EFFECT_PAINT_ACTOR_DIRTY) != 0;
  blur_cached = (self->cache_flags & BLUR_APPLIED) != 0;
  actor_cached = (self->cache_flags & ACTOR_PAINTED) != 0;

  switch (self->mode)
    {
    case SHELL_BLUR_MODE_ACTOR:
      return actor_dirty || !blur_cached || !actor_cached;

    case SHELL_BLUR_MODE_BACKGROUND:
      return background_changed || !blur_cached;
    }

  return TRUE;
}

static void
show_texture (CoglPipeline *pipeline,
              int           layer,
              CoglTexture  *texture)
{
  if (cogl_pipeline_get_layer_texture (pipeline, layer) != texture)
    cogl_pipeline_set_layer_texture (pipeline, layer, texture);
}

static CoglPipeline *
wallpaper_pipeline (ShellBlurEffect *self,
                    unsigned int     index,
                    CoglTexture     *texture)
{
  CoglPipeline *pipeline;

  while (self->wallpaper_pipelines->len <= index)
    g_ptr_array_add (self->wallpaper_pipelines,
                     create_brightness_pipeline (get_cogl_context (), self->fluted));

  pipeline = g_ptr_array_index (self->wallpaper_pipelines, index);
  show_texture (pipeline, 0, texture);
  if (is_rina (self->style))
    show_texture (pipeline, SHELL_BLUR_RINA_SHARP_LAYER, texture);
  return pipeline;
}

static MetaWallpaperFrost
wallpaper_frost (ShellBlurStyle style)
{
  switch (style)
    {
    case SHELL_BLUR_STYLE_MARIS:
      return META_WALLPAPER_FROST_WIDE;
    case SHELL_BLUR_STYLE_RINA_WALLPAPER:
      return META_WALLPAPER_FROST_CLEAR;
    case SHELL_BLUR_STYLE_LUCA:
    case SHELL_BLUR_STYLE_WALLPAPER:
    case SHELL_BLUR_STYLE_NIKO:
    case SHELL_BLUR_STYLE_NIKO_WALLPAPER:
    case SHELL_BLUR_STYLE_RINA:
      break;
    }

  return META_WALLPAPER_FROST_BLURRED;
}

typedef struct
{
  MetaWallpaperFrost frost;
  graphene_rect_t extents;
  float scale_x;
  float scale_y;
  unsigned int index;
} WallpaperPieces;

typedef struct
{
  CoglTexture *texture;
  CoglPipeline *pipeline;
  ClutterActorBox box;
  float coords[4];
  float map[4];
} WallpaperPiece;

static gboolean
start_wallpaper_pieces (ShellBlurEffect *self,
                        WallpaperPieces *pieces)
{
  float width, height;

  clutter_actor_get_transformed_extents (self->actor, &pieces->extents);
  clutter_actor_get_size (self->actor, &width, &height);
  if (pieces->extents.size.width <= 0.f || pieces->extents.size.height <= 0.f)
    return FALSE;

  pieces->frost = wallpaper_frost (self->style);
  pieces->scale_x = width / pieces->extents.size.width;
  pieces->scale_y = height / pieces->extents.size.height;
  pieces->index = 0;
  return TRUE;
}

static gboolean
next_wallpaper_piece (ShellBlurEffect *self,
                      WallpaperPieces *pieces,
                      WallpaperPiece  *piece)
{
  MetaCompositor *compositor = get_compositor ();
  MtkRectangle area;

  while ((piece->texture = meta_compositor_get_frosted_wallpaper (compositor, pieces->frost,
                                                                  pieces->index, &area)))
    {
      graphene_rect_t whole = mtk_rectangle_to_graphene_rect (&area);
      const graphene_rect_t *extents = &pieces->extents;
      graphene_rect_t shown;
      unsigned int index = pieces->index++;

      if (!graphene_rect_intersection (extents, &whole, &shown))
        continue;

      piece->box = (ClutterActorBox) {
        (shown.origin.x - extents->origin.x) * pieces->scale_x,
        (shown.origin.y - extents->origin.y) * pieces->scale_y,
        (shown.origin.x + shown.size.width - extents->origin.x) * pieces->scale_x,
        (shown.origin.y + shown.size.height - extents->origin.y) * pieces->scale_y,
      };
      piece->coords[0] = (shown.origin.x - whole.origin.x) / whole.size.width;
      piece->coords[1] = (shown.origin.y - whole.origin.y) / whole.size.height;
      piece->coords[2] = (shown.origin.x + shown.size.width - whole.origin.x) / whole.size.width;
      piece->coords[3] = (shown.origin.y + shown.size.height - whole.origin.y) / whole.size.height;
      piece->map[2] = (piece->box.x2 - piece->box.x1) / (piece->coords[2] - piece->coords[0]);
      piece->map[3] = (piece->box.y2 - piece->box.y1) / (piece->coords[3] - piece->coords[1]);
      piece->map[0] = piece->box.x1 - piece->coords[0] * piece->map[2];
      piece->map[1] = piece->box.y1 - piece->coords[1] * piece->map[3];
      piece->pipeline = wallpaper_pipeline (self, index, piece->texture);
      return TRUE;
    }

  return FALSE;
}

static void
paint_wallpaper (ShellBlurEffect  *self,
                 ClutterPaintNode *node,
                 uint8_t           paint_opacity)
{
  WallpaperPieces pieces;
  WallpaperPiece piece;

  if (!start_wallpaper_pieces (self, &pieces))
    return;

  while (next_wallpaper_piece (self, &pieces, &piece))
    {
      g_autoptr (ClutterPaintNode) wallpaper_node = NULL;

      update_brightness (self, piece.pipeline, piece.map, NULL, &WHOLE, paint_opacity);
      wallpaper_node = clutter_pipeline_node_new (piece.pipeline);
      clutter_paint_node_set_static_name (wallpaper_node, "ShellBlurEffect (wallpaper)");
      clutter_paint_node_add_child (node, wallpaper_node);
      clutter_paint_node_add_texture_rectangle (wallpaper_node, &piece.box,
                                                piece.coords[0], piece.coords[1],
                                                piece.coords[2], piece.coords[3]);
    }
}

static void
take_sharp (ShellBlurEffect *self,
            CoglPipeline    *backdrop,
            const float     *shown_area)
{
  CoglTexture *texture = cogl_pipeline_get_layer_texture (backdrop, 0);

  self->sharp.extent[0] = self->tex_width / (float) cogl_texture_get_width (texture);
  self->sharp.extent[1] = self->tex_height / (float) cogl_texture_get_height (texture);
  memcpy (self->sharp.bounds, shown_area, sizeof (self->sharp.bounds));
  show_texture (self->brightness_fb.pipeline, SHELL_BLUR_RINA_SHARP_LAYER, texture);
}

static gboolean
paint_live (ShellBlurEffect         *self,
            ClutterPaintNode        *node,
            ClutterPaintContext     *paint_context,
            ClutterEffectPaintFlags  flags,
            uint8_t                  paint_opacity)
{
  g_autoptr (ClutterPaintNode) blur_node = NULL;
  CoglPipeline *backdrop = NULL;
  ClutterActorBox actor_box;
  ClutterActorBox area;
  gboolean background_changed = FALSE;
  float shown_area[4];
  float scale;

  scale = update_actor_box (self, paint_context, &actor_box);
  area = actor_box;
  if (self->mode == SHELL_BLUR_MODE_BACKGROUND &&
      !fit_to_framebuffer (paint_context, &area))
    return FALSE;
  pad_area (paint_context, &area, ceilf (lens_band (self) * scale));

  if (!update_framebuffers (self, &area))
    return FALSE;

  update_paint_box (self, &actor_box, &area);

  if (self->mode == SHELL_BLUR_MODE_BACKGROUND)
    {
      shell_backdrop_spread_set_reach (self->spread, blur_reach (self), lens_band (self));
      backdrop = shell_backdrop_capture (self->backdrops, self->actor,
                                         paint_context, &actor_box, &area,
                                         scale, shown_area, &background_changed);
      if (!backdrop)
        return FALSE;

      if (is_rina (self->style))
        take_sharp (self, backdrop, shown_area);

      background_changed |= backdrop != self->last_backdrop;
      g_set_object (&self->last_backdrop, backdrop);
      if (!clutter_paint_context_get_stage_view (paint_context))
        g_hash_table_remove (self->backdrops, NULL);
    }

  if (!needs_repaint (self, flags, background_changed))
    {
      add_blurred_pipeline (self, node, paint_opacity);
      return TRUE;
    }

  blur_node = create_blur_nodes (self, node, paint_opacity);
  if (self->mode == SHELL_BLUR_MODE_ACTOR)
    paint_actor_offscreen (self, blur_node, flags);
  else
    paint_background (self, blur_node, backdrop);

  return TRUE;
}

static void
shell_blur_effect_paint_node (ClutterEffect           *effect,
                              ClutterPaintNode        *node,
                              ClutterPaintContext     *paint_context,
                              ClutterEffectPaintFlags  flags)
{
  ShellBlurEffect *self = SHELL_BLUR_EFFECT (effect);
  gboolean lit_by_rina;
  uint8_t paint_opacity;
  float offset_x, offset_y;

  g_assert (self->actor != NULL);

  if (self->radius <= 0)
    {
      add_actor_node (self, node, -1);
      return;
    }

  ensure_pipelines (self);
  paint_opacity = clutter_actor_get_paint_opacity (self->actor);

  if (self->mode == SHELL_BLUR_MODE_ACTOR)
    {
      if (!paint_live (self, node, paint_context, flags, paint_opacity))
        add_actor_node (self, node, -1);
      return;
    }

  lit_by_rina = is_rina (self->style) && find_open_edges (self, self->open_edges);
  find_room (self);
  self->scale = stage_to_framebuffer (self, paint_context, &offset_x, &offset_y);
  if (!is_live (self->style))
    paint_wallpaper (self, node, paint_opacity);
  else if (!paint_live (self, node, paint_context, flags, paint_opacity))
    {
      add_actor_node (self, node, -1);
      return;
    }

  add_actor_node (self, node, -1);
  if (!lit_by_rina)
    shell_blur_add_outline (self->actor, node, &self->outline, self->corner_radius, paint_opacity);
}

static gboolean
shell_blur_effect_modify_paint_volume (ClutterEffect      *effect,
                                       ClutterPaintVolume *volume)
{
  ShellBlurEffect *self = SHELL_BLUR_EFFECT (effect);
  float band = lens_band (self);
  graphene_point3d_t origin;

  if (band <= 0.f)
    return TRUE;

  clutter_paint_volume_get_origin (volume, &origin);
  origin.x -= band;
  origin.y -= band;
  clutter_paint_volume_set_origin (volume, &origin);
  clutter_paint_volume_set_width (volume, clutter_paint_volume_get_width (volume) + 2.f * band);
  clutter_paint_volume_set_height (volume, clutter_paint_volume_get_height (volume) + 2.f * band);
  return TRUE;
}

static void
shell_blur_effect_unrealize (ClutterEffect *effect)
{
  clear_graphics (SHELL_BLUR_EFFECT (effect));

  CLUTTER_EFFECT_CLASS (shell_blur_effect_parent_class)->unrealize (effect);
}

static void
shell_blur_effect_finalize (GObject *object)
{
  ShellBlurEffect *self = (ShellBlurEffect *)object;

  surfaces = g_list_remove (surfaces, self);
  clear_graphics (self);
  g_clear_pointer (&self->wallpaper_pipelines, g_ptr_array_unref);
  g_clear_pointer (&self->backdrops, g_hash_table_unref);
  g_clear_pointer (&self->lenses, g_ptr_array_unref);
  g_clear_pointer (&self->spread, shell_backdrop_spread_free);

  G_OBJECT_CLASS (shell_blur_effect_parent_class)->finalize (object);
}

static void
shell_blur_effect_get_property (GObject    *object,
                                guint       prop_id,
                                GValue     *value,
                                GParamSpec *pspec)
{
  ShellBlurEffect *self = SHELL_BLUR_EFFECT (object);

  switch (prop_id)
    {
    case PROP_RADIUS:
      g_value_set_int (value, self->radius);
      break;

    case PROP_BRIGHTNESS:
      g_value_set_float (value, self->brightness);
      break;

    case PROP_CORNER_RADIUS:
      g_value_set_float (value, self->corner_radius);
      break;

    case PROP_BRIGHT_DIM:
      g_value_set_float (value, self->bright_dim);
      break;

    case PROP_DARK_LIFT:
      g_value_set_float (value, self->dark_lift);
      break;

    case PROP_SATURATION:
      g_value_set_float (value, self->saturation);
      break;

    case PROP_MODE:
      g_value_set_enum (value, self->mode);
      break;

    case PROP_STYLE:
      g_value_set_enum (value, self->style);
      break;

    case PROP_FLUTED:
      g_value_set_boolean (value, self->fluted);
      break;

    default:
      G_OBJECT_WARN_INVALID_PROPERTY_ID (object, prop_id, pspec);
    }
}

static void
shell_blur_effect_set_property (GObject      *object,
                                guint         prop_id,
                                const GValue *value,
                                GParamSpec   *pspec)
{
  ShellBlurEffect *self = SHELL_BLUR_EFFECT (object);

  switch (prop_id)
    {
    case PROP_RADIUS:
      shell_blur_effect_set_radius (self, g_value_get_int (value));
      break;

    case PROP_BRIGHTNESS:
      shell_blur_effect_set_brightness (self, g_value_get_float (value));
      break;

    case PROP_CORNER_RADIUS:
      if (self->corner_radius != g_value_get_float (value))
        {
          self->corner_radius = g_value_get_float (value);
          if (self->actor && is_rina (self->style))
            clutter_actor_queue_relayout (self->actor);
          if (self->actor)
            clutter_effect_queue_repaint (CLUTTER_EFFECT (self));
          g_object_notify_by_pspec (object, properties[PROP_CORNER_RADIUS]);
        }
      break;

    case PROP_BRIGHT_DIM:
      if (self->bright_dim != g_value_get_float (value))
        {
          self->bright_dim = g_value_get_float (value);
          if (self->actor)
            clutter_effect_queue_repaint (CLUTTER_EFFECT (self));
          g_object_notify_by_pspec (object, properties[PROP_BRIGHT_DIM]);
        }
      break;

    case PROP_DARK_LIFT:
      if (self->dark_lift != g_value_get_float (value))
        {
          self->dark_lift = g_value_get_float (value);
          if (self->actor)
            clutter_effect_queue_repaint (CLUTTER_EFFECT (self));
          g_object_notify_by_pspec (object, properties[PROP_DARK_LIFT]);
        }
      break;

    case PROP_SATURATION:
      if (self->saturation != g_value_get_float (value))
        {
          self->saturation = g_value_get_float (value);
          if (self->actor)
            clutter_effect_queue_repaint (CLUTTER_EFFECT (self));
          g_object_notify_by_pspec (object, properties[PROP_SATURATION]);
        }
      break;

    case PROP_MODE:
      shell_blur_effect_set_mode (self, g_value_get_enum (value));
      break;

    case PROP_STYLE:
      shell_blur_effect_set_style (self, g_value_get_enum (value));
      break;

    case PROP_FLUTED:
      self->fluted = g_value_get_boolean (value);
      break;

    default:
      G_OBJECT_WARN_INVALID_PROPERTY_ID (object, prop_id, pspec);
    }
}

static void
set_outline (ShellBlurEffect        *self,
             const ShellBlurOutline *outline)
{
  if (memcmp (&self->outline, outline, sizeof (ShellBlurOutline)) == 0)
    return;

  self->outline = *outline;
  if (self->actor)
    clutter_effect_queue_repaint (CLUTTER_EFFECT (self));
}

static void
shell_blur_effect_class_init (ShellBlurEffectClass *klass)
{
  GObjectClass *object_class = G_OBJECT_CLASS (klass);
  ClutterActorMetaClass *meta_class = CLUTTER_ACTOR_META_CLASS (klass);
  ClutterEffectClass *effect_class = CLUTTER_EFFECT_CLASS (klass);

  object_class->finalize = shell_blur_effect_finalize;
  object_class->get_property = shell_blur_effect_get_property;
  object_class->set_property = shell_blur_effect_set_property;

  meta_class->set_actor = shell_blur_effect_set_actor;

  effect_class->paint_node = shell_blur_effect_paint_node;
  effect_class->modify_paint_volume = shell_blur_effect_modify_paint_volume;
  effect_class->unrealize = shell_blur_effect_unrealize;

  properties[PROP_RADIUS] =
    g_param_spec_int ("radius", NULL, NULL,
                      0, G_MAXINT, 0,
                      G_PARAM_READWRITE | G_PARAM_STATIC_STRINGS | G_PARAM_EXPLICIT_NOTIFY);

  properties[PROP_BRIGHTNESS] =
    g_param_spec_float ("brightness", NULL, NULL,
                        0.f, 1.f, 1.f,
                        G_PARAM_READWRITE | G_PARAM_STATIC_STRINGS | G_PARAM_EXPLICIT_NOTIFY);

  properties[PROP_CORNER_RADIUS] =
    g_param_spec_float ("corner-radius", NULL, NULL,
                        0.f, G_MAXFLOAT, 0.f,
                        G_PARAM_READWRITE | G_PARAM_STATIC_STRINGS | G_PARAM_EXPLICIT_NOTIFY);

  properties[PROP_BRIGHT_DIM] =
    g_param_spec_float ("bright-dim", NULL, NULL,
                        0.f, 1.f, 0.f,
                        G_PARAM_READWRITE | G_PARAM_STATIC_STRINGS | G_PARAM_EXPLICIT_NOTIFY);

  properties[PROP_DARK_LIFT] =
    g_param_spec_float ("dark-lift", NULL, NULL,
                        0.f, 1.f, 0.f,
                        G_PARAM_READWRITE | G_PARAM_STATIC_STRINGS | G_PARAM_EXPLICIT_NOTIFY);

  properties[PROP_SATURATION] =
    g_param_spec_float ("saturation", NULL, NULL,
                        0.f, 2.f, 1.f,
                        G_PARAM_READWRITE | G_PARAM_STATIC_STRINGS | G_PARAM_EXPLICIT_NOTIFY);

  properties[PROP_MODE] =
    g_param_spec_enum ("mode", NULL, NULL,
                       SHELL_TYPE_BLUR_MODE,
                       SHELL_BLUR_MODE_ACTOR,
                       G_PARAM_READWRITE | G_PARAM_STATIC_STRINGS | G_PARAM_EXPLICIT_NOTIFY);

  properties[PROP_STYLE] =
    g_param_spec_enum ("style", NULL, NULL,
                       SHELL_TYPE_BLUR_STYLE,
                       SHELL_BLUR_STYLE_LUCA,
                       G_PARAM_READWRITE | G_PARAM_STATIC_STRINGS | G_PARAM_EXPLICIT_NOTIFY);

  properties[PROP_FLUTED] =
    g_param_spec_boolean ("fluted", NULL, NULL,
                          FALSE,
                          G_PARAM_READWRITE | G_PARAM_CONSTRUCT_ONLY | G_PARAM_STATIC_STRINGS);

  g_object_class_install_properties (object_class, N_PROPS, properties);
}

static void
shell_blur_effect_init (ShellBlurEffect *self)
{
  self->mode = SHELL_BLUR_MODE_ACTOR;
  self->radius = 0;
  self->brightness = 1.f;
  self->saturation = 1.f;

  self->backdrops = shell_backdrop_cache_new ();
  self->lenses = g_ptr_array_new ();
  self->wallpaper_pipelines = g_ptr_array_new_with_free_func (g_object_unref);
}

ShellBlurEffect *
shell_blur_effect_new (void)
{
  return g_object_new (SHELL_TYPE_BLUR_EFFECT, NULL);
}

int
shell_blur_effect_get_radius (ShellBlurEffect *self)
{
  g_return_val_if_fail (SHELL_IS_BLUR_EFFECT (self), -1);

  return self->radius;
}

void
shell_blur_effect_set_radius (ShellBlurEffect *self,
                              int              radius)
{
  g_return_if_fail (SHELL_IS_BLUR_EFFECT (self));

  if (self->radius == radius)
    return;

  self->radius = radius;
  self->cache_flags &= ~BLUR_APPLIED;

  if (self->actor)
    clutter_effect_queue_repaint (CLUTTER_EFFECT (self));

  g_object_notify_by_pspec (G_OBJECT (self), properties[PROP_RADIUS]);
}

float
shell_blur_effect_get_brightness (ShellBlurEffect *self)
{
  g_return_val_if_fail (SHELL_IS_BLUR_EFFECT (self), -1);

  return self->brightness;
}

void
shell_blur_effect_set_brightness (ShellBlurEffect *self,
                                  float            brightness)
{
  g_return_if_fail (SHELL_IS_BLUR_EFFECT (self));

  if (self->brightness == brightness)
    return;

  self->brightness = brightness;
  self->cache_flags &= ~BLUR_APPLIED;

  if (self->actor)
    clutter_effect_queue_repaint (CLUTTER_EFFECT (self));

  g_object_notify_by_pspec (G_OBJECT (self), properties[PROP_BRIGHTNESS]);
}

ShellBlurMode
shell_blur_effect_get_mode (ShellBlurEffect *self)
{
  g_return_val_if_fail (SHELL_IS_BLUR_EFFECT (self), SHELL_BLUR_MODE_ACTOR);

  return self->mode;
}

void
shell_blur_effect_set_mode (ShellBlurEffect *self,
                            ShellBlurMode    mode)
{
  g_return_if_fail (SHELL_IS_BLUR_EFFECT (self));

  if (self->mode == mode)
    return;

  self->mode = mode;
  clear_framebuffers (self);
  sync_spread (self);
  if (mode == SHELL_BLUR_MODE_ACTOR)
    {
      g_hash_table_remove_all (self->backdrops);
      g_clear_object (&self->last_backdrop);
    }

  if (self->actor)
    clutter_effect_queue_repaint (CLUTTER_EFFECT (self));

  g_object_notify_by_pspec (G_OBJECT (self), properties[PROP_MODE]);
}

ShellBlurStyle
shell_blur_effect_get_style (ShellBlurEffect *self)
{
  g_return_val_if_fail (SHELL_IS_BLUR_EFFECT (self), SHELL_BLUR_STYLE_LUCA);

  return self->style;
}

void
shell_blur_effect_set_style (ShellBlurEffect *self,
                             ShellBlurStyle   style)
{
  g_return_if_fail (SHELL_IS_BLUR_EFFECT (self));

  if (self->style == style)
    return;

  self->style = style;
  clear_framebuffers (self);
  sync_spread (self);
  if (self->actor)
    clutter_actor_queue_relayout (self->actor);
  g_hash_table_remove_all (self->backdrops);
  g_clear_object (&self->last_backdrop);

  if (self->actor)
    clutter_effect_queue_repaint (CLUTTER_EFFECT (self));

  g_object_notify_by_pspec (G_OBJECT (self), properties[PROP_STYLE]);
}

/**
 * shell_blur_effect_set_outline_shade:
 * @self: a #ShellBlurEffect
 * @lift: how much lighter the outline makes what it covers
 * @dim: how much darker the outline makes what it covers
 * @spans: (array length=n_spans): start and end of each stretch that keeps
 *   the neutral line, in pixels along the outline
 * @n_spans: how many numbers @spans holds
 *
 * Paints the outline as a lighter or darker shade of what is beneath it,
 * except along @spans.
 */
void
shell_blur_effect_set_outline_shade (ShellBlurEffect *self,
                                     float            lift,
                                     float            dim,
                                     const float     *spans,
                                     int              n_spans)
{
  ShellBlurOutline outline = { .shaded = TRUE, .lift = lift, .dim = dim };
  int i;

  g_return_if_fail (SHELL_IS_BLUR_EFFECT (self));

  outline.n_spans = MIN (n_spans / 2, SHELL_BLUR_OUTLINE_SPANS);
  for (i = 0; i < outline.n_spans * 2; i++)
    outline.spans[i] = spans[i];
  set_outline (self, &outline);
}

/**
 * shell_blur_effect_clear_outline_shade:
 * @self: a #ShellBlurEffect
 *
 * Paints the outline as the neutral line again.
 */
void
shell_blur_effect_clear_outline_shade (ShellBlurEffect *self)
{
  g_return_if_fail (SHELL_IS_BLUR_EFFECT (self));

  set_outline (self, &(ShellBlurOutline) { 0 });
}

static CoglPipeline *
layer_pipeline (GHashTable           *copies,
                CoglPipeline         *material,
                ShellBlurLayerPrepare prepare,
                gpointer              data)
{
  CoglPipeline *copy = g_hash_table_lookup (copies, material);

  if (!copy)
    {
      copy = cogl_pipeline_copy (material);
      prepare (copy, NULL, data);
      g_hash_table_insert (copies, g_object_ref (material), copy);
    }
  show_texture (copy, 0, cogl_pipeline_get_layer_texture (material, 0));
  show_texture (copy, SHELL_BLUR_RINA_SHARP_LAYER,
                cogl_pipeline_get_layer_texture (material, SHELL_BLUR_RINA_SHARP_LAYER));
  return copy;
}

static void
add_layer_node (ClutterPaintNode      *node,
                CoglPipeline          *pipeline,
                const ClutterActorBox *box,
                const float           *coords,
                const float           *shapes,
                ShellBlurLayerPrepare  prepare,
                gpointer               data)
{
  g_autoptr (ClutterPaintNode) layer_node = clutter_pipeline_node_new (pipeline);
  float per_pixel[2] = {
    (coords[2] - coords[0]) / (box->x2 - box->x1),
    (coords[3] - coords[1]) / (box->y2 - box->y1),
  };
  float texture_coords[16] = {
    coords[0], coords[1], coords[2], coords[3],
    coords[0], coords[1], coords[2], coords[3],
    coords[0], coords[1], coords[2], coords[3],
    shapes[0], shapes[1], shapes[2], shapes[3],
  };

  prepare (pipeline, per_pixel, data);
  clutter_paint_node_set_static_name (layer_node, "ShellBlurEffect (layer)");
  clutter_paint_node_add_child (node, layer_node);
  clutter_paint_node_add_multitexture_rectangle (layer_node, box, texture_coords, 16);
}

static void
box_in_actor (ClutterActor          *layer,
              ClutterActor          *actor,
              const ClutterActorBox *box,
              ClutterActorBox       *within)
{
  graphene_point3d_t start = GRAPHENE_POINT3D_INIT (box->x1, box->y1, 0.f);
  graphene_point3d_t end = GRAPHENE_POINT3D_INIT (box->x2, box->y2, 0.f);

  clutter_actor_apply_relative_transform_to_point (layer, actor, &start, &start);
  clutter_actor_apply_relative_transform_to_point (layer, actor, &end, &end);
  *within = (ClutterActorBox) { start.x, start.y, end.x, end.y };
}

static float
between (float from,
         float to,
         float at)
{
  return from + (to - from) * at;
}

static void
paint_wallpaper_layer (ShellBlurEffect       *self,
                       ClutterPaintNode      *node,
                       const ClutterActorBox *box,
                       const ClutterActorBox *within,
                       uint8_t                opacity,
                       GHashTable            *copies,
                       ShellBlurLayerPrepare  prepare,
                       gpointer               data)
{
  float width = within->x2 - within->x1;
  float height = within->y2 - within->y1;
  WallpaperPieces pieces;
  WallpaperPiece piece;

  if (!start_wallpaper_pieces (self, &pieces))
    return;

  while (next_wallpaper_piece (self, &pieces, &piece))
    {
      ClutterActorBox shown, part;
      CoglPipeline *pipeline;
      float coords[4], shapes[4];

      shown = (ClutterActorBox) {
        MAX (within->x1, piece.box.x1), MAX (within->y1, piece.box.y1),
        MIN (within->x2, piece.box.x2), MIN (within->y2, piece.box.y2),
      };
      if (shown.x1 >= shown.x2 || shown.y1 >= shown.y2)
        continue;

      shapes[0] = (shown.x1 - within->x1) / width;
      shapes[1] = (shown.y1 - within->y1) / height;
      shapes[2] = (shown.x2 - within->x1) / width;
      shapes[3] = (shown.y2 - within->y1) / height;
      part = (ClutterActorBox) {
        between (box->x1, box->x2, shapes[0]), between (box->y1, box->y2, shapes[1]),
        between (box->x1, box->x2, shapes[2]), between (box->y1, box->y2, shapes[3]),
      };
      coords[0] = (shown.x1 - piece.map[0]) / piece.map[2];
      coords[1] = (shown.y1 - piece.map[1]) / piece.map[3];
      coords[2] = (shown.x2 - piece.map[0]) / piece.map[2];
      coords[3] = (shown.y2 - piece.map[1]) / piece.map[3];

      pipeline = layer_pipeline (copies, piece.pipeline, prepare, data);
      update_brightness (self, pipeline, piece.map, NULL, &WHOLE, opacity);
      add_layer_node (node, pipeline, &part, coords, shapes, prepare, data);
    }
}

/**
 * shell_blur_effect_paint_layer: (skip)
 * @self: a glass #ShellBlurEffect
 * @node: the node to add to, in the coordinates of @layer
 * @layer: a descendant of the effect's actor
 * @box: the area of @layer to cover
 * @copies: where the layer keeps its copies of the effect's pipelines
 * @prepare: adds what the layer draws to a new copy, or sets it up for a draw
 * @data: data for @prepare
 *
 * Paints @box with the same glass as the effect shows behind it, from the
 * blur the effect already made this frame, through copies of its pipelines
 * that @prepare changes.
 *
 * Returns: whether the glass was there to paint
 */
gboolean
shell_blur_effect_paint_layer (ShellBlurEffect       *self,
                               ClutterPaintNode      *node,
                               ClutterActor          *layer,
                               const ClutterActorBox *box,
                               GHashTable            *copies,
                               ShellBlurLayerPrepare  prepare,
                               gpointer               data)
{
  const ClutterActorBox *painted = &self->paint_box;
  uint8_t opacity;
  ClutterActorBox within;
  CoglPipeline *pipeline;
  float coords[4];
  float map[4];

  if (!clutter_actor_meta_get_enabled (CLUTTER_ACTOR_META (self)) ||
      self->mode != SHELL_BLUR_MODE_BACKGROUND || self->radius <= 0)
    return FALSE;

  opacity = clutter_actor_get_paint_opacity (layer);
  box_in_actor (layer, self->actor, box, &within);
  if (!is_live (self->style))
    {
      paint_wallpaper_layer (self, node, box, &within, opacity, copies, prepare, data);
      return TRUE;
    }

  if (!(self->cache_flags & BLUR_APPLIED) || !self->brightness_fb.pipeline)
    return FALSE;

  coords[0] = (within.x1 - painted->x1) / (painted->x2 - painted->x1);
  coords[1] = (within.y1 - painted->y1) / (painted->y2 - painted->y1);
  coords[2] = (within.x2 - painted->x1) / (painted->x2 - painted->x1);
  coords[3] = (within.y2 - painted->y1) / (painted->y2 - painted->y1);
  paint_box_map (self, map);
  pipeline = layer_pipeline (copies, self->brightness_fb.pipeline, prepare, data);
  update_brightness (self, pipeline, map, &self->result, &self->sharp, opacity);
  add_layer_node (node, pipeline, box, coords, (const float[]) { 0.f, 0.f, 1.f, 1.f }, prepare, data);
  return TRUE;
}

static void
lens_destroyed (ShellBlurEffect *self,
                ClutterActor    *lens)
{
  g_ptr_array_remove (self->lenses, lens);
}

/**
 * shell_blur_effect_add_lens:
 * @self: a #ShellBlurEffect
 * @lens: a descendant of the effect's actor
 *
 * Makes @lens a piece of glass of its own inside Rina glass, which bends and
 * lights what the effect shows along the edge of @lens, rounded like its
 * style's corners. Other styles leave it alone.
 */
void
shell_blur_effect_add_lens (ShellBlurEffect *self,
                            StWidget        *lens)
{
  g_return_if_fail (SHELL_IS_BLUR_EFFECT (self));
  g_return_if_fail (ST_IS_WIDGET (lens));

  if (g_ptr_array_find (self->lenses, lens, NULL))
    return;

  g_ptr_array_add (self->lenses, lens);
  g_signal_connect_object (lens, "destroy", G_CALLBACK (lens_destroyed), self, G_CONNECT_SWAPPED);
  if (self->actor)
    clutter_effect_queue_repaint (CLUTTER_EFFECT (self));
}
