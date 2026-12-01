/* shell-glass-icon.h
 *
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

#pragma once

#include <clutter/clutter.h>

G_BEGIN_DECLS

#define SHELL_TYPE_GLASS_ICON (shell_glass_icon_get_type ())
G_DECLARE_FINAL_TYPE (ShellGlassIcon, shell_glass_icon, SHELL, GLASS_ICON, ClutterEffect)

ClutterEffect *shell_glass_icon_new (void);

G_END_DECLS
