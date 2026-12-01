/* shell-blur-rina.h
 *
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

#pragma once

#include <clutter/clutter.h>

#define SHELL_BLUR_RINA_SHARP_LAYER 2
#define SHELL_BLUR_RINA_BEZEL_SHARE 0.6
#define SHELL_BLUR_RINA_BEZEL_MIN 10.0
#define SHELL_BLUR_RINA_BEZEL_MAX 18.0
#define SHELL_BLUR_RINA_BEZEL_FIT 0.3
#define SHELL_BLUR_RINA_REACH 0.6
#define SHELL_BLUR_RINA_BODY_SHARE 0.75
#define SHELL_BLUR_RINA_BODY_MAX 24.0
#define SHELL_BLUR_RINA_BODY_SWELL 2.0
#define SHELL_BLUR_RINA_BODY_CREST 1.06
#define SHELL_BLUR_RINA_DISPERSION 0.12
#define SHELL_BLUR_RINA_WIDEST_FRINGE 4.0
#define SHELL_BLUR_RINA_FROST 0.6f

typedef struct
{
  float extent[2];
  float bounds[4];
} ShellBlurRinaSource;

float shell_blur_rina_reach (float corner_radius,
                             float width,
                             float height);
void shell_blur_rina_add_refraction (CoglPipeline *pipeline);
void shell_blur_rina_add_lighting (CoglPipeline *pipeline);
void shell_blur_rina_set_uniforms (CoglPipeline              *pipeline,
                                   float                      scale,
                                   const float               *map,
                                   const ShellBlurRinaSource *frosted,
                                   const ShellBlurRinaSource *sharp,
                                   const float               *open,
                                   const float               *room,
                                   ClutterActor              *surface,
                                   GPtrArray                 *lenses);
