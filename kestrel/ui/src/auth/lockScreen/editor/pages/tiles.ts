import Clutter from 'gi://Clutter';
import St from 'gi://St';

import { cornerRadius } from '../../../../appearance/glass/kestrelGlass.js';
import type { Thumbnail, ThumbnailBounds } from '../../../../shared/display/thumbnail.js';
import { pressable } from '../../../../shared/motion/motion.js';

export const TILE_RADIUS = 12;

export interface Segment<T extends string> {
  value: T;
  label: string;
}

export function choice(child: Clutter.Actor, styleClass = 'kestrel-lock-choice'): St.Button {
  const button = new St.Button({ style_class: styleClass, can_focus: true, child, y_align: Clutter.ActorAlign.START });
  pressable(button);
  return button;
}

export function namedChoice(visual: Clutter.Actor, name: string): St.Button {
  const box = new St.BoxLayout({ orientation: Clutter.Orientation.VERTICAL, style_class: 'kestrel-lock-named' });
  box.add_child(visual);
  box.add_child(new St.Label({ text: name, style_class: 'kestrel-lock-name', x_align: Clutter.ActorAlign.CENTER }));
  const button = choice(box);
  button.accessible_name = name;
  return button;
}

export function row(children: Clutter.Actor[]): St.BoxLayout {
  const box = new St.BoxLayout({ style_class: 'kestrel-lock-editor-row', x_align: Clutter.ActorAlign.CENTER });
  for (const child of children) box.add_child(child);
  return box;
}

export class Picture {
  readonly actor: St.Widget;
  private gone = false;

  constructor(readonly bounds: ThumbnailBounds) {
    this.actor = new St.Widget({ style_class: 'kestrel-lock-picture', width: bounds.width, height: bounds.height, style: `border-radius: ${cornerRadius(bounds.radius)}px;` });
    this.actor.connect('destroy', () => (this.gone = true));
  }

  show({ content, width, height }: Thumbnail): void {
    if (this.gone) return;
    this.actor.set({ content, width, height, style: null });
    this.actor.remove_style_class_name('kestrel-lock-picture');
  }
}

export class Segments<T extends string> {
  readonly actor = new St.BoxLayout({ style_class: 'kestrel-lock-segments', x_align: Clutter.ActorAlign.CENTER });
  private readonly buttons = new Map<T, St.Button>();

  constructor(options: Segment<T>[], chosen: (value: T) => void) {
    for (const { value, label } of options) {
      const button = new St.Button({ style_class: 'kestrel-lock-segment', label, can_focus: true, accessible_name: label });
      button.connect('clicked', () => chosen(value));
      this.buttons.set(value, button);
      this.actor.add_child(button);
    }
  }

  sync(selected: T | null, available: (value: T) => boolean = () => true): void {
    for (const [value, button] of this.buttons) {
      button.checked = value === selected;
      button.reactive = available(value);
      button.opacity = available(value) ? 255 : 110;
    }
  }
}
