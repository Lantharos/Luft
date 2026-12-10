import Gio from 'gi://Gio';
import GLib from 'gi://GLib';

import type {LuftApp} from '../../lib/apps/luftApp.js';
import {checks} from '../../lib/check.js';
import type {Frame} from '../../lib/screenshots.js';
import {changes} from '../lib/apps.js';
import {show} from './navigation.js';

const {require} = checks('Luft app');
const ANTIALIASING = 8;
const EDGE_PIXELS = 400;

interface Change {
  name: string;
  page: string;
  schema: string;
  key: string;
  value: GLib.Variant;
}

const CHANGES: Change[] = [
  {name: 'dark-style', page: 'windows', schema: 'org.gnome.desktop.interface', key: 'color-scheme', value: new GLib.Variant('s', 'prefer-light')},
  {name: 'reduce-motion', page: 'accessibility', schema: 'org.gnome.desktop.a11y.interface', key: 'reduced-motion', value: new GLib.Variant('s', 'reduce')},
];

const alike = (a: Frame, b: Frame) => a.pixelsApart(b, ANTIALIASING) <= EDGE_PIXELS;

async function follow(app: LuftApp, {name, page, schema, key, value}: Change) {
  const settings = new Gio.Settings({schema_id: schema});
  const saved = settings.get_value(key);
  try {
    await show(app, page);
    await changes(app, `settings follows ${schema} ${key}`, () => settings.set_value(key, value));
    (await app.settle(() => true)).save(`settings-live-${name}`);
    const followed = await app.frame();
    await show(app, 'sound');
    const opened = await show(app, page);
    const same = alike(followed, await app.frame());
    if (!same) opened.save(`settings-live-${name}-opened`);
    require(same, `settings shows ${schema} ${key} changed from outside while ${page} is open`);
  } finally {
    const before = await app.frame();
    settings.set_value(key, saved);
    await app.changes(before, `settings follows ${schema} ${key} back`);
  }
}

export async function checkLive(app: LuftApp) {
  for (const change of CHANGES) await follow(app, change);
}
