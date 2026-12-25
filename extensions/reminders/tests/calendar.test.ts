import { expect, test } from 'bun:test';

import { readCalendar } from '../src/calendar/read.js';
import { writeCalendar } from '../src/calendar/write.js';
import { following } from '../src/model/repeats.js';
import { instantOf } from '../src/model/days.js';
import type { Reminder } from '../src/model/types.js';

const NOW = instantOf('2026-12-25', '12:00');

const read = (start: string, rule: string) => readCalendar(
  ['BEGIN:VCALENDAR', 'BEGIN:VEVENT', 'UID:a', 'SUMMARY:A', `DTSTART:${start}`, `RRULE:${rule}`, 'END:VEVENT', 'END:VCALENDAR'].join('\r\n'), NOW, () => Promise.resolve());

test('a repeat ends when the file says so', async () => {
  expect(await read('20260105T090000', 'FREQ=WEEKLY;COUNT=5')).toEqual({ found: [], skipped: 1, once: 0 });
  const counted = (await read('20261221T090000', 'FREQ=WEEKLY;COUNT=3')).found[0]!;
  expect(counted).toMatchObject({ when: { day: '2026-12-28' }, repeat: { until: '2027-01-04' } });
  expect(following(counted.repeat!, '2027-01-04')).toBeNull();
  const until = (await read('20261227T090000', 'FREQ=DAILY;UNTIL=20270110T080000')).found[0]!;
  expect(until.repeat!.until).toBe('2027-01-09');
});

test('a repeat Reminders has no words for comes once', async () => {
  const { found, once } = await read('20261231T090000', 'FREQ=MONTHLY;BYDAY=MO,TU,WE,TH,FR;BYSETPOS=-1');
  expect(once).toBe(1);
  expect(found[0]).toMatchObject({ when: { day: '2026-12-31' }, repeat: null });
});

test('a rule no calendar should write is read once', async () => {
  for (const rule of ['FREQ=MONTHLY;BYMONTHDAY=0', 'FREQ=DAILY;INTERVAL=1e300', 'FREQ=WEEKLY;INTERVAL=0'])
    expect(await read('20260101T090000', rule)).toEqual({ found: [], skipped: 1, once: 0 });
});

test('what goes out comes back the same', async () => {
  const reminder: Reminder = {
    id: 'a', title: 'a; b, c', kind: 'reminder', when: { day: '2026-12-28', time: '15:00' }, repeat: { unit: 'week', every: 2, until: '2027-03-01' },
    headsUp: 0, persistent: true, nudgeDays: null, rung: null, snoozedUntil: null, warned: false, doneAt: null, createdAt: 0, updatedAt: 0,
  };
  const { found } = await readCalendar(writeCalendar([reminder], NOW), NOW, () => Promise.resolve());
  expect(found).toEqual([{ uid: 'a', title: reminder.title, kind: reminder.kind, when: reminder.when, repeat: reminder.repeat, headsUp: 0 }]);
});
