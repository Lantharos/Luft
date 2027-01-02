import * as app from "../commands";

const groups = {
  datetime: app.datetimeSettings,
  drives: app.drivesSettings,
  locale: app.localeSettings,
  sources: app.sourcesSettings,
  dictation: app.dictationSettings,
  copilot: app.copilotSettings,
  media: app.mediaSettings,
  pen: app.penSettings,
  luft: app.luftSettings,
  interface: app.interfaceSettings,
  background: app.backgroundSettings,
  desktop: app.desktopSettings,
  glass: app.glassSettings,
  loudness: app.loudnessSettings,
  sounds: app.soundsSettings,
  mouse: app.mouseSettings,
  touchpad: app.touchpadSettings,
  keyboard: app.keyboardSettings,
  typing: app.typingSettings,
  seeing: app.seeingSettings,
  access: app.accessSettings,
  privacy: app.privacySettings,
  location: app.locationSettings,
  screensaver: app.screensaverSettings,
  magnifier: app.magnifierSettings,
  pointing: app.pointingSettings,
  wm: app.wmSettings,
  notifications: app.notificationsSettings,
  session: app.sessionSettings,
  post: app.postSettings,
  housekeeping: app.housekeepingSettings,
  power: app.powerSettings,
  night: app.nightSettings,
  proxy: app.proxySettings,
  http: app.httpSettings,
  https: app.httpsSettings,
  socks: app.socksSettings,
  left: app.leftSettings,
  bottom: app.bottomSettings,
  top: app.topSettings,
  right: app.rightSettings,
};

type Groups = { [Group in keyof typeof groups]: ReturnType<(typeof groups)[Group]> };
type Join<Group extends keyof Groups> = `${Group}.${Extract<keyof Groups[Group], string>}`;

/** A setting, named by its group and key. */
export type Setting = { [Group in keyof Groups]: Join<Group> }[keyof Groups];

export type SettingValue<Name extends Setting> = Name extends `${infer Group extends keyof Groups}.${infer Key}`
  ? Key extends keyof Groups[Group]
    ? Groups[Group][Key]
    : never
  : never;

/** The settings that hold a kind of value. */
export type SettingOf<Value> = { [Name in Setting]: SettingValue<Name> extends Value ? Name : never }[Setting];

export type Settings = { [Name in Setting]: SettingValue<Name> };

export function read<Name extends Setting>(name: Name): SettingValue<Name> {
  const [group, key] = name.split(".") as [keyof Groups, never];
  return groups[group]()[key];
}

export const change = (values: Partial<Settings>) => void app.change(values);

export const set = <Name extends Setting>(name: Name, value: SettingValue<Name>) =>
  change({ [name]: value } as Partial<Settings>);
