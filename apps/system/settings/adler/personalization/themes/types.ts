export type Snapshot = {
  settings: { [key in string]: { [key in string]: Value } };
  applied: string | null;
};

export type Theme = {
  id: string;
  name: string;
  user: boolean;
  settings: { [key in string]: { [key in string]: Value } };
  wallpaper: string | null;
  wallpaperAccent: string | null;
};

export type Themes = {
  themes: Theme[];
  applied: string | null;
  keys: { [key in string]: string[] };
  shuffled: { [key in string]: string[] };
};

export type Value = null | boolean | number | string | Value[] | { [key in string]: Value };
