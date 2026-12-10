import type { WidgetKind } from '../core/types.js';
import { countdown } from '../kinds/plans/countdown.js';
import { monthCalendar } from '../kinds/plans/monthCalendar.js';
import { upNext } from '../kinds/plans/upNext.js';
import { photo, photoStack } from '../kinds/photos/photo.js';
import { moonPhase } from '../kinds/sky/moon.js';
import { weather } from '../kinds/sky/weather.js';
import { quickNote, stickyNote } from '../kinds/notes/sticky.js';
import { batteryWidget } from '../kinds/system/battery.js';
import { network } from '../kinds/network/network.js';
import { storage } from '../kinds/storage/storage.js';
import { analogClock } from '../kinds/time/analogClock.js';
import { digitalClock } from '../kinds/time/digitalClock.js';
import { sunArc } from '../kinds/time/sunArc.js';
import { worldClocks } from '../kinds/time/worldClocks.js';

const BUILT_IN: readonly WidgetKind[] = [
  digitalClock, analogClock, worldClocks, sunArc,
  monthCalendar, upNext, countdown,
  weather, moonPhase,
  photo, photoStack,
  batteryWidget, storage, network,
  stickyNote, quickNote,
];

/** Every kind of widget there is: Kestrel's own, then those of the extensions that are on. */
export class WidgetCatalog {
  private readonly added = new Map<string, WidgetKind>();
  private readonly listeners = new Set<() => void>();

  get all(): WidgetKind[] {
    return [...BUILT_IN, ...this.added.values()];
  }

  /** The kinds a lock screen may show. */
  get forLockScreen(): WidgetKind[] {
    return this.all.filter(kind => kind.lockScreen);
  }

  find(id: string): WidgetKind | null {
    return BUILT_IN.find(kind => kind.id === id) ?? this.added.get(id) ?? null;
  }

  add(kind: WidgetKind): () => void {
    this.added.set(kind.id, kind);
    this.changed();
    return () => {
      if (this.added.get(kind.id) !== kind) return;
      this.added.delete(kind.id);
      this.changed();
    };
  }

  watch(changed: () => void): () => void {
    this.listeners.add(changed);
    return () => this.listeners.delete(changed);
  }

  private changed(): void {
    for (const listener of [...this.listeners]) listener();
  }
}

export const widgetCatalog = new WidgetCatalog();
