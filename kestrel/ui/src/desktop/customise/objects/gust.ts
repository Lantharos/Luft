import Clutter from 'gi://Clutter';
import St from 'gi://St';

import { t } from '../../../shared/i18n/index.js';
import { scaleFactor } from '../../widgets/core/sizes.js';
import type { GlassHost } from '../glass/glassChoices.js';
import { KESTREL, settingsOf } from '../look/settings.js';
import { Choices, column, miniScreen, SCREEN, shape } from '../pictures.js';
import { moreButton, SwitchRow } from '../rows.js';
import { areaOf, type Editable, type Gesture, type Options, type Outline } from '../selection/selection.js';

type Look = 'panel' | 'palette';

const { width: W, height: H } = SCREEN;
const ICONS = (left: number, top: number, columns: number, rows: number) => Array.from({ length: columns * rows },
  (_, index) => shape('kestrel-customise-mini-icon', left + (index % columns) * 8, top + Math.floor(index / columns) * 8, 5, 5));
const LOOKS: [Look, () => St.Widget[], string][] = [
  ['panel', () => [shape('kestrel-customise-mini-bar kestrel-customise-mini-round', 4, 8, 28, H - 18), ...ICONS(8, 12, 3, 3), shape('kestrel-customise-mini-bar', 0, H - 6, W, 6)], 'customise-gust-panel'],
  ['palette', () => [shape('kestrel-customise-mini-bar kestrel-customise-mini-round', 14, 6, W - 28, H - 16), ...ICONS(20, 11, 5, 3), shape('kestrel-customise-mini-bar', 0, H - 6, W, 6)], 'customise-gust-palette'],
];

const within = (area: { x: number; y: number; width: number; height: number }, x: number, y: number) =>
  x >= area.x && x < area.x + area.width && y >= area.y && y < area.y + area.height;

/** Gust, picked on its button: how it opens, its glass, whether new apps join the pinned ones, and where it searches the web. Dragging the button carries it along the taskbar. */
export class GustEditable implements Editable {
  readonly cursor = Clutter.CursorType.POINTER;
  private readonly settings = settingsOf(KESTREL);

  constructor(private readonly button: () => St.Widget, private readonly taskbarPicked: () => boolean, private readonly glass: GlassHost,
    private readonly more: () => void, readonly grab: (x: number, y: number, source: Clutter.Actor | null) => Gesture) {}

  outlines(): Outline[] {
    const button = this.button();
    return button.mapped ? [{ of: button, radius: button.get_theme_node().get_border_radius(St.Corner.TOPLEFT) / scaleFactor() }] : [];
  }

  hit(x: number, y: number): boolean {
    return !this.taskbarPicked() && this.outlines().some(outline => within(areaOf(outline), x, y));
  }

  options(): Options {
    const looks = new Choices<Look>(LOOKS.map(([look, drawn, name]) => [look, miniScreen(...drawn()), t(name)]), look => this.settings.set_string('gust-look', look));
    const glass = this.glass.choices('surfaces');
    const pinNew = new SwitchRow(t('customise-gust-pin-new'), () => this.settings.get_boolean('gust-pin-new-apps'), on => this.settings.set_boolean('gust-pin-new-apps', on));
    const shown = new SwitchRow(t('customise-gust-button'), () => this.settings.get_boolean('taskbar-gust-button'), on => this.settings.set_boolean('taskbar-gust-button', on));
    const sync = () => {
      looks.sync(this.settings.get_string('gust-look') as Look);
      glass.sync();
      pinNew.sync();
      shown.sync();
    };
    sync();
    const more = moreButton(this.more);
    more.x_align = Clutter.ActorAlign.END;
    return { actor: column(looks.actor, glass.actor, pinNew.actor, shown.actor, more), sync };
  }
}
