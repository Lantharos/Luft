import Gio from 'gi://Gio';
import GLib from 'gi://GLib';
import { followCorners } from './corners.js';
import { followTaskbarSize } from '../desktop/panel/preferences/taskbarSize.js';
import { setSolidSurfaces } from './glass/kestrelGlass.js';
import { castScale } from './glass/cast.js';
import { GlassStyles, nikoGlass } from './glass/styles.js';

import { accentColor, fromHex, isNeutral, lightnessOf, namedAccent, NEUTRAL, seedFromColor, toHex, wallpaperSeeds, type Rgb, type Seed } from './color.js';
import { appearanceCss, appearanceJson, type Appearance } from './exports.js';
import { userFile, writeText } from './files.js';
import { buildPalette, type Colors, type Palette } from './palette.js';
import { isDark, watchScheme } from '../shared/display/scheme.js';
import { appIcons } from './icons/appIcons.js';
import { GlyphFiles } from './icons/glyphFiles.js';
import { AccentStylesheet } from './stylesheet.js';
import { AppThemes } from './themes/appThemes.js';
import { taskbarLooks } from '../desktop/panel/ink/taskbarLooks.js';
import { taskbarStylesheet } from '../desktop/panel/ink/taskbarStylesheet.js';
import { titleBarStylesheet } from '../desktop/windows/titleBars/titleBarStylesheet.js';
import { taskbarScheme } from '../desktop/panel/ink/taskbarScheme.js';
import { wallpaperFloor } from '../desktop/wallpaper/floor.js';
import { refuseSandboxed } from '../shared/dbus/sandbox.js';

const APPEARANCE_INTERFACE = `<node>
  <interface name="com.lantharos.Kestrel.Appearance">
    <property name="AccentColor" type="s" access="read"/>
    <property name="WallpaperAccentColor" type="s" access="read"/>
    <property name="PureBlack" type="b" access="read"/>
    <property name="LightColors" type="a{ss}" access="read"/>
    <property name="DarkColors" type="a{ss}" access="read"/>
    <property name="LightTerminalColors" type="a{ss}" access="read"/>
    <property name="DarkTerminalColors" type="a{ss}" access="read"/>
    <property name="AppIcons" type="a{ss}" access="read"/>
    <property name="Taskbar" type="s" access="read"/>
    <method name="Customise"><arg type="s" name="part" direction="in"/></method>
    <method name="ImportTheme"><arg type="s" name="uri" direction="in"/></method>
  </interface>
</node>`;

const PROPERTIES: [string, string][] = [
  ['AccentColor', 's'], ['WallpaperAccentColor', 's'], ['PureBlack', 'b'], ['LightColors', 'a{ss}'], ['DarkColors', 'a{ss}'],
  ['LightTerminalColors', 'a{ss}'], ['DarkTerminalColors', 'a{ss}'], ['AppIcons', 'a{ss}'], ['Taskbar', 's'],
];
const PERSIST_DELAY = 400;
const WALLPAPER_COLORS = 4;
const BRIGHT_WALLPAPER = 0.62;
const CUSTOM_COLOR = /^#[0-9a-f]{6}$/i;
const PLATED_STYLES = ['tinted', 'clear', 'monochrome'] as const;
const PLATE_PARTS = ['plate', 'ink', 'shade', 'rim'] as const;

/** Opening Customise for whoever asks over the bus, such as Settings. */
export interface CustomiseRequests {
  open(part: string): void;
  importTheme(file: Gio.File): void;
}

const NO_REQUESTS: CustomiseRequests = { open: () => {}, importTheme: () => {} };

export class AppearanceService {
  private readonly stylesheet = new AccentStylesheet('accent', (seed, palette, variant) =>
    taskbarStylesheet(seed, palette, variant, this.PureBlack, nikoGlass(palette[variant].colors.surface, variant, this.wallpaperCast)) +
    titleBarStylesheet(palette, variant));
  private readonly configDirectory = GLib.build_filenamev([GLib.get_user_config_dir(), 'kestrel']);
  private readonly interfaceSettings = new Gio.Settings({ schema_id: 'org.gnome.desktop.interface' });
  private readonly settings = new Gio.Settings({ schema_id: 'com.lantharos.kestrel' });
  private readonly dbus = Gio.DBusExportedObject.wrapJSObject(APPEARANCE_INTERFACE, this);
  private readonly nameId: number;
  private readonly signalIds: [Gio.Settings, number][];
  private readonly themes = new AppThemes();
  private readonly glyphFiles = new GlyphFiles();
  private readonly unwatchIcons = appIcons.watch(() => {
    this.emitChanged('AppIcons');
    if (this.paintTaskbar()) this.emitChanged('Taskbar');
  });
  private readonly unwatchScheme = watchScheme(() => this.update());
  private readonly unwatchCorners = followCorners(this.settings);
  private readonly unwatchTaskbarSize = followTaskbarSize(this.settings);
  private readonly glass = new GlassStyles();
  private readonly glassSettings = new Gio.Settings({ schema_id: 'com.lantharos.kestrel.glass' });
  private wallpaperSeed: Seed | null = null;
  private wallpaperSeeds: Seed[] = [];
  private bright = false;
  private wallpaperCast = 1;
  private appearance: Appearance | null = null;
  private taskbar = '{}';
  private published = '';
  private lastWallpaperAccent = '';
  private persistId = 0;
  private writing = Promise.resolve();
  private readonly accentListeners = new Set<() => void>();
  private readonly paletteListeners = new Set<() => void>();

