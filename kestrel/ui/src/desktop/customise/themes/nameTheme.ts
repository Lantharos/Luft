import Clutter from 'gi://Clutter';
import St from 'gi://St';

import { choice } from '../../../auth/lockScreen/editor/pages/tiles.js';
import { blinkCaret } from '../../../shared/input/caret.js';
import { t } from '../../../shared/i18n/index.js';

/** Naming a theme, to keep how everything looks now or to rename one. */
export class NameTheme {
  readonly actor = new St.BoxLayout({ style_class: 'kestrel-customise-save-theme' });
  private readonly name = new St.Entry({ style_class: 'kestrel-search kestrel-customise-name', hint_text: t('customise-theme-name'), can_focus: true, x_expand: true });
  private readonly save: St.Button;

  constructor(initial: string, action: string, private readonly named: (name: string) => void) {
    this.save = choice(new St.Label({ text: action }), 'kestrel-lock-segment kestrel-lock-action');
    blinkCaret(this.name);
    this.name.text = initial;
    this.save.y_align = Clutter.ActorAlign.CENTER;
    this.name.clutter_text.connect('activate', () => this.keep());
    this.name.clutter_text.connect('text-changed', () => this.sync());
    this.save.connect('clicked', () => this.keep());
    this.actor.add_child(this.name);
    this.actor.add_child(this.save);
    this.sync();
  }

  focus(): void {
    this.name.grab_key_focus();
    this.name.clutter_text.set_selection(0, -1);
  }

  private get chosen(): string {
    return this.name.text.trim();
  }

  private sync(): void {
    this.save.reactive = !!this.chosen;
    this.save.opacity = this.chosen ? 255 : 110;
  }

  private keep(): void {
    if (this.chosen) this.named(this.chosen);
  }
}
