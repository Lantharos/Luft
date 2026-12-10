import Gio from 'gi://Gio';
import GLib from 'gi://GLib';

import { settingsLook } from '../../auth/lockScreen/look/look.js';
import { pictureFile } from '../../auth/lockScreen/look/picture.js';
import { sendToLoginScreen, tellLoginScreen } from '../../session/loginScreen/send.js';

const SYNC_DELAY = 1500;
const UNKNOWN_PLACE: [number, number] = [91, 181];
const CENTER = new GLib.Variant('(dd)', [0.5, 0.5]);

export class LoginWallpaper {
  private readonly background = new Gio.Settings({ schema_id: 'org.gnome.desktop.background' });
  private readonly interfaceSettings = new Gio.Settings({ schema_id: 'org.gnome.desktop.interface' });
  private readonly kestrel = new Gio.Settings({ schema_id: 'com.lantharos.kestrel' });
  private readonly nightLight = new Gio.Settings({ schema_id: 'com.lantharos.kestrel.night-light' });
  private readonly look = settingsLook();
  private readonly signals: [Gio.Settings, number][];
  private readonly unwatchLook: () => void;
  private timer = 0;
  private shuffling = '';

  constructor() {
    const watch = (settings: Gio.Settings, keys: string[]) =>
      keys.map((key): [Gio.Settings, number] => [settings, settings.connect(`changed::${key}`, () => this.schedule())]);
    this.signals = [
      ...watch(this.background, ['picture-uri', 'picture-uri-dark']),
      ...watch(this.interfaceSettings, ['color-scheme']),
      ...watch(this.kestrel, ['wallpaper-shuffle', 'wallpaper-focus', 'wallpaper-focus-dark', 'dark-schedule', 'dark-schedule-from', 'dark-schedule-to', 'rounded-window-corners']),
      ...watch(this.nightLight, ['last-coordinates']),
    ];
    this.unwatchLook = this.look.watch(() => this.schedule());
    this.schedule();
  }

  private schedule(): void {
    if (this.timer) GLib.source_remove(this.timer);
    this.timer = GLib.timeout_add(GLib.PRIORITY_LOW, SYNC_DELAY, () => {
      this.timer = 0;
      this.sync();
      return GLib.SOURCE_REMOVE;
    });
  }

  private sync(): void {
    const { look } = this.look;
    const picture = pictureFile(look);
    const shuffling = picture ? '' : this.kestrel.get_string('wallpaper-shuffle');
    if (!shuffling || shuffling !== this.shuffling) {
      sendToLoginScreen('SetAppearance', picture ? [[picture, CENTER], [picture, CENTER]] : [
        [Gio.File.new_for_uri(this.background.get_string('picture-uri')), this.kestrel.get_value('wallpaper-focus')],
        [Gio.File.new_for_uri(this.background.get_string('picture-uri-dark')), this.kestrel.get_value('wallpaper-focus-dark')],
      ], 'login-wallpaper', 'wallpaper');
    }
    this.shuffling = shuffling;
    const style = this.interfaceSettings.get_string('color-scheme') === 'prefer-dark' ? 'dark' : 'light';
    const schedule = this.kestrel.get_string('dark-schedule');
    const window: [number, number] = [this.kestrel.get_double('dark-schedule-from'), this.kestrel.get_double('dark-schedule-to')];
    const place = schedule === 'sunset' ? this.nightLight.get_value('last-coordinates').deepUnpack<[number, number]>() : UNKNOWN_PLACE;
    const roundedCorners = this.kestrel.get_boolean('rounded-window-corners');
    const lock: [string, string, string, string, string, string, number] = [look.clock, look.clockColor, look.date, look.material, look.places.clock, look.places.signIn, look.clockSize];
    tellLoginScreen('SetStyle', new GLib.Variant('(ss(dd)(dd)b(ssssssd))', [style, schedule, window, place, roundedCorners, lock]), 'login-style', 'style');
  }

  destroy(): void {
    this.unwatchLook();
    if (this.timer) GLib.source_remove(this.timer);
    for (const [settings, id] of this.signals) settings.disconnect(id);
  }
}
