/* shell-glass-icon.c
 *
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

#include "shell-glass-icon.h"

#include "shell-blur-layer.h"
#include "shell-global.h"
#include "st.h"

#define SHAPES 3

/**
 * ShellGlassIcon:
 *
 * Paints an #StIcon showing a #StStyledIcon:layers icon as two pieces of
 * glass, a plate and a smaller glyph floating above it, in the material of
 * the glass the icon sits on. Both are drawn from the blur that glass already
 * made, so an icon costs one small draw and no blur of its own. Away from
 * glass, the icon is painted flat in its colours.
 */
struct _ShellGlassIcon
{
  ClutterEffect parent_instance;

  CoglColor plate;
  CoglColor ink;
  CoglColor shade;
  float corner;

  ShellBlurEffect *glass;
  GHashTable *copies;
  CoglPipeline *flat;
  CoglTexture *shapes;
  float size[2];
};

G_DEFINE_FINAL_TYPE (ShellGlassIcon, shell_glass_icon, CLUTTER_TYPE_EFFECT)

enum
{
  PROP_0,
  PROP_PLATE,
  PROP_INK,
  PROP_SHADE,
  PROP_CORNER,
  N_PROPS
};

static GParamSpec *props[N_PROPS] = { NULL, };

static const char *shape_declarations =
"uniform vec2 glass_size;\n"
"uniform vec2 glass_per_pixel;\n"
"uniform vec4 glass_plate_tint;\n"
"uniform vec4 glass_ink;\n"
"uniform vec4 glass_shade;\n"
"uniform float glass_corner;\n"
"const vec4 GLASS_GLYPH = vec4(0.0, 1.0, 0.0, 0.0);\n"
"const vec2 GLASS_KEY = vec2(-0.7071, -0.7071);\n"
"const float GLASS_PLATE_BEZEL = 0.12;\n"
"const float GLASS_GLYPH_BEZEL = 0.05;\n"
"const float GLASS_PLATE_REACH = 0.9;\n"
"const float GLASS_GLYPH_REACH = 1.2;\n"
"const float GLASS_DROP = 0.04;\n"
"vec4 glass_here;\n"
"vec3 glass_plate_edge;\n"
"vec3 glass_glyph_edge;\n"
"float glass_shadow;\n"
"vec2 glass_shift;\n"
"vec3 glass_edge (sampler2D shapes, vec2 uv, vec4 pick, float bezel) {\n"
"  vec2 across = vec2(bezel, 0.0) / glass_size;\n"
"  vec2 down = vec2(0.0, bezel) / glass_size;\n"
"  vec2 slant = vec2(bezel, bezel) * 0.7071 / glass_size;\n"
"  vec2 rising = vec2(slant.x, -slant.y);\n"
"  float right = dot(texture2D(shapes, uv + across), pick);\n"
"  float left = dot(texture2D(shapes, uv - across), pick);\n"
"  float below = dot(texture2D(shapes, uv + down), pick);\n"
"  float above = dot(texture2D(shapes, uv - down), pick);\n"
"  float falling_ahead = dot(texture2D(shapes, uv + slant), pick);\n"
"  float falling_behind = dot(texture2D(shapes, uv - slant), pick);\n"
"  float rising_ahead = dot(texture2D(shapes, uv + rising), pick);\n"
"  float rising_behind = dot(texture2D(shapes, uv - rising), pick);\n"
"  vec2 inward = vec2(right - left, below - above) +\n"
"    0.7071 * (vec2(falling_ahead - falling_behind) + vec2(rising_ahead - rising_behind, rising_behind - rising_ahead));\n"
"  float around = right + left + below + above + falling_ahead + falling_behind + rising_ahead + rising_behind;\n"
"  vec2 outward = dot(inward, inward) > 1e-6 ? -normalize(inward) : vec2(0.0);\n"
"  return vec3(outward, clamp(around * 0.25 - 1.0, 0.0, 1.0));\n"
"}\n"
"vec3 glass_plate_shape (vec2 uv, float bezel) {\n"
"  vec2 half_size = glass_size * 0.5;\n"
"  float radius = min(half_size.x, half_size.y) * 2.0 * glass_corner;\n"
"  vec2 from = uv * glass_size - half_size;\n"
"  vec2 q = abs(from) - half_size + radius;\n"
"  float away = length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - radius;\n"
"  vec2 outward = q.x > 0.0 && q.y > 0.0 ? sign(from) * normalize(q) :\n"
"    (q.x > q.y ? vec2(sign(from.x), 0.0) : vec2(0.0, sign(from.y)));\n"
"  return vec3(outward, clamp(-away / bezel, 0.0, 1.0));\n"
"}\n"
"vec2 glass_bend (vec3 edge, float bezel, float reach) {\n"
"  float rest = 1.0 - edge.z;\n"
"  return edge.xy * rest * rest * rest * bezel * reach;\n"
"}\n"
"void glass_shape (sampler2D shapes, vec2 uv) {\n"
"  float unit = min(glass_size.x, glass_size.y);\n"
"  vec2 drop = vec2(0.0, unit * GLASS_DROP) / glass_size;\n"
"  vec2 spread = vec2(unit * GLASS_DROP, 0.0) / glass_size;\n"
"  glass_here = texture2D(shapes, uv);\n"
"  glass_plate_edge = glass_plate_shape(uv, unit * GLASS_PLATE_BEZEL);\n"
"  glass_glyph_edge = glass_edge(shapes, uv, GLASS_GLYPH, unit * GLASS_GLYPH_BEZEL);\n"
"  glass_shadow = (texture2D(shapes, uv - drop - spread).g + texture2D(shapes, uv - drop + spread).g) * 0.5 *\n"
"    (1.0 - glass_here.g);\n"
"  glass_shift = glass_here.r * glass_bend(glass_plate_edge, unit * GLASS_PLATE_BEZEL, GLASS_PLATE_REACH) +\n"
"    glass_here.g * glass_bend(glass_glyph_edge, unit * GLASS_GLYPH_BEZEL, GLASS_GLYPH_REACH);\n"
"}\n"
"vec3 glass_light (vec3 color, vec3 edge, float shine, float rim) {\n"
"  float line = 1.0 - smoothstep(0.0, rim, edge.z);\n"
"  float key = max(dot(edge.xy, GLASS_KEY), 0.0);\n"
"  float fill = max(-dot(edge.xy, GLASS_KEY), 0.0);\n"
"  return mix(color, vec3(1.0), shine * (0.3 + 0.7 * max(key, 0.6 * fill)) * line * line);\n"
"}\n"
"vec4 glass_glyph_ink () {\n"
"  return mix(glass_shade, glass_ink, glass_here.b);\n"
"}\n";

