import Clutter from 'gi://Clutter';

import { Segments } from '../../auth/lockScreen/editor/pages/tiles.js';
import { t } from '../../shared/i18n/index.js';
import { KESTREL, settingsOf } from './look/settings.js';
import { separator, tool } from './toolbar.js';

const STYLES = { bar: 'customise-taskbar-bar', separate: 'customise-taskbar-separate', floating: 'customise-taskbar-floating' } as const;
const LOOKS = { glass: 'customise-taskbar-glass', solid: 'customise-taskbar-solid', transparent: 'customise-taskbar-transparent', accent: 'customise-taskbar-accent' } as const;

type Style = keyof typeof STYLES;
type Look = keyof typeof LOOKS;
const segmentsOf = <Value extends string>(labels: Record<Value, string>) =>
  (Object.entries(labels) as [Value, string][]).map(([value, label]) => ({ value, label: t(label) }));

/** How the taskbar is shaped and how it looks, changed live as they're picked. */
export class TaskbarOptions {
  readonly tools: Clutter.Actor[];
  private readonly settings = settingsOf(KESTREL);
  private readonly styles = new Segments(segmentsOf(STYLES),
    style => this.settings.set_string('taskbar-style', style));
  private readonly looks = new Segments(segmentsOf(LOOKS),
    look => this.settings.set_string('taskbar-look', look));

  constructor(arrange: () => void) {
    for (const segments of [this.styles, this.looks]) segments.actor.y_align = Clutter.ActorAlign.CENTER;
    this.tools = [this.styles.actor, this.looks.actor, separator(), tool(t('customise-taskbar-arrange'), arrange)];
    this.sync();
  }

  sync(): void {
    this.styles.sync(this.settings.get_string('taskbar-style') as Style);
    this.looks.sync(this.settings.get_string('taskbar-look') as Look);
  }
}
