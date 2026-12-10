import Clutter from 'gi://Clutter';
import St from 'gi://St';

import { t } from '../../../../shared/i18n/index.js';
import { scaleFactor } from '../../../widgets/core/sizes.js';
import { KESTREL, settingsOf } from '../../look/settings.js';
import type { Editable, Gesture, Outline, Shown } from '../../selection/selection.js';
import { RADIUS, rounded, type SampleWindow } from './sampleWindow.js';

const KNOB = 24;

/** The knob on the sample window's corner: clicked to switch between round and square corners, or dragged to pull them either way. */
export class CornerKnob implements Editable {
  readonly cursor = Clutter.CursorType.POINTER;
  readonly actor = new St.Widget({ name: 'kestrel-customise-corner-knob', style_class: 'kestrel-customise-knob', reactive: true, layout_manager: new Clutter.BinLayout() });
  private radius = rounded() ? RADIUS : 0;

  constructor(private readonly window: SampleWindow) {
    this.actor.add_child(new St.Widget({ style_class: 'kestrel-customise-knob-dot', x_align: Clutter.ActorAlign.CENTER, y_align: Clutter.ActorAlign.CENTER }));
    this.actor.accessible_name = t('customise-corners');
    window.actor.connectObject('notify::allocation', () => this.place(), this.actor);
  }

  private place(): void {
    const size = KNOB * scaleFactor();
    const inset = this.radius * scaleFactor() * 0.3;
    const { x, y } = this.window.actor;
    this.actor.set_size(size, size);
    this.actor.set_position(Math.round(x + inset - size / 2), Math.round(y + inset - size / 2));
  }

  private round(radius: number): void {
    this.radius = radius;
    this.window.round(radius);
    this.place();
  }

  outlines(): Outline[] {
    return [];
  }

  hit(_x: number, _y: number, source: Clutter.Actor | null): boolean {
    return source === this.actor || source?.get_parent() === this.actor;
  }

  show(shown: Shown): void {
    if (shown === 'hovered') this.actor.add_style_pseudo_class('hover');
    else this.actor.remove_style_pseudo_class('hover');
  }

  click(): void {
    settingsOf(KESTREL).set_boolean('rounded-window-corners', !rounded());
  }

  grab(fromX: number, fromY: number): Gesture {
    const start = this.radius;
    const clamp = (value: number) => Math.max(0, Math.min(RADIUS, value));
    return {
      follow: (x, y) => this.round(clamp(start + ((x - fromX) + (y - fromY)) / 2 / scaleFactor())),
      end: () => {
        const round = this.radius >= RADIUS / 2;
        this.round(round ? RADIUS : 0);
        if (round !== rounded()) settingsOf(KESTREL).set_boolean('rounded-window-corners', round);
      },
    };
  }

  options(): null {
    return null;
  }

  sync(): void {
    const radius = rounded() ? RADIUS : 0;
    if (radius !== this.radius) this.round(radius);
  }
}