static const char *layer_lookup =
"  glass_shape(cogl_sampler3, cogl_tex_coord3_in.st);\n"
"  cogl_tex_coord.st += glass_shift * glass_per_pixel;\n"
"  vesa_nudge = glass_shift * glass_per_pixel;\n";

static const char *layer_declarations =
"const float GLASS_PLATE_TINT = 1.0;\n"
"const float GLASS_GLYPH_TINT = 0.85;\n"
"const float GLASS_SHADOW = 0.22;\n";

static const char *layer_fragment =
"  float glass_alpha = cogl_color_out.a;\n"
"  vec3 glass_seen = cogl_color_out.rgb / max(glass_alpha, 0.0001);\n"
"  vec3 glass_color = mix(glass_seen, glass_plate_tint.rgb, glass_plate_tint.a * GLASS_PLATE_TINT);\n"
"  glass_color = glass_light(glass_color * (1.0 - glass_shadow * GLASS_SHADOW), glass_plate_edge, 0.45, 0.3);\n"
"  vec4 glass_ink_now = glass_glyph_ink();\n"
"  vec3 glass_glyph_color = mix(glass_seen, glass_ink_now.rgb, glass_ink_now.a * GLASS_GLYPH_TINT);\n"
"  glass_glyph_color = glass_light(glass_glyph_color, glass_glyph_edge, 0.55, 0.6);\n"
"  glass_color = mix(glass_color, glass_glyph_color, glass_here.g);\n"
"  cogl_color_out = vec4(glass_color, 1.0) * glass_alpha * max(glass_here.r, glass_here.g);\n";

