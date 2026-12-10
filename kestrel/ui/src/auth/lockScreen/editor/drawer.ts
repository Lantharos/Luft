import Clutter from 'gi://Clutter';
import St from 'gi://St';

import { t } from '../../../shared/i18n/index.js';
import { animateActor, Curve, Duration } from '../../../shared/motion/motion.js';
import type { LockLook } from '../look/look.js';
import { Segments } from './pages/tiles.js';

export const TABS = ['clock', 'glass', 'picture', 'widgets'] as const;
export type Tab = (typeof TABS)[number];
const TAB_NAMES: Record<Tab, string> = { clock: 'lock-editor-clock', glass: 'lock-editor-glass', picture: 'lock-editor-picture', widgets: 'lock-editor-widgets' };

export interface EditorPage {
  readonly actor: Clutter.Actor;
  sync(look: LockLook): void;
  destroy(): void;
}

/** The lock screen's tabs, and the page of the one that's open, for the customising toolbar to show. */
export class EditorDrawer {
  readonly page = new St.Bin({ name: 'kestrel-lock-drawer', style_class: 'kestrel-lock-drawer', x_expand: true });
  private readonly tabs: Segments<Tab>;
  private readonly pages = new Map<Tab, EditorPage>();
  private shown: Tab | null = null;

  constructor(private readonly look: () => LockLook, private readonly pageOf: (tab: Tab) => EditorPage, private readonly changed: () => void) {
    this.tabs = new Segments<Tab>(TABS.map(tab => ({ value: tab, label: t(TAB_NAMES[tab]) })), tab => this.toggle(tab));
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

  show(tab: Tab): void {
    if (this.shown !== tab) this.toggle(tab);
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
