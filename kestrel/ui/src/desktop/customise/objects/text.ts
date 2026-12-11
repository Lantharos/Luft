import Clutter from 'gi://Clutter';
import PangoCairo from 'gi://PangoCairo';
import St from 'gi://St';

import { t } from '../../../shared/i18n/index.js';
import { INTERFACE, settingsOf } from '../look/settings.js';
import { areaOf, type At, type Editable, type Gesture, type Options, type Outline } from '../selection/selection.js';
import type { Area } from '../toolbar.js';

const SUGGESTED = ['Open Runde', 'Red Hat Display', 'Red Hat Text', 'Cantarell', 'Adwaita Sans', 'Noto Sans', 'Carlito', 'C059'];
const SHOWN = 6;
const SCALE = { min: 0.8, max: 1.6, step: 0.05 };
const RADIUS = 8;

const sizeOf = (description: string) => Number(/\s(\d+(?:\.\d+)?)$/.exec(description)?.[1] ?? 11);
export const familyOf = (description: string) => description.includes(',') ? description.split(',')[0].trim() : description.replace(/,?\s\d+(?:\.\d+)?$/, '');

const within = (area: Area, x: number, y: number) => x >= area.x && x < area.x + area.width && y >= area.y && y < area.y + area.height;

function installed(current: string): string[] {
  const families = new Set(PangoCairo.FontMap.get_default().list_families().map(family => family.get_name()));
  const suggested = SUGGESTED.filter(family => families.has(family) && family !== current);
  return [current, ...suggested].slice(0, SHOWN);
}

export type FontSlot = 'font-name' | 'monospace-font-name';

/** Sets the interface or monospace font to another family, keeping the size it's set at. */
export function setFamily(family: string, slot: FontSlot = 'font-name'): void {
  const settings = settingsOf(INTERFACE);
  settings.set_string(slot, `${family} ${sizeOf(settings.get_string(slot))}`);
}

/** The text everything is set in, picked on the clock: scrolled to make it larger or smaller, and set in another font from its options. Dragging the clock carries it along the taskbar. */
export class TextEditable implements Editable {
  readonly cursor = Clutter.CursorType.POINTER;
  private readonly settings = settingsOf(INTERFACE);

  constructor(private readonly samples: () => Clutter.Actor[], private readonly library: () => void,
    readonly grab: (x: number, y: number, source: Clutter.Actor | null) => Gesture) {}

  outlines(): Outline[] {
    return this.samples().filter(actor => actor.mapped).map(actor => ({ of: actor, radius: RADIUS }));
  }

  private under(x: number, y: number): Area | null {
    return this.outlines().map(areaOf).find(area => within(area, x, y)) ?? null;
  }

  hit(x: number, y: number): boolean {
    return !!this.under(x, y);
  }

  anchor(at: At): Area {
    return (at && this.under(...at)) ?? areaOf(this.outlines()[0]);
  }

  scroll(step: 1 | -1): void {
    const scale = Math.round((this.settings.get_double('text-scaling-factor') + step * SCALE.step) * 100) / 100;
    this.settings.set_double('text-scaling-factor', Math.max(SCALE.min, Math.min(SCALE.max, scale)));
  }

  options(): Options {
    const list = new St.BoxLayout({ style_class: 'kestrel-customise-fonts', orientation: Clutter.Orientation.VERTICAL });
    const rows = new Map<string, St.Button>();
    for (const family of installed(familyOf(this.settings.get_string('font-name')))) {
      const row = new St.Button({ style_class: 'kestrel-customise-font-row', can_focus: true, accessible_name: family, x_expand: true,
        child: new St.Label({ text: family, style: `font-family: "${family}";`, x_align: Clutter.ActorAlign.START }) });
      row.connect('clicked', () => setFamily(family));
      rows.set(family, row);
      list.add_child(row);
    }
    const more = new St.Button({ style_class: 'kestrel-customise-font-row kestrel-customise-font-more', can_focus: true, x_expand: true,
      child: new St.Label({ text: t('customise-more-fonts'), x_align: Clutter.ActorAlign.START }) });
    more.connect('clicked', this.library);
    list.add_child(more);
    const sync = () => {
      const current = familyOf(this.settings.get_string('font-name'));
      for (const [family, row] of rows) row.checked = family === current;
    };
    sync();
    return { actor: list, sync };
  }
}
