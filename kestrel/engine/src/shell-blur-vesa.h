/* shell-blur-vesa.h
 *
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

#pragma once

#include <clutter/clutter.h>

#define SHELL_BLUR_VESA_SHARP_LAYER 2
#define SHELL_BLUR_VESA_BEZEL_SHARE 0.6
#define SHELL_BLUR_VESA_BEZEL_MIN 10.0
#define SHELL_BLUR_VESA_BEZEL_MAX 18.0
#define SHELL_BLUR_VESA_BEZEL_FIT 0.3
#define SHELL_BLUR_VESA_REACH 0.6
#define SHELL_BLUR_VESA_BODY_SHARE 0.75
#define SHELL_BLUR_VESA_BODY_MAX 24.0
#define SHELL_BLUR_VESA_BODY_SWELL 2.0
#define SHELL_BLUR_VESA_BODY_CREST 1.06
#define SHELL_BLUR_VESA_DISPERSION 0.12
#define SHELL_BLUR_VESA_WIDEST_FRINGE 4.0
#define SHELL_BLUR_VESA_FROST 0.6f

typedef struct
{
  float extent[2];
  float bounds[4];
} ShellBlurVesaSource;

float shell_blur_vesa_reach (float corner_radius,
                             float width,
                             float height);
void shell_blur_vesa_add_refraction (CoglPipeline *pipeline);
void shell_blur_vesa_add_lighting (CoglPipeline *pipeline);
void shell_blur_vesa_set_uniforms (CoglPipeline              *pipeline,
                                   float                      scale,
                                   const float               *map,
                                   const ShellBlurVesaSource *frosted,
                                   const ShellBlurVesaSource *sharp,
                                   const float               *open,
                                   const float               *room,
                                   ClutterActor              *surface,
                                   GPtrArray                 *lenses);
