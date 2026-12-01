import Gio from 'gi://Gio';
import GLib from 'gi://GLib';

import { developmentPath } from '../shared/apps/development.js';

const PUBLISHED = '/run/luft/policy/policy.json';

interface Published {
  extensions?: { unreviewed?: boolean };
  'screen-capture'?: { screenshots?: boolean; recording?: boolean };
  settings?: { hidden?: string[] };
  region?: { language?: string | null };
  kiosk?: { account?: string | null; app?: string | null; site?: string | null; 'reset-after'?: number | null };
  'one-app'?: { accounts?: string[]; apps?: string[] };
}

export interface Kiosk {
  account: string;
  app: string | null;
  site: string | null;
  resetAfter: number | null;
}

/** The policy locksmith publishes for the desktop, read again whenever it changes. */
export class Policy {
  private readonly file = Gio.File.new_for_path(developmentPath('KESTREL_POLICY') ?? PUBLISHED);
  private readonly monitor = this.file.monitor_file(Gio.FileMonitorFlags.WATCH_MOVES, null);
  private readonly listeners = new Set<() => void>();
  private published: Published = this.read();

  constructor() {
    this.monitor.connect('changed', () => {
      const published = this.read();
      if (JSON.stringify(published) === JSON.stringify(this.published)) return;
      this.published = published;
      for (const listener of [...this.listeners]) listener();
    });
  }

  get unreviewedExtensions(): boolean {
    return this.published.extensions?.unreviewed ?? true;
  }

  get screenshots(): boolean {
    return this.published['screen-capture']?.screenshots ?? true;
  }

  get recording(): boolean {
    return this.published['screen-capture']?.recording ?? true;
  }

  /** The language every account uses, whatever each chose. */
  get language(): string | null {
    return this.published.region?.language ?? null;
  }

  get hiddenSettings(): readonly string[] {
    return this.published.settings?.hidden ?? [];
  }

  /** The kiosk, once the policy names its account and what it shows. */
  get kiosk(): Kiosk | null {
    const { account, app, site, 'reset-after': resetAfter } = this.published.kiosk ?? {};
    if (!account || !(app || site)) return null;
    return { account, app: app ?? null, site: site ?? null, resetAfter: resetAfter ?? null };
  }

  get oneAppAccounts(): readonly string[] {
    return this.published['one-app']?.accounts ?? [];
  }

  get oneApps(): readonly string[] {
    return this.published['one-app']?.apps ?? [];
  }

  watch(changed: () => void): () => void {
    this.listeners.add(changed);
    return () => this.listeners.delete(changed);
  }

  destroy(): void {
    this.monitor.cancel();
    this.listeners.clear();
  }

  private read(): Published {
    try {
      const [, contents] = this.file.load_contents(null);
      return JSON.parse(new TextDecoder().decode(contents)) as Published;
    } catch (error) {
      if (!(error instanceof GLib.Error && error.matches(Gio.IOErrorEnum, Gio.IOErrorEnum.NOT_FOUND))) console.warn(`Couldn't read the policy: ${error}`);
      return {};
    }
  }
}

let shared: Policy | null = null;

/** The policy the whole desktop follows, read once and kept for as long as Kestrel runs. */
export function organizationPolicy(): Policy {
  shared ??= new Policy();
  return shared;
}
