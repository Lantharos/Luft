import GLib from 'gi://GLib';
import St from 'gi://St';
import {Main, toggleSurface} from 'resource:///com/lantharos/kestrel/kestrel.js';

import {named, shown, showsText, styled} from '../lib/actors.js';
import {checks} from '../lib/check.js';
import {call} from '../lib/dbus.js';
import {click} from '../lib/input/input.js';
import {clearNotifications} from '../lib/notifications.js';
import {capture} from '../lib/screenshots.js';
import {settled} from '../lib/wait.js';

const {require, eventually} = checks('calendar');

const NAME = 'com.lantharos.Calendar1';
const PATH = '/com/lantharos/Calendar1';
const MINUTE = 60_000;
const HOUR = 60 * MINUTE;

interface Seeded {
  title: string;
  start: number;
  end: number;
  allDay?: boolean;
  location?: string;
  joinUrl?: string;
  alert?: number;
}

const at = (days: number, hours: number) => {
  const day = new Date();
  return new Date(day.getFullYear(), day.getMonth(), day.getDate() + days, hours).getTime();
};

async function create(event: Seeded) {
  const reply = await call(NAME, PATH, NAME, 'CreateEvent', new GLib.Variant('(ss)', ['local', JSON.stringify(event)]), '(s)');
  return reply.deepUnpack<[string]>()[0];
}

const remove = (id: string) => call(NAME, PATH, NAME, 'DeleteEvent', new GLib.Variant('(s)', [id]));

const reminded = (title: string) => Main.messageTray.getSources().some(source => source.notifications.some(notification => notification.title === title));

const days = () => styled('kestrel-calendar-day', named('kestrel-notifications')!).filter(day => day instanceof St.Button && day.mapped);

async function checkAgenda() {
  toggleSurface('notifications');
  const center = named('kestrel-notifications')!;
  await eventually(() => shown(center) && showsText('Design review', center), "the notification center lists today's events under the calendar");
  require(showsText('Join', center), 'with a way to join an online meeting');
  const marked = days().filter(day => styled('kestrel-calendar-dot', day).some(dot => dot.opacity > 0));
  require(marked.length >= 3, 'days with events have a dot');
  await settled();
  await capture('notification-center-calendar');
  const today = days().find(day => (day as St.Button).checked)!;
  const next = days()[days().indexOf(today) + 1]!;
  click(next);
  await eventually(() => showsText('Dentist', center) && !showsText('Design review', center), 'picking another day lists its events instead');
  await settled();
  await capture('notification-center-calendar-day');
  toggleSurface('notifications');
  await eventually(() => !center.visible, 'the notification center closes');
}

export async function run() {
  const now = Date.now();
  const ids = await Promise.all([
    create({title: 'Design review', start: at(0, 14), end: at(0, 15), location: 'Room 4', joinUrl: 'https://meet.google.com/abc-defg-hij'}),
    create({title: 'Lunch with Ana', start: at(0, 12), end: at(0, 13)}),
    create({title: 'Dentist', start: at(1, 9), end: at(1, 10)}),
    create({title: 'Holiday', start: at(3, 0), end: at(4, 0), allDay: true}),
    create({title: 'Standup', start: now + MINUTE + 8000, end: now + MINUTE + HOUR, alert: 1}),
  ]);
  try {
    await eventually(() => reminded('Standup'), 'an event reminds people at its alert time', 30000);
    await checkAgenda();
  } finally {
    await Promise.all(ids.map(remove));
    clearNotifications();
  }
}
