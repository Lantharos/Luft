export type CursorTheme = {
  name: string;
  title: string;
  path: string;
  removable: boolean;
};

export type InstallState =
  | { state: "downloading"; received: number; total: number | null }
  | { state: "installing" }
  | { state: "installed"; themes: string[] }
  | { state: "failed"; error: string };

export type Order = "popular" | "rating" | "newest";

export type StoreFile = {
  index: number;
  name: string;
  size: number;
};

export type StoreItem = {
  id: number;
  name: string;
  author: string;
  rating: number;
  downloads: number;
  preview: string | null;
  files: StoreFile[];
};

export type StorePage = {
  items: StoreItem[];
  pages: number;
};
