import GLib from 'gi://GLib';
import Shell from 'gi://Shell';

import type { Source } from './live.js';

class Ticker {
  private readonly listeners = new Set<() => void>();
  private timer = 0;
  private jumps: GLib.Source | null = null;

  constructor(private readonly period: number) {}

  watch(changed: () => void): () => void {
    this.listeners.add(changed);
    if (this.listeners.size === 1) this.start();
    return () => {
      this.listeners.delete(changed);
      if (!this.listeners.size) this.stop();
    };
  }

  private start(): void {
    this.schedule();
    this.jumps = Shell.time_change_source_new();
    this.jumps.set_callback(() => {
      this.tick();
      return GLib.SOURCE_CONTINUE;
    });
    this.jumps.attach(null);
  }

  private stop(): void {
    if (this.timer) GLib.source_remove(this.timer);
    this.timer = 0;
    this.jumps?.destroy();
    this.jumps = null;
  }

  private schedule(): void {
    const now = new Date();
    const into = (now.getTime() - now.getTimezoneOffset() * 60_000) % this.period;
    this.timer = GLib.timeout_add(GLib.PRIORITY_DEFAULT, this.period - into, () => {
      this.timer = 0;
      this.tick();
      return GLib.SOURCE_REMOVE;
    });
  }

  private tick(): void {
    if (this.timer) GLib.source_remove(this.timer);
    this.schedule();
    for (const listener of [...this.listeners]) listener();
  }
}

const minuteTicker = new Ticker(60_000);
const secondTicker = new Ticker(1000);

export const everyMinute: Source = changed => minuteTicker.watch(changed);

/** Every second, unless the computer saves power, when it falls back to every minute. */
export const everySecond: Source = (changed, pace) => (pace.saving ? minuteTicker : secondTicker).watch(changed);

export function every(seconds: number): Source {
  return changed => {
    const timer = GLib.timeout_add_seconds(GLib.PRIORITY_LOW, seconds, () => {
      changed();
      return GLib.SOURCE_CONTINUE;
    });
    return () => GLib.source_remove(timer);
  };
}
