export type Category = "system" | "windows" | "tiling" | "workspaces" | "screenshots" | "media";

export type Download = {
  received: number;
  total: number;
  problem: string | null;
};

export type Engine = "parakeet" | "whisper";

export type InputMethod = {
  id: string;
  name: string;
  language: string;
};

export type Language = {
  code: string;
  name: string;
  engine: Engine;
};

export type Layout = {
  id: string;
  name: string;
  custom: boolean;
};

export type Model = {
  id: string;
  engine: Engine;
  name: string;
  licence: string;
  credit: string;
  homepage: string;
  size: number;
  installed: boolean;
  usage: number;
  download: Download | null;
};

export type Overview = {
  models: Model[];
  languages: Language[];
  language: Language;
  engine: Engine;
  /** The engines this computer's processor can run. */
  engines: Engine[];
};

export type Shortcut = {
  schema: string;
  key: string;
  name: string;
  category: Category;
  defaults: string[];
};
