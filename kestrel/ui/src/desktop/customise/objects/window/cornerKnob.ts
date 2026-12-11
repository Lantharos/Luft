import Clutter from 'gi://Clutter';
import GObject from 'gi://GObject';
import St from 'gi://St';

import { t } from '../../../../shared/i18n/index.js';
import { scaleFactor } from '../../../widgets/core/sizes.js';
import { deskBox } from '../../lift/lift.js';
import { KESTREL, settingsOf } from '../../look/settings.js';
import { Choices, column } from '../../pictures.js';
import type { Editable, Options, Outline, Shown } from '../../selection/selection.js';
import type { Area } from '../../toolbar.js';
import { RADIUS, rounded, type LiveWindow } from './liveWindow.js';

const KNOB = 24;
type Corners = 'round' | 'square';

function cornerPicture(corners: Corners): St.Widget {
  return new St.Bin({ style_class: 'kestrel-customise-corner-frame', child: new St.Widget({ style_class: `kestrel-customise-corner kestrel-customise-corner-${corners}` }) });
}

/** The knob on the live window's corner, which opens the choice between round and square corners. */
export class CornerKnob implements Editable {
  readonly cursor = Clutter.CursorType.POINTER;
  readonly actor = new St.Widget({ name: 'kestrel-customise-corner-knob', style_class: 'kestrel-customise-knob', reactive: true, layout_manager: new Clutter.BinLayout() });

  constructor(private readonly window: LiveWindow) {
    this.actor.add_child(new St.Widget({ style_class: 'kestrel-customise-knob-dot', x_align: Clutter.ActorAlign.CENTER, y_align: Clutter.ActorAlign.CENTER }));
    this.actor.accessible_name = t('customise-corners');
    this.actor.visible = window.actor.visible;
    window.actor.bind_property('visible', this.actor, 'visible', GObject.BindingFlags.SYNC_CREATE);
    window.actor.connectObject('notify::allocation', () => this.place(), this.actor);
    this.place();
  }

  private place(): void {
    const size = KNOB * scaleFactor();
    const inset = (rounded() ? RADIUS : 0) * scaleFactor() * 0.3;
    const { x, y } = this.window.actor;
    this.actor.set_size(size, size);
    this.actor.set_position(Math.round(x + inset - size / 2), Math.round(y + inset - size / 2));
  }

  outlines(): Outline[] {
    return [];
  }

  anchor(): Area {
    return deskBox(this.actor);
  }

  hit(_x: number, _y: number, source: Clutter.Actor | null): boolean {
    return source === this.actor || source?.get_parent() === this.actor;
  }

  show(shown: Shown): void {
    if (shown !== null) this.actor.add_style_pseudo_class('hover');
    else this.actor.remove_style_pseudo_class('hover');
  }

  options(): Options {
    const corners = new Choices<Corners>(([['round', 'customise-round'], ['square', 'customise-square']] as const).map(([corners, name]) => [corners, cornerPicture(corners), t(name)]),
      corners => settingsOf(KESTREL).set_boolean('rounded-window-corners', corners === 'round'));
    const sync = () => corners.sync(rounded() ? 'round' : 'square');
    sync();
    return { actor: column(corners.actor), sync };
  }

  sync(): void {
    this.place();
  }
}
