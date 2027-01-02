export type Focus = [number, number];

export type Library = {
  system: WallpaperGroup[];
  folder: string;
  wallpapers: Wallpaper[];
  groups: WallpaperGroup[];
};

export type Wallpaper = {
  path: string;
  name: string;
  live: boolean;
};

export type WallpaperGroup = {
  name: string;
  path: string;
  wallpapers: Wallpaper[];
};
