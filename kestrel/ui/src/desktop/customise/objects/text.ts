import Clutter from 'gi://Clutter';
import PangoCairo from 'gi://PangoCairo';
import St from 'gi://St';

import { deskBox } from '../lift/lift.js';
import { INTERFACE, settingsOf } from '../look/settings.js';
import { Choices, column } from '../pictures.js';
import type { Editable, Options, Outline } from '../selection/selection.js';
import type { Area } from '../toolbar.js';

const SUGGESTED = ['Open Runde', 'Red Hat Display', 'Red Hat Text', 'Cantarell', 'Adwaita Sans', 'Noto Sans', 'Carlito', 'C059'];
const SHOWN = 6;
const SCALE = { min: 0.8, max: 1.6, step: 0.05 };
const RADIUS = 8;

const sizeOf = (description: string) => Number(/\s(\d+(?:\.\d+)?)$/.exec(description)?.[1] ?? 11);
const familyOf = (description: string) => description.includes(',') ? description.split(',')[0].trim() : description.replace(/,?\s\d+(?:\.\d+)?$/, '');

function installed(): string[] {
  const families = new Set(PangoCairo.FontMap.get_default().list_families().map(family => family.get_name()));
  return SUGGESTED.filter(family => families.has(family)).slice(0, SHOWN);
}

function sample(family: string): St.Widget {
  return new St.Bin({ style_class: 'kestrel-customise-font', child: new St.Label({ text: 'Aa', style: `font-family: "${family}";` }) });
}

/** The text everything is set in, picked on the clock or a title: scrolled to make it larger or smaller, and set in another font from its options. */
export class TextEditable implements Editable {
  readonly cursor = Clutter.CursorType.POINTER;
  private readonly settings = settingsOf(INTERFACE);

  constructor(private readonly samples: () => Clutter.Actor[]) {}

  outlines(): Outline[] {
    return this.samples().filter(actor => actor.mapped).map(actor => ({ area: deskBox(actor), radius: RADIUS }));
  }

  private under(x: number, y: number): Area | null {
    return this.outlines().map(({ area }) => area).find(area => x >= area.x && x < area.x + area.width && y >= area.y && y < area.y + area.height) ?? null;
  }

  hit(x: number, y: number): boolean {
    return !!this.under(x, y);
  }

  anchor(x: number, y: number): Area {
    return this.under(x, y) ?? this.outlines()[0].area;
  }

  scroll(step: 1 | -1): void {
    const scale = Math.round((this.settings.get_double('text-scaling-factor') + step * SCALE.step) * 100) / 100;
    this.settings.set_double('text-scaling-factor', Math.max(SCALE.min, Math.min(SCALE.max, scale)));
  }

  options(): Options {
    const fonts = new Choices<string>(installed().map(family => [family, sample(family), family]), family => {
      const size = sizeOf(this.settings.get_string('font-name'));
      this.settings.set_string('font-name', `${family} ${size}`);
    });
    const sync = () => fonts.sync(familyOf(this.settings.get_string('font-name')));
    sync();
    return { actor: column(fonts.actor), sync };
  }
}