  constructor(private readonly changed: (color: Rgb) => void, private readonly requests: CustomiseRequests = NO_REQUESTS) {
    this.dbus.export(Gio.DBus.session, '/com/lantharos/Kestrel/Appearance');
    this.nameId = Gio.bus_own_name_on_connection(Gio.DBus.session, 'com.lantharos.Kestrel', Gio.BusNameOwnerFlags.NONE, null, null);
    this.signalIds = [
      [this.interfaceSettings, this.interfaceSettings.connect('changed::color-scheme', () => this.update())],
      [this.settings, this.settings.connect('changed::pure-black', () => this.update())],
      [this.settings, this.settings.connect('changed::accent', () => this.update())],
      [this.settings, this.settings.connect('changed::accent-color', () => this.update())],
      [this.settings, this.settings.connect('changed::theme-apps', () => this.schedulePersist())],
      [this.glassSettings, this.glassSettings.connect('changed::taskbar', () => this.update())],
    ];
    setSolidSurfaces(this.PureBlack && isDark());
  }

  private get palette(): Palette | null {
    return this.appearance?.palette ?? null;
  }

  get AccentColor(): string { return this.appearance?.accentColor ?? ''; }
  get WallpaperAccentColor(): string { return this.wallpaperSeed ? toHex(accentColor(this.wallpaperSeed)) : ''; }
  /** Whether today's wallpaper calls for light or dark, and its accent, if it has a colour to give. */
  get wallpaperLook(): { bright: boolean; accent: string | null } {
    return { bright: this.bright, accent: this.wallpaperSeed && !isNeutral(this.wallpaperSeed) ? toHex(accentColor(this.wallpaperSeed)) : null };
  }
  get wallpaperColors(): string[] { return this.wallpaperSeeds.map(seed => toHex(accentColor(seed))); }
  /** The colours of each style as they'd look with today's accent, to draw small previews of them. */
  styleColors(): { light: Colors; dark: Colors; black: Colors } | null {
    const seed = this.seed;
    if (!seed) return null;
    const [{ light, dark }, black] = [buildPalette(seed, false), buildPalette(seed, true).dark];
    return { light: light.colors, dark: dark.colors, black: black.colors };
  }

  get PureBlack(): boolean { return this.settings.get_boolean('pure-black'); }
  get LightColors(): Record<string, string> { return this.palette?.light.colors ?? {}; }
  get DarkColors(): Record<string, string> { return this.palette?.dark.colors ?? {}; }
  get LightTerminalColors(): Record<string, string> { return this.palette?.light.terminal ?? {}; }
  get DarkTerminalColors(): Record<string, string> { return this.palette?.dark.terminal ?? {}; }
  get AppIcons(): Record<string, string> {
    const icons: Record<string, string> = { style: appIcons.style, glyphs: this.glyphFiles.directory };
    for (const style of PLATED_STYLES) {
      const paint = appIcons.paints?.[style];
      if (paint) for (const part of PLATE_PARTS) icons[`${style}-${part}`] = String(paint[part]);
    }
    return icons;
  }

  get Taskbar(): string { return this.taskbar; }

  CustomiseAsync([part]: [string], invocation: Gio.DBusMethodInvocation): void {
    void refuseSandboxed(invocation, 'customise the desktop').then(refused => {
      if (refused) return;
      this.requests.open(part);
      invocation.return_value(null);
    });
  }

  ImportThemeAsync([uri]: [string], invocation: Gio.DBusMethodInvocation): void {
    void refuseSandboxed(invocation, 'import a theme').then(refused => {
      if (refused) return;
      this.requests.importTheme(Gio.File.new_for_uri(uri));
      invocation.return_value(null);
    });
  }

  apply(samples: Rgb[]): void {
    this.wallpaperCast = castScale(samples);
    this.wallpaperSeeds = wallpaperSeeds(samples, WALLPAPER_COLORS);
    this.wallpaperSeed = this.wallpaperSeeds[0] ?? NEUTRAL;
    this.bright = samples.length > 0 && samples.reduce((sum, sample) => sum + lightnessOf(sample), 0) / samples.length > BRIGHT_WALLPAPER;
    this.update();
  }

