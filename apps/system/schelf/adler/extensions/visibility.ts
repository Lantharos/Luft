import type {
  Extension,
  ExtensionSetting,
  ExtensionSettingValue,
  PageItem,
  PageSection,
} from "../../../settings/adler/shared/types";

function met({ when, whenMin, whenMax }: ExtensionSetting, value: ExtensionSettingValue): boolean {
  if (when.length)
    return when.some((wanted) => (Array.isArray(value) ? value.includes(String(wanted)) : value === wanted));
  if (whenMin === null && whenMax === null) return value === true;
  return typeof value === "number" && value >= (whenMin ?? value) && value <= (whenMax ?? value);
}

export function shown(extension: Extension, setting: ExtensionSetting): boolean {
  if (!setting.depends) return true;
  const parent = extension.settings.find((other) => other.key === setting.depends);
  return !!parent && met(setting, parent.value) && shown(extension, parent);
}

export function shownSections(extension: Extension, sections: PageSection[]): PageSection[] {
  return sections.filter((section) => section.items.some((item) => showing(extension, item)));
}

export function showing(extension: Extension, item: PageItem): boolean {
  if (item.type === "group") return item.items.some((inner) => showing(extension, inner));
  if (item.type === "page")
    return item.sections.some((section) => section.items.some((inner) => showing(extension, inner)));
  if (item.type !== "setting") return true;
  const declared = extension.settings.find((setting) => setting.key === item.key);
  return !!declared && shown(extension, declared);
}

export type Subpage = Extract<PageItem, { type: "page" }>;

export const subpageOf = (sections: PageSection[], key: string): Subpage | null =>
  sections
    .flatMap((section) => section.items)
    .find((item): item is Subpage => item.type === "page" && item.key === key) ?? null;

export const holds = (items: PageItem[], key: string): boolean =>
  items.some(
    (item) => (item.type === "setting" && item.key === key) || (item.type === "group" && holds(item.items, key)),
  );

export const holdsAnywhere = (sections: PageSection[], key: string): boolean =>
  sections.some(
    (section) =>
      holds(section.items, key) ||
      section.items.some((item) => item.type === "page" && holdsAnywhere(item.sections, key)),
  );

const APPEARANCE_PAGES = ["appearance", "taskbar"];

export const forAppearance = (setting: ExtensionSetting) =>
  setting.page !== null && APPEARANCE_PAGES.includes(setting.page);

export function leftForAppearance(extension: Extension, sections: PageSection[]): ExtensionSetting[] {
  return extension.settings.filter(
    (setting) =>
      forAppearance(setting) && !setting.hidden && shown(extension, setting) && !holdsAnywhere(sections, setting.key),
  );
}