static const char *flat_fragment =
"  glass_shape(cogl_sampler0, cogl_tex_coord0_in.st);\n"
"  float glass_rim = glass_here.r * (1.0 - smoothstep(0.0, 0.3, glass_plate_edge.z)) *\n"
"    mix(0.25, 1.0, 1.0 - cogl_tex_coord0_in.t) * (1.0 - cogl_tex_coord0_in.t) * glass_plate_tint.a;\n"
"  vec4 glass_under = vec4(glass_plate_tint.rgb, 1.0) * glass_plate_tint.a * glass_here.r;\n"
"  glass_under = vec4(glass_rim) + glass_under * (1.0 - glass_rim);\n"
"  vec4 glass_ink_now = glass_glyph_ink();\n"
"  vec4 glass_glyph_paint = vec4(glass_ink_now.rgb, 1.0) * glass_ink_now.a * glass_here.g;\n"
"  cogl_color_out = (glass_glyph_paint + glass_under * (1.0 - glass_glyph_paint.a)) * cogl_color_in.a;\n";

static void
set_colors (ShellGlassIcon *self,
            CoglPipeline   *pipeline)
{
  const struct { const char *name; const CoglColor *color; } colors[] = {
    { "glass_plate_tint", &self->plate },
    { "glass_ink", &self->ink },
    { "glass_shade", &self->shade },
  };

  for (guint i = 0; i < G_N_ELEMENTS (colors); i++)
    {
      float value[4] = {
        cogl_color_get_red (colors[i].color),
        cogl_color_get_green (colors[i].color),
        cogl_color_get_blue (colors[i].color),
        cogl_color_get_alpha (colors[i].color),
      };

      cogl_pipeline_set_uniform_float (pipeline,
                                       cogl_pipeline_get_uniform_location (pipeline, colors[i].name),
                                       4, 1, value);
    }
  cogl_pipeline_set_uniform_float (pipeline,
                                   cogl_pipeline_get_uniform_location (pipeline, "glass_size"),
                                   2, 1, self->size);
  cogl_pipeline_set_uniform_1f (pipeline,
                                cogl_pipeline_get_uniform_location (pipeline, "glass_corner"),
                                self->corner);
}

static void
set_shapes (CoglPipeline *pipeline,
            int           layer,
            CoglTexture  *shapes)
{
  if (cogl_pipeline_get_layer_texture (pipeline, layer) != shapes)
    cogl_pipeline_set_layer_texture (pipeline, layer, shapes);
}

static void
prepare_layer (CoglPipeline *pipeline,
               const float  *per_pixel,
               gpointer      data)
{
  ShellGlassIcon *self = data;
  CoglSnippet *snippet;

  if (per_pixel)
    {
      set_shapes (pipeline, SHAPES, self->shapes);
      set_colors (self, pipeline);
      cogl_pipeline_set_uniform_float (pipeline,
                                       cogl_pipeline_get_uniform_location (pipeline, "glass_per_pixel"),
                                       2, 1, per_pixel);
      return;
    }

  cogl_pipeline_set_layer_filters (pipeline, SHAPES, COGL_PIPELINE_FILTER_LINEAR, COGL_PIPELINE_FILTER_LINEAR);
  cogl_pipeline_set_layer_wrap_mode (pipeline, SHAPES, COGL_PIPELINE_WRAP_MODE_CLAMP_TO_EDGE);
  cogl_pipeline_set_layer_combine (pipeline, SHAPES, "RGBA = REPLACE(PREVIOUS)", NULL);

  snippet = cogl_snippet_new (COGL_SNIPPET_HOOK_TEXTURE_LOOKUP, shape_declarations, NULL);
  cogl_snippet_set_pre (snippet, layer_lookup);
  cogl_pipeline_add_layer_snippet (pipeline, 0, snippet);
  g_object_unref (snippet);

  snippet = cogl_snippet_new (COGL_SNIPPET_HOOK_FRAGMENT, layer_declarations, layer_fragment);
  cogl_pipeline_add_snippet (pipeline, snippet);
  g_object_unref (snippet);
}

