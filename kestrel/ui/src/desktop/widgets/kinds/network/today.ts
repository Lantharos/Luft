import Gio from 'gi://Gio';
import GLib from 'gi://GLib';

import { startOfDay } from '../../core/format.js';

Gio._promisify(Gio.File.prototype, 'load_contents_async');
Gio._promisify(Gio.File.prototype, 'replace_contents_async');

/** Where one interface's counters stood when the day started, or when it was first seen that day. */
interface Mark { day: number; boot: number; iface: string; received: number; sent: number; }

const file = Gio.File.new_for_path(GLib.build_filenamev([GLib.get_user_state_dir(), 'kestrel', 'network-today.json']));
const encoder = new TextEncoder();
const decoder = new TextDecoder();

const STAT = Gio.File.new_for_path('/proc/stat');

async function bootTime(): Promise<number> {
  const [contents] = await STAT.load_contents_async(null);
  return Number(/^btime (\d+)$/m.exec(decoder.decode(contents))?.[1] ?? 0) * 1000;
}

let boot = 0;
let mark: Mark | null = null;
let loaded: Promise<Mark | null> | null = null;

function load(): Promise<Mark | null> {
  loaded ??= file.load_contents_async(null).then(([contents]) => JSON.parse(decoder.decode(contents)) as Mark, () => null);
  return loaded;
}

function keep(next: Mark): void {
  mark = next;
  GLib.mkdir_with_parents(file.get_parent()!.get_path()!, 0o700);
  void file.replace_contents_async(encoder.encode(JSON.stringify(next)), null, false, Gio.FileCreateFlags.REPLACE_DESTINATION, null);
}

/** How many bytes went through `iface` today, from its counters since the computer started. */
export async function usedToday(iface: string, received: number, sent: number): Promise<number> {
  const day = startOfDay(new Date()).getTime();
  boot ||= await bootTime();
  const fits = (candidate: Mark | null): candidate is Mark => !!candidate && candidate.day === day && candidate.boot === boot && candidate.iface === iface &&
    candidate.received <= received && candidate.sent <= sent;
  if (!fits(mark)) {
    const stored = await load();
    if (fits(stored)) mark = stored;
    else keep({ day, boot, iface, ...boot >= day ? { received: 0, sent: 0 } : { received, sent } });
  }
  return received - mark!.received + sent - mark!.sent;
}
