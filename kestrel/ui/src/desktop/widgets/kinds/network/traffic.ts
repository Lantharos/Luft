import Gio from 'gi://Gio';
import GLib from 'gi://GLib';

import type { Source } from '../../core/live.js';
import { primaryConnection } from './connection.js';
import { usedToday } from './today.js';

Gio._promisify(Gio.File.prototype, 'load_contents_async');

const SAMPLES = 40;
const decoder = new TextDecoder();

export interface Traffic {
  /** Bytes a second, oldest first, one for each sample. */
  down: readonly number[];
  up: readonly number[];
  /** Bytes through the connection today, once known. */
  today: number | null;
}

async function counter(iface: string, name: string): Promise<number | null> {
  try {
    const [contents] = await Gio.File.new_for_path(`/sys/class/net/${iface}/statistics/${name}`).load_contents_async(null);
    return Number(decoder.decode(contents));
  } catch (error) {
    if (!(error instanceof GLib.Error)) throw error;
    return null;
  }
}

/**
 * Reads the connection's byte counters every few seconds while anyone follows it, since the kernel only counts and
 * never says when they changed. Stops as soon as nobody does.
 */
class Sampler {
  private readonly listeners = new Set<() => void>();
  private timer = 0;
  private last: { iface: string; received: number; sent: number; at: number } | null = null;
  traffic: Traffic = { down: [], up: [], today: null };

  constructor(private readonly seconds: number) {}

  watch(changed: () => void): () => void {
    this.listeners.add(changed);
    if (this.listeners.size === 1) this.start();
    return () => {
      this.listeners.delete(changed);
      if (!this.listeners.size) this.stop();
    };
  }

  private start(): void {
    this.traffic = { down: [], up: [], today: null };
    this.last = null;
    void this.sample();
    this.timer = GLib.timeout_add_seconds(GLib.PRIORITY_LOW, this.seconds, () => {
      void this.sample();
      return GLib.SOURCE_CONTINUE;
    });
  }

  private stop(): void {
    GLib.source_remove(this.timer);
    this.timer = 0;
  }

  private async sample(): Promise<void> {
    const iface = primaryConnection()?.iface;
    if (!iface) {
      this.last = null;
      return;
    }
    const [received, sent] = await Promise.all([counter(iface, 'rx_bytes'), counter(iface, 'tx_bytes')]);
    if (received === null || sent === null) {
      this.last = null;
      return;
    }
    const at = GLib.get_monotonic_time();
    const last = this.last?.iface === iface ? this.last : null;
    this.last = { iface, received, sent, at };
    const today = await usedToday(iface, received, sent);
    const { down, up } = this.traffic;
    if (last) {
      const grown = (samples: readonly number[], now: number, before: number) =>
        [...samples, Math.max(0, now - before) * GLib.USEC_PER_SEC / (at - last.at)].slice(-SAMPLES);
      this.traffic = { down: grown(down, received, last.received), up: grown(up, sent, last.sent), today };
    } else {
      this.traffic = { down, up, today };
    }
    this.changed();
  }

  private changed(): void {
    for (const listener of [...this.listeners]) listener();
  }
}

const quick = new Sampler(2);
const slow = new Sampler(10);
let pinned: Traffic | undefined;

const sampler = (saving: boolean) => saving ? slow : quick;

export const trafficNews: Source = (changed, pace) => pinned ? () => {} : sampler(pace.saving).watch(changed);

export const trafficOf = (saving: boolean): Traffic => pinned ?? sampler(saving).traffic;

/** Shows `traffic` instead of what's measured, for screenshots and checks, until it's pinned again with nothing. */
export function pinTraffic(traffic: Traffic | undefined): void {
  pinned = traffic;
}