static CoglPipeline *
flat_pipeline (ShellGlassIcon *self)
{
  ClutterStage *stage = shell_global_get_stage (shell_global_get ());
  ClutterBackend *backend = clutter_context_get_backend (clutter_actor_get_context (CLUTTER_ACTOR (stage)));
  CoglSnippet *snippet;

  if (self->flat)
    return self->flat;

  self->flat = cogl_pipeline_new (clutter_backend_get_cogl_context (backend));
  cogl_pipeline_set_layer_filters (self->flat, 0, COGL_PIPELINE_FILTER_LINEAR, COGL_PIPELINE_FILTER_LINEAR);
  cogl_pipeline_set_layer_wrap_mode (self->flat, 0, COGL_PIPELINE_WRAP_MODE_CLAMP_TO_EDGE);
  snippet = cogl_snippet_new (COGL_SNIPPET_HOOK_FRAGMENT, shape_declarations, flat_fragment);
  cogl_pipeline_add_snippet (self->flat, snippet);
  g_object_unref (snippet);
  return self->flat;
}

static void
paint_flat (ShellGlassIcon        *self,
            ClutterPaintNode      *node,
            ClutterActor          *actor,
            const ClutterActorBox *box)
{
  CoglPipeline *pipeline = flat_pipeline (self);
  float opacity = clutter_actor_get_paint_opacity (actor) / 255.f;
  g_autoptr (ClutterPaintNode) flat_node = NULL;
  CoglColor color;

  set_shapes (pipeline, 0, self->shapes);
  set_colors (self, pipeline);
  cogl_color_init_from_4f (&color, opacity, opacity, opacity, opacity);
  cogl_pipeline_set_color (pipeline, &color);
  flat_node = clutter_pipeline_node_new (pipeline);
  clutter_paint_node_set_static_name (flat_node, "ShellGlassIcon (flat)");
  clutter_paint_node_add_child (node, flat_node);
  clutter_paint_node_add_rectangle (flat_node, box);
}

static ClutterActor *
image_of (ClutterActor *actor,
          CoglTexture **texture)
{
  ClutterActor *child;

  for (child = clutter_actor_get_first_child (actor); child; child = clutter_actor_get_next_sibling (child))
    {
      ClutterContent *content = clutter_actor_get_content (child);

      if (ST_IS_IMAGE_CONTENT (content) &&
          (*texture = st_image_content_get_texture (ST_IMAGE_CONTENT (content))))
        return child;
    }
  return NULL;
}

static ShellBlurEffect *
glass_under (ClutterActor *actor)
{
  for (actor = clutter_actor_get_parent (actor); actor; actor = clutter_actor_get_parent (actor))
    {
      ClutterEffect *effect = clutter_actor_get_effect (actor, "backdrop");

      if (SHELL_IS_BLUR_EFFECT (effect))
        return SHELL_BLUR_EFFECT (effect);
    }
  return NULL;
}

static void
shell_glass_icon_paint_node (ClutterEffect           *effect,
                             ClutterPaintNode        *node,
                             ClutterPaintContext     *paint_context,
                             ClutterEffectPaintFlags  flags)
{
  ShellGlassIcon *self = SHELL_GLASS_ICON (effect);
  ClutterActor *actor = clutter_actor_meta_get_actor (CLUTTER_ACTOR_META (effect));
  ClutterActor *image = image_of (actor, &self->shapes);
  ShellBlurEffect *glass;
  ClutterActorBox box;

  if (!image)
    return;

  clutter_actor_get_allocation_box (image, &box);
  clutter_actor_box_get_size (&box, &self->size[0], &self->size[1]);
  glass = glass_under (actor);
  if (glass != self->glass)
    {
      g_hash_table_remove_all (self->copies);
      self->glass = glass;
    }

  if (!glass || !shell_blur_effect_paint_layer (glass, node, actor, &box, self->copies, prepare_layer, self))
    paint_flat (self, node, actor, &box);
}

