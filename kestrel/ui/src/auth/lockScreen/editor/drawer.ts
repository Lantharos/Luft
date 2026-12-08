import Clutter from 'gi://Clutter';
import St from 'gi://St';

import { styleSurface } from '../../../appearance/glass/kestrelGlass.js';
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

export class EditorDrawer {
  readonly actor = new St.BoxLayout({ name: 'kestrel-lock-drawer', orientation: Clutter.Orientation.VERTICAL, style_class: 'kestrel-lock-drawer', reactive: true });
  private readonly host = new St.Bin({ x_expand: true, visible: false });
  private readonly tabs: Segments<Tab>;
  private readonly pages = new Map<Tab, EditorPage>();
  private shown: Tab | null = null;

  constructor(private readonly look: () => LockLook, private readonly page: (tab: Tab) => EditorPage) {
    styleSurface(this.actor, 22);
    this.tabs = new Segments<Tab>(TABS.map(tab => ({ value: tab, label: t(TAB_NAMES[tab]) })), tab => this.toggle(tab));
    this.actor.add_child(this.host);
    this.actor.add_child(this.tabs.actor);
    this.tabs.sync(null);
  }

  get open(): boolean {
    return this.shown !== null;
  }

  toggle(tab: Tab): void {
    this.shown = this.shown === tab ? null : tab;
    this.tabs.sync(this.shown);
    this.host.visible = this.shown !== null;
    if (!this.shown) return;
    let page = this.pages.get(this.shown);
    if (!page) {
      page = this.page(this.shown);
      this.pages.set(this.shown, page);
    }
    this.host.set_child(null);
    page.sync(this.look());
    page.actor.opacity = 0;
    this.host.set_child(page.actor);
    animateActor(page.actor, { opacity: 255, duration: Duration.quick, curve: Curve.decelerate });
  }

  sync(look: LockLook): void {
    if (this.shown) this.pages.get(this.shown)!.sync(look);
  }

  destroy(): void {
    this.host.set_child(null);
    for (const page of this.pages.values()) page.destroy();
    this.actor.destroy();
  }
}
