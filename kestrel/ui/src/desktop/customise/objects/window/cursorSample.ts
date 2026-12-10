import Clutter from 'gi://Clutter';
import St from 'gi://St';

import { t } from '../../../../shared/i18n/index.js';
import { arrowOf, cursorThemes, type CursorImage, type CursorTheme } from '../../../../shared/display/xcursor.js';
import { deskBox } from '../../lift/lift.js';
import { INTERFACE, settingsOf } from '../../look/settings.js';
import { Choices, column, line } from '../../pictures.js';
import type { Editable, Options, Outline } from '../../selection/selection.js';
import type { LiveWindow } from './liveWindow.js';

const SIZES = [24, 32, 48, 64, 96];
const SIZE_PICTURES = [14, 18, 24, 30, 38];
const THEME_PICTURE = 28;
const SHOWN = 4;
const SPOT = { x: 0.7, y: 0.62 };
const RADIUS = 8;

export function cursorPicture(image: Promise<CursorImage | null>, size: number, styleClass = 'kestrel-customise-icon-size'): St.Bin {
  const picture = new St.Widget({ content_gravity: Clutter.ContentGravity.RESIZE_ASPECT, width: size, height: size });
  let gone = false;
  picture.connect('destroy', () => (gone = true));
  void image.then(loaded => loaded && !gone && picture.set_content(loaded.content));
  return new St.Bin({ style_class: styleClass, child: picture });
}

/** The pointer resting on the live window, drawn in the cursor theme at its size: scrolled to resize it, picked for the theme. */
export class CursorSample implements Editable {
  readonly cursor = Clutter.CursorType.POINTER;
  readonly actor = new St.Widget({ name: 'kestrel-customise-cursor', reactive: true, accessible_name: t('customise-cursor'), content_gravity: Clutter.ContentGravity.TOP_LEFT });
  private readonly settings = settingsOf(INTERFACE);
  private shownTheme = '';
  private shownSize = 0;

  constructor(private readonly window: LiveWindow, private readonly library: () => void) {
    window.actor.bind_property('visible', this.actor, 'visible', 0);
    window.actor.connectObject('notify::allocation', () => this.place(), this.actor);
    this.sync();
  }

  private get theme(): CursorTheme | undefined {
    const id = this.settings.get_string('cursor-theme');
    return cursorThemes().find(theme => theme.id === id);
  }

  private place(): void {
    const { x, y, width, height } = this.window.actor;
    this.actor.set_position(Math.round(x + width * SPOT.x), Math.round(y + height * SPOT.y));
  }

  outlines(): Outline[] {
    return [{ of: this.actor, radius: RADIUS }];
  }

  hit(x: number, y: number): boolean {
    if (!this.actor.visible) return false;
    const { x: left, y: top, width, height } = deskBox(this.actor);
    return x >= left && x < left + width && y >= top && y < top + height;
  }

  scroll(step: 1 | -1): void {
    const at = SIZES.indexOf(this.settings.get_int('cursor-size'));
    const next = SIZES[Math.max(0, Math.min(SIZES.length - 1, (at < 0 ? 0 : at) + step))];
    this.settings.set_int('cursor-size', next);
  }

  options(): Options {
    const current = this.settings.get_string('cursor-theme');
    const themes = cursorThemes().sort((a, b) => Number(b.id === current) - Number(a.id === current)).slice(0, SHOWN);
    const choices = new Choices<string>(themes.map(theme => [theme.id, cursorPicture(arrowOf(theme, THEME_PICTURE), THEME_PICTURE), theme.name]),
      id => this.settings.set_string('cursor-theme', id));
    const theme = this.theme;
    const sizes = new Choices<string>(SIZES.map((size, index) => [String(size), cursorPicture(theme ? arrowOf(theme, size) : Promise.resolve(null), SIZE_PICTURES[index]),
      t('customise-cursor-size', { size })]), size => this.settings.set_int('cursor-size', Number(size)));
    const sync = () => {
      choices.sync(this.settings.get_string('cursor-theme'));
      sizes.sync(String(this.settings.get_int('cursor-size')));
    };
    sync();
    const more = new St.Button({ style_class: 'kestrel-customise-more kestrel-customise-cursor-more', label: t('customise-more'), can_focus: true });
    more.connect('clicked', this.library);
    return { actor: column(line(choices.actor, more), sizes.actor), sync };
  }

  sync(): void {
    this.place();
    const id = this.settings.get_string('cursor-theme');
    const size = this.settings.get_int('cursor-size');
    if (id === this.shownTheme && size === this.shownSize) return;
    [this.shownTheme, this.shownSize] = [id, size];
    const theme = this.theme;
    if (!theme) return;
    void arrowOf(theme, size).then(image => {
      if (!image || this.shownTheme !== id || this.shownSize !== size) return;
      this.actor.set({ content: image.content, width: image.width, height: image.height });
    });
  }
}
