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

const shuffling = () => !!settingsOf(KESTREL).get_string('wallpaper-shuffle');

function shuffle(on: boolean): void {
  const settings = settingsOf(KESTREL);
  const folder = on ? collectionOf(Gio.File.new_for_uri(shownWallpaper())).get_path()! : '';
  settings.set_string('wallpaper-shuffle', folder);
  if (folder) settings.set_int64('wallpaper-shuffled', 0);
}

/** Taking turns with the wallpapers of the current one's collection, turned on or off in one press. */
export function shuffleToggle(): { actor: St.Button; sync(): void } {
  const actor = iconButton('media-playlist-shuffle-symbolic', t('customise-wallpaper-shuffle'), () => shuffle(!shuffling()));
  actor.add_style_class_name('kestrel-customise-toggle');
  return { actor, sync: () => (actor.checked = shuffling()) };
}

/** Shuffling, how often it moves on, and whether a live wallpaper plays on battery. */
export class ShuffleRows {
  readonly actor: St.BoxLayout;
  private readonly settings = settingsOf(KESTREL);
  private readonly on = new SwitchRow(t('customise-wallpaper-shuffle'), shuffling, shuffle);
  private readonly every = new SegmentsRow<Every>(t('customise-wallpaper-every'), (Object.entries(EVERY) as [Every, string][]).map(([minutes, name]) => ({ value: minutes, label: t(name) })),
    () => String(this.settings.get_uint('wallpaper-shuffle-every')) as Every, minutes => this.settings.set_uint('wallpaper-shuffle-every', Number(minutes)));
  private readonly next = iconButton('media-skip-forward-symbolic', t('customise-wallpaper-next'), () => this.settings.set_int64('wallpaper-shuffled', 0));
  private readonly onBattery = new SwitchRow(t('customise-wallpaper-battery'), () => this.settings.get_boolean('live-wallpaper-on-battery'),
    on => this.settings.set_boolean('live-wallpaper-on-battery', on));
  private readonly timing: St.BoxLayout;
  private hasBattery = false;

  constructor() {
    this.timing = line(this.every.actor, this.next);
    this.actor = column(this.on.actor, this.timing, this.onBattery.actor);
    const unwatch = battery.watch(state => {
      this.hasBattery = !!state;
      this.sync();
    });
    this.actor.connect('destroy', unwatch);
  }

  sync(): void {
    this.on.sync();
    this.timing.visible = shuffling();
    this.every.sync();
    this.onBattery.actor.visible = this.hasBattery && isVideo(Gio.File.new_for_uri(shownWallpaper()));
    this.onBattery.sync();
  }
}
