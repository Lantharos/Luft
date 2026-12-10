import Clutter from 'gi://Clutter';
import St from 'gi://St';

import { Segments } from '../../../auth/lockScreen/editor/pages/tiles.js';
import { t } from '../../../shared/i18n/index.js';
import { KESTREL, settingsOf } from '../look/settings.js';
import { SwitchRow } from '../rows.js';
import type { Options } from '../selection/selection.js';
import { AccentChoices } from './accents.js';
import { AppIconChoices } from './appIconChoices.js';
import { HourStepper } from './hourStepper.js';
import { styleOf, StyleTile, type StyleColors } from './styles.js';
import type { WallpaperLook } from '../themes/store.js';

type Schedule = 'sunset' | 'custom';

export interface ColourSource {
  styleColors(): StyleColors | null;
  wallpaperColors(): string[];
  wallpaperLook(): WallpaperLook;
  accent(): string;
  watch(changed: () => void): () => void;
}

/** Light, dark or switching between them on a schedule, the accent everything is drawn with, and how app icons take it on. */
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
  private readonly pureBlack = new SwitchRow(t('customise-pure-black-night'), () => this.settings.get_boolean('pure-black'), on => this.settings.set_boolean('pure-black', on));
  private readonly accents: AccentChoices;
  private readonly icons = new AppIconChoices();

  constructor(private readonly source: ColourSource) {
    const styles = new St.BoxLayout({ style_class: 'kestrel-customise-choices' });
    for (const tile of this.tiles) styles.add_child(tile.button);
    this.schedules.actor.x_align = Clutter.ActorAlign.START;
    for (const part of [this.schedules.actor, this.darkFrom.actor, this.lightFrom.actor, this.pureBlack.actor]) this.schedule.add_child(part);
    this.accents = new AccentChoices(() => source.wallpaperColors(), () => source.accent());
    for (const part of [styles, this.schedule, this.accents.actor, this.icons.actor]) this.actor.add_child(part);
    this.sync();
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
    this.pureBlack.sync();
    this.accents.sync();
    this.icons.sync(this.source.accent());
  }
}
