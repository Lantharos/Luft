/* shell-blur-rina.c
 *
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

#include "shell-blur-rina.h"

#include <string.h>

#include "st.h"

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

  for (i = 0; i < lenses->len && count < CLUTTER_BLUR_RINA_LENSES; i++)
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

void
shell_blur_rina_set (CoglPipeline          *pipeline,
                     const ClutterBlurRina *rina,
                     ClutterActor          *surface,
                     GPtrArray             *lenses)
{
  float boxes[CLUTTER_BLUR_RINA_LENSES * 4];
  float clips[CLUTTER_BLUR_RINA_LENSES * 4];
  float shapes[CLUTTER_BLUR_RINA_LENSES * 2];

  clutter_blur_rina_set (pipeline, rina);
  clutter_blur_rina_set_lenses (pipeline, place_lenses (surface, lenses, boxes, clips, shapes),
                                boxes, clips, shapes);
}
