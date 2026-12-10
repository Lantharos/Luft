export const BACKGROUND_SCHEMA = 'org.gnome.desktop.background';
export const BACKGROUND_STYLE_KEY = 'picture-options';
export const PICTURE_URI_KEY = 'picture-uri';
export const PICTURE_URI_DARK_KEY = 'picture-uri-dark';

export const INTERFACE_SCHEMA = 'org.gnome.desktop.interface';
export const COLOR_SCHEME_KEY = 'color-scheme';

export const KESTREL_SCHEMA = 'com.lantharos.kestrel';
export const FOCUS_KEY = 'wallpaper-focus';
export const FOCUS_DARK_KEY = 'wallpaper-focus-dark';

/** The keys that say which picture a focus key belongs to: the picture itself, or the live wallpaper whose still it shows. */
export const PICTURE_OF_FOCUS: Record<string, { picture: string; live: string }> = {
  [FOCUS_KEY]: { picture: PICTURE_URI_KEY, live: 'live-wallpaper' },
  [FOCUS_DARK_KEY]: { picture: PICTURE_URI_DARK_KEY, live: 'live-wallpaper-dark' },
};
