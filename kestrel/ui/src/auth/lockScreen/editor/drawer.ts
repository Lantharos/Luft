import Clutter from 'gi://Clutter';
import St from 'gi://St';

import { t } from '../../../shared/i18n/index.js';
import { animateActor, Curve, Duration } from '../../../shared/motion/motion.js';
import type { LockLook } from '../look/look.js';
import { Segments } from './pages/tiles.js';

export type Tab = 'clock' | 'glass' | 'picture' | 'widgets';
const TAB_NAMES: Partial<Record<Tab, string>> = { clock: 'lock-editor-clock', glass: 'lock-editor-glass', picture: 'lock-editor-picture' };

export interface EditorPage {
  readonly actor: Clutter.Actor;
  sync(look: LockLook): void;
  destroy(): void;
}

/** The lock screen's tabs, and the page that's open, for the customising toolbar to show. The widgets page opens from the widgets themselves. */
export class EditorDrawer {
  readonly page = new St.Bin({ name: 'kestrel-lock-drawer', style_class: 'kestrel-lock-drawer', x_expand: true });
  private readonly tabs: Segments<Tab>;
  private readonly pages = new Map<Tab, EditorPage>();
  private shown: Tab | null = null;

  constructor(private readonly look: () => LockLook, private readonly pageOf: (tab: Tab) => EditorPage, private readonly changed: () => void) {
    this.tabs = new Segments<Tab>(Object.entries(TAB_NAMES).map(([tab, name]) => ({ value: tab as Tab, label: t(name) })), tab => this.toggle(tab));
    this.tabs.actor.y_align = Clutter.ActorAlign.CENTER;
    this.tabs.sync(null);
  }

  get showing(): boolean {
    return this.shown !== null;
  }

  get tabsActor(): Clutter.Actor {
    return this.tabs.actor;
  }

  get open(): Tab | null {
    return this.shown;
  }

  toggle(tab: Tab): void {
    this.shown = this.shown === tab ? null : tab;
    this.tabs.sync(this.shown);
    if (!this.shown) {
      this.changed();
      return;
    }
    let page = this.pages.get(this.shown);
    if (!page) {
      page = this.pageOf(this.shown);
      this.pages.set(this.shown, page);
    }
    this.page.set_child(null);
    page.sync(this.look());
    page.actor.opacity = 0;
    this.page.set_child(page.actor);
    animateActor(page.actor, { opacity: 255, duration: Duration.quick, curve: Curve.decelerate });
    this.changed();
  }

  sync(look: LockLook): void {
    if (this.shown) this.pages.get(this.shown)!.sync(look);
  }

  close(): void {
    if (this.shown) this.toggle(this.shown);
  }

  destroy(): void {
    this.page.set_child(null);
    for (const page of this.pages.values()) page.destroy();
    this.page.destroy();
    this.tabs.actor.destroy();
  }
}
