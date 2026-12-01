/* shell-blur-rina.h
 *
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

#pragma once

#include <clutter/clutter.h>

#define SHELL_BLUR_RINA_SHARP_LAYER 2
#define SHELL_BLUR_RINA_BEVEL_SHARE 0.3
#define SHELL_BLUR_RINA_BEVEL_MAX 32.0
#define SHELL_BLUR_RINA_INNER_BEVEL_SHARE 0.6
#define SHELL_BLUR_RINA_INNER_BEVEL_MAX 14.0
#define SHELL_BLUR_RINA_PULL 1.0
#define SHELL_BLUR_RINA_DISPERSION 0.1
#define SHELL_BLUR_RINA_WIDEST_FRINGE 1.6
#define SHELL_BLUR_RINA_SHINE 0.75

typedef struct
{
  float extent[2];
  float bounds[4];
} ShellBlurRinaSource;

void shell_blur_rina_add_refraction (CoglPipeline *pipeline);
void shell_blur_rina_add_lighting (CoglPipeline *pipeline);
void shell_blur_rina_set_uniforms (CoglPipeline              *pipeline,
                                   float                      scale,
                                   const float               *map,
                                   float                      frost,
                                   const ShellBlurRinaSource *frosted,
                                   const ShellBlurRinaSource *sharp,
                                   const float               *open,
                                   ClutterActor              *surface,
                                   GPtrArray                 *lenses);
