import Clutter from 'gi://Clutter';
import Gio from 'gi://Gio';
import St from 'gi://St';

import { choice, Picture } from '../../auth/lockScreen/editor/pages/tiles.js';
import { currentWallpaper, thumbnailOf } from './wallpapers.js';

export const SCREEN = { width: 72, height: 46, radius: 9, cover: true };

/** A choice drawn as a small picture, named for people who can't see it. */
export function pictured(visual: Clutter.Actor, name: string, chosen: () => void): St.Button {
  const button = choice(visual);
  button.accessible_name = name;
  button.connect('clicked', chosen);
  return button;
}

/** A tiny copy of the screen with today's wallpaper, to draw things on. */
export function miniScreen(...drawn: St.Widget[]): St.Widget {
  const picture = new Picture(SCREEN);
  picture.actor.layout_manager = new Clutter.FixedLayout();
  picture.actor.clip_to_allocation = true;
  for (const child of drawn) picture.actor.add_child(child);
  const uri = currentWallpaper();
  if (uri) void thumbnailOf(Gio.File.new_for_uri(uri), SCREEN).then(thumbnail => thumbnail && picture.show(thumbnail));
  return picture.actor;
}

export function shape(styleClass: string, x: number, y: number, width: number, height: number): St.Widget {
  return new St.Widget({ style_class: styleClass, x, y, width, height });
}

/** A row of choices in the options, picked one at a time. */
export class Choices<T extends string> {
  readonly actor = new St.BoxLayout({ style_class: 'kestrel-customise-choices' });
  private readonly buttons = new Map<T, St.Button>();

  constructor(choices: [T, Clutter.Actor, string][], chosen: (value: T) => void) {
    for (const [value, visual, name] of choices) {
      const button = pictured(visual, name, () => chosen(value));
      this.buttons.set(value, button);
      this.actor.add_child(button);
    }
  }

  sync(value: T): void {
    for (const [shown, button] of this.buttons) button.checked = shown === value;
  }
}

/** Things to show or leave out, each its own picture that's lit while it's shown. */
export class Toggles<T extends string> {
  readonly actor = new St.BoxLayout({ style_class: 'kestrel-customise-choices' });
  private readonly buttons = new Map<T, St.Button>();

  constructor(toggles: [T, Clutter.Actor, string][], toggled: (value: T) => void) {
    for (const [value, visual, name] of toggles) {
      const button = pictured(visual, name, () => toggled(value));
      button.add_style_class_name('kestrel-customise-toggle');
      this.buttons.set(value, button);
      this.actor.add_child(button);
    }
  }

  sync(on: (value: T) => boolean): void {
    for (const [value, button] of this.buttons) button.checked = on(value);
  }
}

export function column(...rows: Clutter.Actor[]): St.BoxLayout {
  const box = new St.BoxLayout({ style_class: 'kestrel-customise-options', orientation: Clutter.Orientation.VERTICAL });
  for (const row of rows) box.add_child(row);
  return box;
}

export function line(...children: Clutter.Actor[]): St.BoxLayout {
  const box = new St.BoxLayout({ style_class: 'kestrel-customise-line' });
  for (const child of children) box.add_child(child);
  return box;
}

export function iconButton(iconName: string, name: string, pressed: () => void): St.Button {
  const button = new St.Button({ style_class: 'kestrel-customise-icon-button', can_focus: true, accessible_name: name,
    child: new St.Icon({ icon_name: iconName, icon_size: 16 }), y_align: Clutter.ActorAlign.CENTER });
  button.connect('clicked', pressed);
  return button;
}
