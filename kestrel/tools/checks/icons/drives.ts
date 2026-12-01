import Gio from 'gi://Gio';

import {withApp} from '../apps/lib/apps.js';
import {show} from '../apps/settings/navigation.js';
import {checks} from '../lib/check.js';
import {call} from '../lib/dbus.js';
import {rest} from '../lib/input/input.js';
import {capture} from '../lib/screenshots.js';
import {settled} from '../lib/wait.js';
import {choose, iconNamed, iconShown, names, settings, withDesktop} from './lib/desktop.js';

const {require, eventually} = checks('desktop icons drives');
const PLUGGED_IN = 'PHOTOS';
const PRESENT = 'TRAVEL';
const SHOWN = ['Windows', 'Old Windows', 'Projects', 'Scratch'];
const HIDDEN = ['SYSTEM', 'luft', 'fedora', '1.6 TB Encrypted', '629 MB Volume', '786 MB Volume', '268 MB Volume'];

const volumeNamed = (name: string) => Gio.VolumeMonitor.get().get_volumes().find(volume => volume.get_name() === name) ?? null;

export async function run() {
  await withDesktop({arrangement: 'grid', drives: true, network: true}, async () => {
    await iconShown(PRESENT);
    for (const name of SHOWN) await iconShown(name);
    for (const name of HIDDEN) await eventually(() => !iconNamed(name), `${name} stays off the desktop`);
    const shown = names();
    require(shown.indexOf(PRESENT) > shown.indexOf('Home') && shown.indexOf(PRESENT) < shown.indexOf('Trash'), 'drives sit between the home folder and the trash');

    await call('com.lantharos.KestrelChecks', '/com/lantharos/KestrelChecks/Drives', 'com.lantharos.KestrelChecks.Drives', 'PlugIn', null, null, {connection: Gio.DBus.system});
    await iconShown(PLUGGED_IN);
    rest();
    await settled();
    await capture('desktop-icons-drives');

    await choose(await iconShown(PLUGGED_IN), 'Eject');
    await eventually(() => !volumeNamed(PLUGGED_IN), 'ejecting from the desktop takes the drive away');
    await eventually(() => !iconNamed(PLUGGED_IN), 'and its icon leaves the desktop');

    await withApp('settings', [], async app => {
      (await show(app, 'appearance/desktop', 'Settings opens the desktop page')).save('settings-appearance-desktop');
      app.click(await app.find({role: 'switch', name: 'Drives'}));
      await eventually(() => !settings.get_boolean('drives'), 'Settings turns drives off');
    });
    await eventually(() => !iconNamed(PRESENT), 'drives can be left off the desktop');
  });
}
