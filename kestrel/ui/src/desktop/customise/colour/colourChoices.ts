import Clutter from 'gi://Clutter';
import St from 'gi://St';

import { Segments } from '../../../auth/lockScreen/editor/pages/tiles.js';
import { t } from '../../../shared/i18n/index.js';
import { Switch } from '../../../shared/popups/menu/switch.js';
import { KESTREL, settingsOf } from '../look/settings.js';
import type { Options } from '../selection/selection.js';
import { AccentChoices } from './accents.js';
import { HourStepper } from './hourStepper.js';
import { styleOf, StyleTile, type StyleColors } from './styles.js';

type Schedule = 'sunset' | 'custom';

export interface ColourSource {
  styleColors(): StyleColors | null;
  wallpaperColors(): string[];
  accent(): string;
  watch(changed: () => void): () => void;
}

/** Light, dark or switching between them on a schedule, and the accent everything is drawn with. */
export class ColourChoices implements Options {
  readonly actor = new St.BoxLayout({ style_class: 'kestrel-customise-colour', orientation: Clutter.Orientation.VERTICAL });
  private readonly settings = settingsOf(KESTREL);
  private readonly tiles = (['light', 'dark', 'black', 'auto'] as const).map(style => new StyleTile(style));
  private readonly schedule = new St.BoxLayout({ style_class: 'kestrel-customise-colour-group', orientation: Clutter.Orientation.VERTICAL });
  private readonly schedules = new Segments<Schedule>([
    { value: 'sunset', label: t('customise-schedule-sunset') },
    { value: 'custom', label: t('customise-schedule-custom') },
  ], schedule => this.settings.set_string('dark-schedule', schedule));
  private readonly darkFrom = new HourStepper(t('customise-dark-from'), hours => this.settings.set_double('dark-schedule-from', hours));
  private readonly lightFrom = new HourStepper(t('customise-light-from'), hours => this.settings.set_double('dark-schedule-to', hours));
  private readonly pureBlack = new Switch(false);
  private readonly accents: AccentChoices;

  constructor(private readonly source: ColourSource) {
    const styles = new St.BoxLayout({ style_class: 'kestrel-customise-choices' });
    for (const tile of this.tiles) styles.add_child(tile.button);
    this.schedules.actor.x_align = Clutter.ActorAlign.START;
    this.pureBlack.connect('notify::state', () => this.settings.set_boolean('pure-black', this.pureBlack.state));
    for (const part of [this.schedules.actor, this.darkFrom.actor, this.lightFrom.actor, this.pureBlackRow()]) this.schedule.add_child(part);
    this.accents = new AccentChoices(() => source.wallpaperColors(), () => source.accent());
    for (const part of [styles, this.schedule, this.accents.actor]) this.actor.add_child(part);
    this.sync();
  }

  private pureBlackRow(): St.Button {
    const row = new St.BoxLayout({ x_expand: true });
    row.add_child(new St.Label({ text: t('customise-pure-black-night'), x_expand: true, y_align: Clutter.ActorAlign.CENTER }));
    row.add_child(this.pureBlack);
    const button = new St.Button({ style_class: 'kestrel-customise-switch-row', child: row, can_focus: true, x_expand: true, accessible_name: t('customise-pure-black-night') });
    button.connect('clicked', () => this.pureBlack.toggle());
    return button;
  }

  sync(): void {
    const style = styleOf();
    for (const tile of this.tiles) tile.button.checked = tile.style === style;
    const colors = this.source.styleColors();
    if (colors) for (const tile of this.tiles) tile.paint(colors);
    const schedule = this.settings.get_string('dark-schedule') as Schedule | 'off';
    this.schedule.visible = schedule !== 'off';
    this.schedules.sync(schedule === 'custom' ? 'custom' : 'sunset');
    this.darkFrom.actor.visible = this.lightFrom.actor.visible = schedule === 'custom';
    this.darkFrom.sync(this.settings.get_double('dark-schedule-from'));
    this.lightFrom.sync(this.settings.get_double('dark-schedule-to'));
    if (this.pureBlack.state !== this.settings.get_boolean('pure-black')) this.pureBlack.state = this.settings.get_boolean('pure-black');
    this.accents.sync();
  }
}
