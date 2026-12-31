export type Extension = {
  id: string;
  name: string;
  description: string;
  version: string;
  path: string;
  /**
   *  Where it comes from: `store`, `store-sandboxed`, `copy`, `development`,
   *  `folder` or `own`.
   */
  origin: string;
  /** Copies of it elsewhere that are left alone. */
  ignored: string[];
  /** The oldest version of Luft it runs on. */
  luft: string;
  enabled: boolean;
  state: string;
  problem: string;
  permissions: string[];
  network: string[];
  listen: number[];
  settings: ExtensionSetting[];
  shortcuts: ExtensionShortcut[];
  page: boolean;
};

export type ExtensionChoice = {
  value: string;
  label: string;
};

export type ExtensionSetting = {
  key: string;
  kind: string;
  label: string;
  description: string;
  value: ExtensionSettingValue;
  depends: string | null;
  hidden: boolean;
  when: ExtensionSettingValue[];
  whenMin: number | null;
  whenMax: number | null;
  options: ExtensionChoice[];
  swatches: ExtensionChoice[];
  min: number | null;
  max: number | null;
  step: number | null;
  unit: string | null;
  page: string | null;
  images: string[];
};

export type ExtensionSettingValue = boolean | number | string | string[];

export type ExtensionShortcut = {
  key: string;
  label: string;
  accelerators: string[];
  default: string;
  changed: boolean;
};

export type PageAction = {
  label: string;
  danger: boolean;
  action: string;
};

export type PageItem =
  | { type: "setting"; key: string }
  | { type: "text"; text: string }
  | { type: "row"; title: string; description: string | null; value: string | null; action: string | null }
  | { type: "switch"; title: string; description: string | null; checked: boolean; action: string }
  | { type: "choice"; title: string; description: string | null; value: string; options: PageOption[]; action: string }
  | {
      type: "slider";
      title: string;
      description: string | null;
      value: number;
      min: number;
      max: number;
      step: number | null;
      unit: string | null;
      action: string;
    }
  | { type: "button"; title: string; description: string | null; label: string; danger: boolean; action: string }
  | {
      type: "entry";
      title: string;
      description: string | null;
      value: string;
      placeholder: string | null;
      action: string;
    }
  | { type: "preview"; image: string; description: string }
  | {
      type: "sprite";
      title: string;
      description: string | null;
      image: string;
      cell: number;
      columns: number;
      frames: number[];
      rate: number;
      checked: boolean | null;
      action: string | null;
      actions: PageAction[];
    }
  | { type: "list"; empty: string | null; items: PageListItem[] }
  | { type: "taskbar-place"; element: string }
  | { type: "group"; title: string; description: string | null; value: string | null; items: PageItem[] }
  | { type: "page"; key: string; title: string; value: string | null; sections: PageSection[] };

export type PageListItem = {
  title: string;
  description: string | null;
  image: string | null;
  actions: PageAction[];
};

export type PageOption = {
  value: string;
  label: string;
  image: string | null;
};

export type PageSection = {
  title: string | null;
  description: string | null;
  items: PageItem[];
};
