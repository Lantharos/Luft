import Gio from 'gi://Gio';
import GLib from 'gi://GLib';
import Shell from 'gi://Shell';

const FORMAT_KEYS = new Set(['clock-format', 'clock-show-seconds', 'clock-show-weekday', 'clock-show-date']);

class ClockHub {
  readonly settings = new Gio.Settings({ schema_id: 'org.gnome.desktop.interface' });
  private readonly subscribers = new Set<WallClock>();
  private settingsId = 0;
  private zone = GLib.TimeZone.new_local();
  private zoneMonitor: Gio.FileMonitor | null = null;
  private zoneId = 0;
  private timeChange: GLib.Source | null = null;
  private timer = 0;

  get showSeconds(): boolean {
    return this.settings.get_boolean('clock-show-seconds');
  }

  get twelveHour(): boolean {
    return this.settings.get_string('clock-format') === '12h';
  }

  add(clock: WallClock): GLib.DateTime {
    this.subscribers.add(clock);
    if (this.subscribers.size === 1) this.start();
    return GLib.DateTime.new_now(this.zone);
  }

  remove(clock: WallClock): void {
    if (!this.subscribers.delete(clock) || this.subscribers.size > 0) return;
    this.stop();
  }

  private start(): void {
    this.zone = GLib.TimeZone.new_local();
    this.settingsId = this.settings.connect('changed', (_settings, key) => {
      if (FORMAT_KEYS.has(key)) this.tick();
    });
    this.zoneMonitor = Gio.File.new_for_path('/etc/localtime').monitor_file(Gio.FileMonitorFlags.NONE, null);
    this.zoneId = this.zoneMonitor.connect('changed', () => {
      this.zone = GLib.TimeZone.new_local();
      this.tick();
    });
    this.timeChange = Shell.time_change_source_new();
    this.timeChange.set_callback(() => {
      this.tick();
      return GLib.SOURCE_CONTINUE;
    });
    this.timeChange.attach(null);
    this.schedule(GLib.DateTime.new_now(this.zone));
  }

  private stop(): void {
    if (this.timer) GLib.source_remove(this.timer);
    this.timer = 0;
    if (this.settingsId) this.settings.disconnect(this.settingsId);
    this.settingsId = 0;
    if (this.zoneMonitor && this.zoneId) this.zoneMonitor.disconnect(this.zoneId);
    this.zoneId = 0;
    this.zoneMonitor?.cancel();
    this.zoneMonitor = null;
    this.timeChange?.destroy();
    this.timeChange = null;
  }

  private schedule(now: GLib.DateTime): void {
    if (this.timer) GLib.source_remove(this.timer);
    const elapsed = Math.floor(now.get_microsecond() / 1000) + (this.showSeconds ? 0 : now.get_second() * 1000);
    const period = this.showSeconds ? 1000 : 60000;
    this.timer = GLib.timeout_add(GLib.PRIORITY_HIGH, period - elapsed, () => {
      this.timer = 0;
      this.tick();
      return GLib.SOURCE_REMOVE;
    });
  }

  private tick(): void {
    const now = GLib.DateTime.new_now(this.zone);
    this.schedule(now);
    for (const clock of [...this.subscribers]) clock.notify(now);
  }
}

let shared: ClockHub | null = null;

function hub(): ClockHub {
  return shared ??= new ClockHub();
}

export class WallClock {
  private readonly source = hub();

  constructor(private readonly onTick: (now: GLib.DateTime, clock: WallClock) => void) {
    this.onTick(this.source.add(this), this);
  }

  get settings(): Gio.Settings {
    return this.source.settings;
  }

  get showSeconds(): boolean {
    return this.source.showSeconds;
  }

  get twelveHour(): boolean {
    return this.source.twelveHour;
  }

  notify(now: GLib.DateTime): void {
    this.onTick(now, this);
  }

  destroy(): void {
    this.source.remove(this);
  }
}