static void
set_color (CoglColor    *color,
           const GValue *value)
{
  const CoglColor *given = g_value_get_boxed (value);

  if (given)
    *color = *given;
}

static void
shell_glass_icon_set_property (GObject      *object,
                               guint         prop_id,
                               const GValue *value,
                               GParamSpec   *pspec)
{
  ShellGlassIcon *self = SHELL_GLASS_ICON (object);

  switch (prop_id)
    {
    case PROP_PLATE:
      set_color (&self->plate, value);
      break;
    case PROP_INK:
      set_color (&self->ink, value);
      break;
    case PROP_SHADE:
      set_color (&self->shade, value);
      break;
    case PROP_CORNER:
      self->corner = g_value_get_float (value);
      break;
    default:
      G_OBJECT_WARN_INVALID_PROPERTY_ID (object, prop_id, pspec);
      return;
    }
  clutter_effect_queue_repaint (CLUTTER_EFFECT (self));
}

static void
shell_glass_icon_get_property (GObject    *object,
                               guint       prop_id,
                               GValue     *value,
                               GParamSpec *pspec)
{
  ShellGlassIcon *self = SHELL_GLASS_ICON (object);

  switch (prop_id)
    {
    case PROP_PLATE:
      g_value_set_boxed (value, &self->plate);
      break;
    case PROP_INK:
      g_value_set_boxed (value, &self->ink);
      break;
    case PROP_SHADE:
      g_value_set_boxed (value, &self->shade);
      break;
    case PROP_CORNER:
      g_value_set_float (value, self->corner);
      break;
    default:
      G_OBJECT_WARN_INVALID_PROPERTY_ID (object, prop_id, pspec);
      break;
    }
}

static void
shell_glass_icon_finalize (GObject *object)
{
  ShellGlassIcon *self = SHELL_GLASS_ICON (object);

  g_hash_table_unref (self->copies);
  g_clear_object (&self->flat);

  G_OBJECT_CLASS (shell_glass_icon_parent_class)->finalize (object);
}

static void
shell_glass_icon_class_init (ShellGlassIconClass *klass)
{
  GObjectClass *object_class = G_OBJECT_CLASS (klass);
  ClutterEffectClass *effect_class = CLUTTER_EFFECT_CLASS (klass);
  GParamFlags flags = G_PARAM_READWRITE | G_PARAM_STATIC_STRINGS | G_PARAM_EXPLICIT_NOTIFY;

  object_class->set_property = shell_glass_icon_set_property;
  object_class->get_property = shell_glass_icon_get_property;
  object_class->finalize = shell_glass_icon_finalize;
  effect_class->paint_node = shell_glass_icon_paint_node;

  props[PROP_PLATE] = g_param_spec_boxed ("plate", NULL, NULL, COGL_TYPE_COLOR, flags);
  props[PROP_INK] = g_param_spec_boxed ("ink", NULL, NULL, COGL_TYPE_COLOR, flags);
  props[PROP_SHADE] = g_param_spec_boxed ("shade", NULL, NULL, COGL_TYPE_COLOR, flags);
  props[PROP_CORNER] = g_param_spec_float ("corner", NULL, NULL, 0.f, 0.5f, 0.f, flags);

  g_object_class_install_properties (object_class, N_PROPS, props);
}

static void
shell_glass_icon_init (ShellGlassIcon *self)
{
  self->copies = g_hash_table_new_full (NULL, NULL, g_object_unref, g_object_unref);
}

ClutterEffect *
shell_glass_icon_new (void)
{
  return g_object_new (SHELL_TYPE_GLASS_ICON, NULL);
}
