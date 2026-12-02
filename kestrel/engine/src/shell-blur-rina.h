/* shell-blur-rina.h
 *
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

#pragma once

#include <clutter/clutter.h>

void shell_blur_rina_set (CoglPipeline          *pipeline,
                          const ClutterBlurRina *rina,
                          ClutterActor          *surface,
                          GPtrArray             *lenses);
