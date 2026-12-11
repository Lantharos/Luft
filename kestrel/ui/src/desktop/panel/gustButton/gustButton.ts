import Clutter from 'gi://Clutter';
import Gio from 'gi://Gio';
import GLib from 'gi://GLib';
import St from 'gi://St';

import { gustFills } from './fills.js';
import { GUST_CORNERS, GUST_PARTS, GUST_SCALE, gustPartSvg, SWOOSH_PIVOT, type GustFills, type GustPart } from './mark.js';
import { taskbarBackdrops } from '../backdrop.js';
import { appIcons } from '../../../appearance/icons/appIcons.js';
import { glide, pressable, Spring } from '../../../shared/motion/motion.js';
import { wallpaperFloor, type Backdrop } from '../../wallpaper/floor.js';
import type { TaskbarLayout } from '../preferences/taskbarPreferences.js';
import { clampUnit } from '../../../shared/math.js';
import { localized, t } from '../../../shared/i18n/index.js';

const WHITE = '#ffffffff';
const SWOOSH_TILT = -14;
const SPREAD = 0.06;
const GATHER = -0.07;
const STAGGER = 30;

const svgIcon = (part: GustPart, fills: GustFills) =>
  Gio.BytesIcon.new(new GLib.Bytes(new TextEncoder().encode(gustPartSvg(part, fills))));

export interface GustButton {
  button: St.Button;
  resize(size: number): void;
}

type BackdropOf = (button: St.Button) => Backdrop;

const wholeFloor: BackdropOf = () => wallpaperFloor;

export function floorAlong(panel: St.Widget, screen: () => TaskbarLayout): BackdropOf {
  return button => {
    if (!screen().vertical || !panel.height) return wallpaperFloor;
    const [, y] = button.get_transformed_position();
    const [, panelY] = panel.get_transformed_position();
    return wallpaperFloor.around(clampUnit((y - panelY + button.height / 2) / panel.height));
  };
}

function buttonFills(button: St.Button, surface: () => St.Widget, backdropOf: BackdropOf): () => GustFills {
  let painted = { key: '', fills: gustFills(WHITE, null, []) };
  return () => {
    const foreground = button.peek_theme_node()?.get_foreground_color().to_string() ?? WHITE;
    const paint = appIcons.gustPaint;
    const backdrops = taskbarBackdrops(surface(), backdropOf(button));
    const key = [foreground, paint?.ink, paint?.shade, ...backdrops].join();
    if (key !== painted.key) painted = { key, fills: gustFills(foreground, paint, backdrops) };
    return painted.fills;
  };
}

function animatedPebble(button: St.Button, surface: () => St.Widget, backdropOf: BackdropOf): [St.Widget, (size: number) => void] {
  const pebble = new St.Widget({ layout_manager: new Clutter.BinLayout() });
  const icons = Object.fromEntries(GUST_PARTS.map(part => {
    const icon = new St.Icon();
    if (part === 'swoosh') icon.set_pivot_point(...SWOOSH_PIVOT);
    pebble.add_child(icon);
    return [part, icon];
  })) as Record<GustPart, St.Icon>;
  const move = () => {
    const reach = button.pressed ? GATHER : button.hover ? SPREAD : 0;
    const spring = button.pressed ? Spring.press : button.hover ? Spring.snappy : Spring.release;
    GUST_PARTS.forEach((part, index) => {
      const [x, y] = GUST_CORNERS[part];
      const offset = reach * pebble.width;
      glide(icons[part], { translation_x: x * offset, translation_y: y * offset, delay: button.pressed ? 0 : index * STAGGER }, spring);
    });
    glide(icons.swoosh, { rotation_angle_z: button.hover && !button.pressed ? SWOOSH_TILT : 0 }, spring);
  };
  button.connect('notify::hover', move);
  button.connect('notify::pressed', move);
  const current = buttonFills(button, surface, backdropOf);
  let painted: GustFills | null = null;
  const paint = () => {
    const fills = painted = current();
    for (const part of GUST_PARTS) icons[part].gicon = svgIcon(part, fills);
  };
  const repaint = () => {
    if (current() !== painted) paint();
  };
  const unwatch = [appIcons.watch(paint), wallpaperFloor.watch(repaint)];
  pebble.connect('destroy', () => unwatch.forEach(stop => stop()));
  button.connect('style-changed', repaint);
  if (backdropOf !== wholeFloor) button.connect('notify::allocation', repaint);
  return [pebble, size => {
    pebble.set_size(size, size);
    for (const icon of Object.values(icons)) icon.icon_size = size;
    paint();
  }];
}

export function createGustButton(activate: () => void, size: number, surface: () => St.Widget, backdropOf = wholeFloor): GustButton {
  const button = new St.Button({
    style_class: 'kestrel-task-button', clip_to_allocation: true,
    can_focus: true, track_hover: true,
  });
  localized(button, () => (button.accessible_name = t('taskbar-gust')));
  const [pebble, resizePebble] = animatedPebble(button, surface, backdropOf);
  button.child = pebble;
  pressable(button, pebble);
  button.connect('clicked', activate);
  const resize = (buttonSize: number) => {
    button.set_size(buttonSize, buttonSize);
    resizePebble(Math.round(buttonSize * GUST_SCALE));
  };
  resize(size);
  return { button, resize };
}
