import Clutter from 'gi://Clutter';
import St from 'gi://St';

import { Segments, type Segment } from '../../auth/lockScreen/editor/pages/tiles.js';
import { t } from '../../shared/i18n/index.js';
import { Switch } from '../../shared/popups/menu/switch.js';

/** Something to turn on or off, the whole row pressable. */
export class SwitchRow {
  readonly actor: St.Button;
  private readonly toggle = new Switch(false);

  constructor(label: string, private readonly read: () => boolean, write: (on: boolean) => void) {
    const row = new St.BoxLayout({ x_expand: true });
    row.add_child(new St.Label({ text: label, x_expand: true, y_align: Clutter.ActorAlign.CENTER }));
    row.add_child(this.toggle);
    this.actor = new St.Button({ style_class: 'kestrel-customise-switch-row', child: row, can_focus: true, x_expand: true, accessible_name: label });
    this.actor.connect('clicked', () => this.toggle.toggle());
    this.toggle.connect('notify::state', () => {
      if (this.toggle.state !== this.read()) write(this.toggle.state);
    });
    this.sync();
  }

  sync(): void {
    if (this.toggle.state !== this.read()) this.toggle.state = this.read();
  }
}

/** A labelled choice between a few words. */
export class SegmentsRow<T extends string> {
  readonly actor = new St.BoxLayout({ style_class: 'kestrel-customise-segments-row', x_expand: true });
  private readonly segments: Segments<T>;

  constructor(label: string, options: Segment<T>[], private readonly read: () => T, write: (value: T) => void) {
    this.segments = new Segments(options, write);
    this.actor.add_child(new St.Label({ text: label, x_expand: true, y_align: Clutter.ActorAlign.CENTER }));
    this.actor.add_child(this.segments.actor);
    this.sync();
  }

  sync(): void {
    this.segments.sync(this.read());
  }
}

export function heading(text: string): St.Label {
  return new St.Label({ style_class: 'kestrel-customise-sheet-heading', text });
}

export function textButton(label: string, pressed: () => void): St.Button {
  const button = new St.Button({ style_class: 'kestrel-customise-more kestrel-customise-reset', label, can_focus: true, y_align: Clutter.ActorAlign.CENTER });
  button.connect('clicked', pressed);
  return button;
}

/** The way to the rarer options, opened on a sheet of their own. */
export const moreButton = (pressed: () => void): St.Button => textButton(t('customise-more'), pressed);

/** One of several named choices, listed down a sheet with the chosen one ticked. */
export class PickList<T extends string> {
  readonly actor = new St.BoxLayout({ orientation: Clutter.Orientation.VERTICAL, x_expand: true });
  private readonly ticks = new Map<T, St.Icon>();

  constructor(options: Segment<T>[], private readonly read: () => T, write: (value: T) => void) {
    for (const { value, label } of options) {
      const tick = new St.Icon({ icon_name: 'object-select-symbolic', icon_size: 16, y_align: Clutter.ActorAlign.CENTER });
      const row = new St.BoxLayout({ x_expand: true });
      row.add_child(new St.Label({ text: label, x_expand: true, y_align: Clutter.ActorAlign.CENTER }));
      row.add_child(tick);
      const button = new St.Button({ style_class: 'kestrel-customise-switch-row', child: row, can_focus: true, x_expand: true, accessible_name: label });
      button.connect('clicked', () => write(value));
      this.ticks.set(value, tick);
      this.actor.add_child(button);
    }
    this.sync();
  }

  sync(): void {
    const chosen = this.read();
    for (const [value, tick] of this.ticks) tick.opacity = value === chosen ? 255 : 0;
  }
}