  watchAccent(changed: () => void): () => void {
    this.accentListeners.add(changed);
    return () => this.accentListeners.delete(changed);
  }

  watchPalette(changed: () => void): () => void {
    this.paletteListeners.add(changed);
    return () => this.paletteListeners.delete(changed);
  }

  repaintTaskbar(): void {
    this.update();
  }

  private emitChanged(name: string): void {
    const [, signature] = PROPERTIES.find(([property]) => property === name)!;
    this.dbus.emit_property_changed(name, new GLib.Variant(signature, this[name as keyof this]));
  }

  private get customSeed(): Seed | null {
    const color = this.settings.get_string('accent-color');
    return CUSTOM_COLOR.test(color) ? seedFromColor(fromHex(color)) : null;
  }

  private get seed(): Seed | null {
    switch (this.settings.get_string('accent')) {
      case 'white':
        return NEUTRAL;
      case 'custom':
        return this.customSeed ?? this.wallpaperSeed;
      default:
        return this.wallpaperSeed;
    }
  }

  private paintTaskbar(): boolean {
    const seed = this.seed;
    if (!seed || !this.palette) return false;
    const taskbar = JSON.stringify(taskbarLooks(seed, this.palette, isDark() ? 'dark' : 'light', this.PureBlack, appIcons.gustPaint));
    if (taskbar === this.taskbar) return false;
    this.taskbar = taskbar;
    return true;
  }

  private update(): void {
    setSolidSurfaces(this.PureBlack && isDark());
    const seed = this.seed;
    if (!seed) return;
    const accent = accentColor(seed);
    const previousAccent = this.AccentColor;
    const previousWallpaperAccent = this.lastWallpaperAccent;
    this.lastWallpaperAccent = this.WallpaperAccentColor;
    this.appearance = {
      accentColor: toHex(accent),
      accentName: namedAccent(seed),
      dark: this.interfaceSettings.get_string('color-scheme') === 'prefer-dark',
      pureBlack: this.PureBlack,
      palette: buildPalette(seed, this.PureBlack),
    };
    const style = isDark() ? 'dark' : 'light';
    this.glass.setSurface(this.appearance.palette[style].colors.surface, style, this.wallpaperCast);
    appIcons.setAccent(seed, isDark(), taskbarScheme(style, this.PureBlack && isDark(), wallpaperFloor) === 'dark');
    this.stylesheet.apply(seed, this.appearance.palette);
    this.paintTaskbar();
    const published = JSON.stringify([this.appearance, this.wallpaperColors, this.taskbar]);
    if (published === this.published) return;
    this.published = published;
    if (this.appearance.accentColor !== previousAccent) {
      this.interfaceSettings.set_string('accent-color', this.appearance.accentName);
      this.changed(accent);
    }
    if (this.appearance.accentColor !== previousAccent || this.WallpaperAccentColor !== previousWallpaperAccent)
      for (const listener of [...this.accentListeners]) listener();
    for (const [name] of PROPERTIES) this.emitChanged(name);
    for (const listener of [...this.paletteListeners]) listener();
    this.schedulePersist();
  }

  private schedulePersist(): void {
    if (this.persistId) GLib.source_remove(this.persistId);
    this.persistId = GLib.timeout_add(GLib.PRIORITY_DEFAULT, PERSIST_DELAY, () => {
      this.persistId = 0;
      const appearance = this.appearance;
      this.writing = this.writing.then(() => this.persist(appearance)).catch(error => console.error('Kestrel could not save appearance colors', error));
      return GLib.SOURCE_REMOVE;
    });
  }

  private async persist(appearance: Appearance | null): Promise<void> {
    if (!appearance) return;
    await Promise.all([
      writeText(userFile(this.configDirectory, 'appearance.json'), appearanceJson(appearance)),
      writeText(userFile(this.configDirectory, 'appearance.css'), appearanceCss(appearance)),
      this.settings.get_boolean('theme-apps') ? this.themes.apply(appearance.palette, appearance.dark) : this.themes.remove(),
    ]);
  }

  destroy(): void {
    if (this.persistId) GLib.source_remove(this.persistId);
    for (const [settings, id] of this.signalIds) settings.disconnect(id);
    this.glyphFiles.destroy();
    this.unwatchIcons();
    this.unwatchScheme();
    this.unwatchCorners();
    this.unwatchTaskbarSize();
    this.glass.destroy();
    Gio.bus_unown_name(this.nameId);
    this.dbus.unexport();
    this.stylesheet.unload();
  }
}
