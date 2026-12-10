import Gio from 'gi://Gio';
import St from 'gi://St';

import { battery } from '../../../../shared/battery/battery.js';
import { t } from '../../../../shared/i18n/index.js';
import { KESTREL, settingsOf } from '../../look/settings.js';
import { column, iconButton, line } from '../../pictures.js';
import { SegmentsRow, SwitchRow } from '../../rows.js';
import { collectionOf, isVideo, shownWallpaper } from '../../wallpapers.js';

type Every = '5' | '15' | '60' | '180' | '1440';

const EVERY: Record<Every, string> = {
  5: 'customise-wallpaper-every-5', 15: 'customise-wallpaper-every-15', 60: 'customise-wallpaper-every-60', 180: 'customise-wallpaper-every-180', 1440: 'customise-wallpaper-every-1440',
};

/** Taking turns with the wallpapers of the current one's collection, and whether a live wallpaper plays on battery. */
export class ShuffleChoices {
  readonly toggle = iconButton('media-playlist-shuffle-symbolic', t('customise-wallpaper-shuffle'), () => this.flip());
  readonly rows: St.BoxLayout;
  private readonly settings = settingsOf(KESTREL);
  private readonly every = new SegmentsRow<Every>(t('customise-wallpaper-every'), (Object.entries(EVERY) as [Every, string][]).map(([minutes, name]) => ({ value: minutes, label: t(name) })),
    () => String(this.settings.get_uint('wallpaper-shuffle-every')) as Every, minutes => this.settings.set_uint('wallpaper-shuffle-every', Number(minutes)));
  private readonly next = iconButton('media-skip-forward-symbolic', t('customise-wallpaper-next'), () => this.settings.set_int64('wallpaper-shuffled', 0));
  private readonly onBattery = new SwitchRow(t('customise-wallpaper-battery'), () => this.settings.get_boolean('live-wallpaper-on-battery'),
    on => this.settings.set_boolean('live-wallpaper-on-battery', on));
  private readonly timing: St.BoxLayout;
  private hasBattery = false;

  constructor() {
    this.toggle.add_style_class_name('kestrel-customise-toggle');
    this.timing = line(this.every.actor, this.next);
    this.rows = column(this.timing, this.onBattery.actor);
    const unwatch = battery.watch(state => {
      this.hasBattery = !!state;
      this.sync();
    });
    this.rows.connect('destroy', unwatch);
  }

  private flip(): void {
    const folder = this.settings.get_string('wallpaper-shuffle') ? '' : collectionOf(Gio.File.new_for_uri(shownWallpaper())).get_path()!;
    this.settings.set_string('wallpaper-shuffle', folder);
    if (folder) this.settings.set_int64('wallpaper-shuffled', 0);
  }

  sync(): void {
    const shuffling = !!this.settings.get_string('wallpaper-shuffle');
    this.toggle.checked = shuffling;
    this.timing.visible = shuffling;
    this.every.sync();
    this.onBattery.actor.visible = this.hasBattery && isVideo(Gio.File.new_for_uri(shownWallpaper()));
    this.onBattery.sync();
    this.rows.visible = shuffling || this.onBattery.actor.visible;
  }
}
