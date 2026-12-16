import Clutter from 'gi://Clutter';

import { t } from '../../../../shared/i18n/index.js';
import { PeekError } from '../errors.js';

export interface Combo {
  readonly modifiers: number[];
  readonly keys: number[];
}

const MODIFIERS: Record<string, number> = {
  ctrl: Clutter.KEY_Control_L,
  control: Clutter.KEY_Control_L,
  shift: Clutter.KEY_Shift_L,
  alt: Clutter.KEY_Alt_L,
  super: Clutter.KEY_Super_L,
};

const NAMES: Record<string, string> = {
  enter: 'Return', return: 'Return', esc: 'Escape', escape: 'Escape', tab: 'Tab', space: 'space',
  backspace: 'BackSpace', delete: 'Delete', del: 'Delete', insert: 'Insert', home: 'Home', end: 'End',
  pageup: 'Page_Up', pagedown: 'Page_Down', up: 'Up', down: 'Down', left: 'Left', right: 'Right', menu: 'Menu',
};

const keysyms = Clutter as unknown as Record<string, number | undefined>;

function keysym(name: string): number | undefined {
  const lower = name.toLowerCase();
  if (NAMES[lower]) return keysyms[`KEY_${NAMES[lower]}`];
  if (/^f\d{1,2}$/.test(lower)) return keysyms[`KEY_F${lower.slice(1)}`];
  if ([...name].length === 1) return Clutter.unicode_to_keysym(name.codePointAt(0)!);
  return keysyms[`KEY_${name}`];
}

export function parseCombo(combo: string): Combo {
  if (!combo) throw new PeekError('InvalidArgs', t('peek-error-unknown-key', { key: combo }));
  const parts = combo.split(/\+(?!$)/);
  const modifiers: number[] = [];
  const keys: number[] = [];
  parts.forEach((part, index) => {
    const modifier = MODIFIERS[part.toLowerCase()];
    if (modifier !== undefined && !keys.length) {
      modifiers.push(modifier);
      return;
    }
    const key = keysym(part);
    if (key !== undefined) {
      keys.push(key);
      return;
    }
    if (!keys.length && index < parts.length - 1) throw new PeekError('InvalidArgs', t('peek-error-unknown-modifier', { modifier: part }));
    throw new PeekError('InvalidArgs', t('peek-error-unknown-key', { key: part }));
  });
  return { modifiers, keys };
}

export function textKeys(text: string): number[] {
  return [...text].map(character => {
    if (character === '\n') return Clutter.KEY_Return;
    if (character === '\t') return Clutter.KEY_Tab;
    return Clutter.unicode_to_keysym(character.codePointAt(0)!);
  });
}
