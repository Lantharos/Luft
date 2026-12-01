/* shell-blur-layer.h
 *
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

#pragma once

#include "shell-blur-effect.h"

typedef void (*ShellBlurLayerPrepare) (CoglPipeline *pipeline,
                                       const float  *per_pixel,
                                       gpointer      data);

gboolean shell_blur_effect_paint_layer (ShellBlurEffect       *self,
                                        ClutterPaintNode      *node,
                                        ClutterActor          *layer,
                                        const ClutterActorBox *box,
                                        GHashTable            *copies,
                                        ShellBlurLayerPrepare  prepare,
                                        gpointer               data);
