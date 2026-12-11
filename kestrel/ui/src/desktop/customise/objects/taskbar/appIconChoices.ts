import Clutter from 'gi://Clutter';
import Shell from 'gi://Shell';
import St from 'gi://St';

import { appIcons } from '../../../../appearance/icons/appIcons.js';
import type { IconStyle } from '../../../../appearance/icons/paint.js';
import { choice } from '../../../../auth/lockScreen/editor/pages/tiles.js';
import { t } from '../../../../shared/i18n/index.js';
import { fill, swatch } from '../../colour/accents.js';
import { KESTREL, settingsOf } from '../../look/settings.js';
import { SwitchRow } from '../../rows.js';

const STYLES: IconStyle[] = ['default', 'tinted', 'clear', 'monochrome'];
const STYLE_NAMES: Record<IconStyle, string> = {
  default: 'customise-icons-default', tinted: 'customise-icons-tinted', clear: 'customise-icons-clear', monochrome: 'customise-icons-monochrome',
};
const TINTS: [string, string][] = [
  ['#3584e4', 'customise-tint-blue'], ['#2190a4', 'customise-tint-teal'], ['#3a944a', 'customise-tint-green'], ['#c88800', 'customise-tint-yellow'],
  ['#ed5b00', 'customise-tint-orange'], ['#e62d42', 'customise-tint-red'], ['#d56199', 'customise-tint-pink'], ['#9141ac', 'customise-tint-purple'],
  ['#6f8396', 'customise-tint-slate'],
];
const SAMPLES = 3;
const SAMPLE_SIZE = 18;

function sampleApps(): Shell.App[] {
  const apps = Shell.AppSystem.get_default();
  const favorites = settingsOf(KESTREL).get_strv('favorite-apps').map(id => apps.lookup_app(id)).filter(app => app !== null);
  return favorites.slice(0, SAMPLES);
}

/** How app icons are drawn, the colour tinted icons take, and whether other apps take on Luft's colours too. */
export class AppIconChoices {
  readonly actor = new St.BoxLayout({ style_class: 'kestrel-customise-options', orientation: Clutter.Orientation.VERTICAL });
  private readonly settings = settingsOf(KESTREL);
  private readonly styles = new Map<IconStyle, [St.Button, St.BoxLayout]>();
  private readonly tints = new St.BoxLayout({ style_class: 'kestrel-customise-swatches' });
  private readonly tintButtons = new Map<string, St.Button>();
  private readonly accentTint = new St.Bin();
  private readonly matchApps = new SwitchRow(t('customise-match-apps'), () => this.settings.get_boolean('theme-apps'), on => this.settings.set_boolean('theme-apps', on));

  constructor(private readonly accent: () => string) {
    const row = new St.BoxLayout({ style_class: 'kestrel-customise-choices' });
    for (const style of STYLES) {
      const icons = new St.BoxLayout({ style_class: 'kestrel-customise-icon-sample' });
      const button = choice(icons);
      button.accessible_name = t(STYLE_NAMES[style]);
      button.connect('clicked', () => this.settings.set_string('app-icon-style', style));
      this.styles.set(style, [button, icons]);
      row.add_child(button);
    }
    const tints: [string, Clutter.Actor, string][] = [['', this.accentTint, t('customise-accent')], ...TINTS.map(([color, name]): [string, Clutter.Actor, string] => [color, fill(color), t(name)])];
    for (const [value, visual, name] of tints) {
      const button = swatch(visual, name, () => this.settings.set_string('app-icon-tint', value));
      this.tintButtons.set(value, button);
      this.tints.add_child(button);
    }
    for (const part of [row, this.tints, this.matchApps.actor]) this.actor.add_child(part);
    const unwatch = appIcons.watch(() => this.drawSamples());
    this.actor.connect('destroy', unwatch);
    this.drawSamples();
  }

  private drawSamples(): void {
    const apps = sampleApps();
    for (const [style, [, icons]] of this.styles) {
      icons.destroy_all_children();
      for (const app of apps) icons.add_child(appIcons.sample(app, style, SAMPLE_SIZE));
    }
  }

  sync(): void {
    const style = this.settings.get_string('app-icon-style');
    for (const [shown, [button]] of this.styles) button.checked = shown === style;
    this.tints.visible = style === 'tinted';
    const tint = this.settings.get_string('app-icon-tint');
    for (const [value, button] of this.tintButtons) button.checked = value === tint;
    this.accentTint.set_child(fill(this.accent()));
    this.matchApps.sync();
  }
}
