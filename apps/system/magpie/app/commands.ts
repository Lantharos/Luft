// Written by Adler from the app's Rust code.

import { command, event, topicFromSetup, type MessageValue } from "@lantharos/adler";

/** What the names of everything Magpie opens end in. */
export const openable = () => command<string[]>("openable");

/** The other apps that open this file. */
export const otherApps = (path: string) => command<App[]>("other_apps", { path });

export const openWith = (path: string, with_: string) => command<void>("open_with", { path, with: with_ });

export const showInFolder = (path: string) => command<void>("show_in_folder", { path });

/** Opens the sheet where the person chooses a device or an app to send the file to. */
export const sendFile = (path: string) => command<void>("send_file", { path });

/** Reads a folder, or the one a file is in, and follows it from then on. */
export const readFolder = (path: string) => command<Listing>("read_folder", { path });

/** Goes through a part of the library, newest first, and says what it finds on the way. */
export const scan = (section: Section, found: (value: Found) => void) => command<void>("scan", { section, found });

/**
 * Opens a photo under a number, until [`close_photo`]. `longest` is how many pixels of the screen it
 * gets along its longer side, for the ones drawn at any size. Nothing when it was closed meanwhile.
 */
export const openPhoto = (id: number, path: string, longest: number) => command<Photo | null>("open_photo", { id, path, longest });

/** Draws a photo that is sharp at any size again, with this many pixels along its longer side. */
export const drawPhoto = (id: number, longest: number) => command<void>("draw_photo", { id, longest });

/** Lets an animated photo move, or stops it where it is. */
export const movePhoto = (id: number, on: boolean) => command<void>("move_photo", { id, on });

export const closePhoto = (id: number) => command<void>("close_photo", { id });

export const photoDetails = (path: string) => command<ImageDetails>("photo_details", { path });

/** A PNG file of the photo, for copying and printing it. */
export const photoAsPng = (path: string) => command<string>("photo_as_png", { path });

/** Puts a photo on the desktop, for the light or dark style the person uses now. */
export const setWallpaper = (path: string) => command<WallpaperStyle>("set_wallpaper", { path });

/** Makes thumbnails of files, instead of the ones asked for before. */
export const makeThumbnails = (paths: string[]) => command<void>("make_thumbnails", { paths });

/** Makes larger thumbnails, instead of the ones asked for before. */
export const makePhotos = (paths: string[]) => command<void>("make_photos", { paths });

/** Opens a video or a song instead of the one before. A video shows in the image `frame:film`. */
export const openPlayer = (which: Plays, path: string, start: Start, heard: (value: Heard) => void) => command<void>("open_player", { which, path, start, heard });

export const closePlayer = (which: Plays) => command<void>("close_player", { which });

export const play = (which: Plays, playing: boolean) => command<void>("play", { which, playing });

export const seek = (which: Plays, to: number) => command<void>("seek", { which, to });

export const playAtRate = (which: Plays, rate: number) => command<void>("play_at_rate", { which, rate });

/** Shows subtitles that the open video came with, or none. */
export const pickSubtitles = (track?: string | null) => command<void>("pick_subtitles", { track });

/** Shows the subtitles of a file over the open video. */
export const readSubtitles = (path: string) => command<void>("read_subtitles", { path });

/** Whether the song tells how loud each pitch is as it plays. */
export const listen = (on: boolean) => command<void>("listen", { on });

/** What plays after the song without a gap, or nothing. */
export const queueSong = (path?: string | null) => command<void>("queue_song", { path });

/** The loudest moments of a song from start to end, `count` of them from 0 to 1. */
export const waveform = (path: string, count: number) => command<number[] | null>("waveform", { path, count });

/** Tells the desktop what plays. */
export const reportPlayback = (playback: Playback) => command<void>("report_playback", { playback });

/** Takes the media controls away. */
export const endPlayback = () => command<void>("end_playback");

/**
 * Draws moments of a film from its start to its end in the images `frame:<name>/<number>`, and says
 * how many there are so far. What a name showed before is kept when it's the same.
 */
export const drawStrip = (name: string, path: string, length: number, count: number, height: number, drawn: (value: number) => void) => command<void>("draw_strip", { name, path, length, count, height, drawn });

/** Draws a moment of a film in the image `frame:ahead`, unless another one is asked for meanwhile. */
export const lookAhead = (path: string, at: number, height: number) => command<boolean>("look_ahead", { path, at, height });

/** Forgets the film of [`look_ahead`]. */
export const stopLookingAhead = () => command<void>("stop_looking_ahead");

/** How long films are, in seconds, told as soon as it is known. */
export const filmLengths = (films: Item[], found: (value: ([string, number])[]) => void) => command<void>("film_lengths", { films, found });

/** Subtitles in files beside a video. */
export const subtitleFiles = (path: string) => command<SubtitleFile[]>("subtitle_files", { path });

export const rememberPosition = (path: string, size: number, at: number, length: number) => command<void>("remember_position", { path, size, at, length });

export const changeVolume = (volume: Volume) => command<void>("change_volume", { volume });

/** What songs say about themselves, in the same order. */
export const readTags = (paths: string[]) => command<Tags[]>("read_tags", { paths });

/** The colours that stand out on a cover, from 0 to 1. */
export const coverColors = (cover: string) => command<[([number, number, number]), ([number, number, number]), ([number, number, number]), ([number, number, number])] | null>("cover_colors", { cover });

/** Opens a PDF under a number until [`close_document`], and says how wide and tall its pages are. */
export const openDocument = (id: number, path: string) => command<([number, number])[]>("open_document", { id, path });

export const closeDocument = (id: number) => command<void>("close_document", { id });

/** Draws a part of a page in the image `frame:<name>`, and says whether it did. */
export const drawPage = (id: number, page: number, name: string, scale: number, cut: Cut) => command<boolean>("draw_page", { id, page, name, scale, cut });

/** Lets go of what [`draw_page`] drew. */
export const forgetPages = (names: string[]) => command<void>("forget_pages", { names });

export const readPage = (id: number, page: number) => command<Contents>("read_page", { id, page });

/** Where words are, page by page from the start. */
export const findInDocument = (id: number, words: string, pages: number, found: (value: [number, Match[]]) => void) => command<void>("find_in_document", { id, words, pages, found });

/** Reads what a font file says about its faces. */
export const readFont = (path: string) => command<FontFile>("read_font", { path });

/**
 * Lets the interface write in a face, as the font family with this name, with the axes of a variable
 * font set to these values.
 */
export const showFace = (name: string, path: string, index: number, axes: ([string, number])[]) => command<void>("show_face", { name, path, index, axes });

/** Takes a face back that [`show_face`] brought. */
export const hideFace = (name: string) => command<void>("hide_face", { name });

/** Whether a font is installed. */
export const fontStatus = (path: string) => command<FontStatus>("font_status", { path });

export const installFont = (path: string) => command<FontStatus>("install_font", { path });

/** Moves the person's own copies of a font to the trash. */
export const removeFont = (path: string) => command<FontStatus>("remove_font", { path });

/** Has the desktop write in a font, which is installed first when it isn't. */
export const useFont = (path: string, role: Role) => command<FontStatus>("use_font", { path, role });

export const changeLooks = (looks: Looks) => command<void>("change_looks", { looks });

export const changeVisualizer = (visualizer: Visualizer) => command<void>("change_visualizer", { visualizer });

/** A film plays just as well on a desktop that doesn't know how to stay on. */
export const keepAwake = (on: boolean) => command<void>("keep_awake", { on });

/** Where videos were left, the last one first. */
export const positions = topicFromSetup<Position[]>("positions");

export const volume = topicFromSetup<Volume>("volume");

export const looks = topicFromSetup<Looks>("looks");

export const visualizer = topicFromSetup<Visualizer>("visualizer");

/** The open folder, once something in it changed. */
export const onFolder = event<Listing>("folder");

/** Something was added to a part of the library, or taken out of it. */
export const onLibraryChanged = event<Section>("library-changed");

/** Thumbnails that are ready. */
export const onThumbnails = event<ThumbnailBatch>("thumbnails");

/** Thumbnails for what is shown larger than in a grid. */
export const onPhotos = event<ThumbnailBatch>("photos");

/** What the media controls of the desktop ask for. */
export const onMedia = event<MediaAction>("media");

declare module "@lantharos/adler" {
  interface AppMessages {
    "magpie-close": {};
    "magpie-copied": {};
    "magpie-details-aperture": { "aperture": MessageValue };
    "magpie-details-aperture-label": {};
    "magpie-details-coordinates": { "latitude": MessageValue; "longitude": MessageValue };
    "magpie-details-dimensions-value": { "width": MessageValue; "height": MessageValue };
    "magpie-details-east": { "degrees": MessageValue };
    "magpie-details-file": { "file": MessageValue; "megapixels": MessageValue };
    "magpie-details-focal-length": {};
    "magpie-details-fraction": { "denominator": MessageValue };
    "magpie-details-map": {};
    "magpie-details-millimetres": { "length": MessageValue };
    "magpie-details-north": { "degrees": MessageValue };
    "magpie-details-seconds": { "seconds": MessageValue };
    "magpie-details-shutter": {};
    "magpie-details-south": { "degrees": MessageValue };
    "magpie-details-west": { "degrees": MessageValue };
    "magpie-dialog-filter": {};
    "magpie-dialog-open-folder": {};
    "magpie-document-cant-open": {};
    "magpie-document-close-find": {};
    "magpie-document-damaged": {};
    "magpie-document-find": {};
    "magpie-document-find-label": {};
    "magpie-document-fit-page": {};
    "magpie-document-fit-width": {};
    "magpie-document-go": {};
    "magpie-document-matches": { "current": MessageValue; "total": MessageValue };
    "magpie-document-next-match": {};
    "magpie-document-no-matches": {};
    "magpie-document-page": { "page": MessageValue };
    "magpie-document-position": { "page": MessageValue; "count": MessageValue };
    "magpie-document-previous-match": {};
    "magpie-font-axes": {};
    "magpie-font-cant-show": { "name": MessageValue };
    "magpie-font-character-count": { "characters": MessageValue; "glyphs": MessageValue };
    "magpie-font-characters": {};
    "magpie-font-copied": { "character": MessageValue };
    "magpie-font-copy": { "code": MessageValue };
    "magpie-font-copyright": {};
    "magpie-font-custom": {};
    "magpie-font-designer": {};
    "magpie-font-details": {};
    "magpie-font-done-installed": { "family": MessageValue };
    "magpie-font-done-monospace": { "family": MessageValue };
    "magpie-font-done-removed": { "family": MessageValue };
    "magpie-font-done-system": { "family": MessageValue };
    "magpie-font-face": {};
    "magpie-font-family": {};
    "magpie-font-file": {};
    "magpie-font-file-value": { "name": MessageValue; "size": MessageValue };
    "magpie-font-format": {};
    "magpie-font-install": {};
    "magpie-font-installed": {};
    "magpie-font-license": {};
    "magpie-font-made-by": {};
    "magpie-font-named-style": {};
    "magpie-font-pangram": {};
    "magpie-font-pixels": { "size": MessageValue };
    "magpie-font-preview": {};
    "magpie-font-read-license": {};
    "magpie-font-remove": {};
    "magpie-font-sample": {};
    "magpie-font-size": {};
    "magpie-font-style": {};
    "magpie-font-style-characters": { "style": MessageValue; "count": MessageValue };
    "magpie-font-use-monospace": {};
    "magpie-font-use-system": {};
    "magpie-font-variable": {};
    "magpie-font-version": {};
    "magpie-font-view": {};
    "magpie-font-weight": {};
    "magpie-gallery-empty": {};
    "magpie-header-back": {};
    "magpie-header-items": { "count": MessageValue };
    "magpie-header-page": { "page": MessageValue; "pages": MessageValue };
    "magpie-header-position": { "position": MessageValue; "count": MessageValue };
    "magpie-library": {};
    "magpie-more": {};
    "magpie-music-cant-play": { "name": MessageValue };
    "magpie-music-next": {};
    "magpie-music-pause": {};
    "magpie-music-play": {};
    "magpie-music-previous": {};
    "magpie-music-queued": { "count": MessageValue };
    "magpie-music-repeat": {};
    "magpie-music-repeat-one": {};
    "magpie-music-show": {};
    "magpie-music-shuffle": {};
    "magpie-music-stop-repeating": {};
    "magpie-music-various": {};
    "magpie-music-visualizer": {};
    "magpie-next": {};
    "magpie-open": {};
    "magpie-open-folder": {};
    "magpie-open-with": {};
    "magpie-open-with-label": {};
    "magpie-panel-pages": {};
    "magpie-panel-queue": {};
    "magpie-panel-thumbnails": {};
    "magpie-photo-cant-show": {};
    "magpie-photo-copy": {};
    "magpie-photo-copy-failed": {};
    "magpie-photo-details": {};
    "magpie-photo-flip": {};
    "magpie-photo-rotate-left": {};
    "magpie-photo-rotate-right": {};
    "magpie-photo-slideshow": {};
    "magpie-photo-strip": {};
    "magpie-photo-wallpaper": {};
    "magpie-photo-wallpaper-dark": {};
    "magpie-photo-wallpaper-failed": {};
    "magpie-photo-wallpaper-light": {};
    "magpie-place-documents": {};
    "magpie-place-music": {};
    "magpie-place-pictures": {};
    "magpie-place-videos": {};
    "magpie-position": {};
    "magpie-previous": {};
    "magpie-print": {};
    "magpie-print-failed": {};
    "magpie-search": {};
    "magpie-search-nothing": {};
    "magpie-send": {};
    "magpie-show-in-folder": {};
    "magpie-sidebar-fonts": { "count": MessageValue };
    "magpie-sidebar-pages": { "count": MessageValue };
    "magpie-sidebar-photos": { "count": MessageValue };
    "magpie-sidebar-photos-videos": { "photos": MessageValue; "videos": MessageValue };
    "magpie-sidebar-songs": { "count": MessageValue };
    "magpie-sidebar-videos": { "count": MessageValue };
    "magpie-unopenable-body": {};
    "magpie-unopenable-title": { "name": MessageValue };
    "magpie-video-another-app": {};
    "magpie-video-cant-play": {};
    "magpie-video-fullscreen": {};
    "magpie-video-leave-fullscreen": {};
    "magpie-video-leave-picture": {};
    "magpie-video-left": { "time": MessageValue };
    "magpie-video-picture-in-picture": {};
    "magpie-video-play": {};
    "magpie-video-speed": {};
    "magpie-video-speed-normal": {};
    "magpie-video-speed-rate": { "rate": MessageValue };
    "magpie-video-subtitle-named": { "language": MessageValue; "label": MessageValue };
    "magpie-video-subtitle-number": { "number": MessageValue };
    "magpie-video-subtitles": {};
    "magpie-video-subtitles-off": {};
    "magpie-video-unsupported": { "codecs": MessageValue };
    "magpie-visualizer-fields": {};
    "magpie-visualizer-off": {};
    "magpie-visualizer-ring": {};
    "magpie-visualizer-spectrum": {};
    "magpie-volume": {};
    "magpie-volume-mute": {};
    "magpie-volume-unmute": {};
    "magpie-welcome-body": {};
    "magpie-welcome-title": {};
    "magpie-zoom-actual-size": {};
    "magpie-zoom-fit": {};
    "magpie-zoom-in": {};
    "magpie-zoom-out": {};
    "magpie-zoom-percent": { "percent": MessageValue };
    "ui-details": {};
    "ui-dialog-back": {};
    "ui-dialog-cancel": {};
    "ui-dialog-close": {};
    "ui-dialog-continue": {};
    "ui-dialog-done": {};
    "ui-edit-add-to-dictionary": {};
    "ui-edit-copy": {};
    "ui-edit-cut": {};
    "ui-edit-paste": {};
    "ui-edit-redo": {};
    "ui-edit-select-all": {};
    "ui-edit-undo": {};
    "ui-finger-left-index": {};
    "ui-finger-left-index.inline": {};
    "ui-finger-left-little": {};
    "ui-finger-left-little.inline": {};
    "ui-finger-left-middle": {};
    "ui-finger-left-middle.inline": {};
    "ui-finger-left-ring": {};
    "ui-finger-left-ring.inline": {};
    "ui-finger-left-thumb": {};
    "ui-finger-left-thumb.inline": {};
    "ui-finger-right-index": {};
    "ui-finger-right-index.inline": {};
    "ui-finger-right-little": {};
    "ui-finger-right-little.inline": {};
    "ui-finger-right-middle": {};
    "ui-finger-right-middle.inline": {};
    "ui-finger-right-ring": {};
    "ui-finger-right-ring.inline": {};
    "ui-finger-right-thumb": {};
    "ui-finger-right-thumb.inline": {};
    "ui-fingerprint-added": {};
    "ui-fingerprint-disconnected": {};
    "ui-fingerprint-duplicate": {};
    "ui-fingerprint-failed": {};
    "ui-fingerprint-full": {};
    "ui-fingerprint-not-centered": {};
    "ui-fingerprint-place": { "finger": MessageValue };
    "ui-fingerprint-remove-and-retry": {};
    "ui-fingerprint-retry": {};
    "ui-fingerprint-stage-passed": {};
    "ui-fingerprint-stage-passed-swipe": {};
    "ui-fingerprint-swipe": { "finger": MessageValue };
    "ui-fingerprint-swipe-too-short": {};
    "ui-key-ctrl": {};
    "ui-key-shift": {};
    "ui-media-mute": {};
    "ui-media-pause": {};
    "ui-media-play": {};
    "ui-media-position": {};
    "ui-media-unmute": {};
    "ui-media-volume": {};
    "ui-passphrase-length": { "min": MessageValue };
    "ui-password-hide": {};
    "ui-password-show": {};
    "ui-power-watts": { "watts": MessageValue };
    "ui-recovery-key-check": { "first": MessageValue; "second": MessageValue; "third": MessageValue };
    "ui-recovery-key-check-title": {};
    "ui-recovery-key-print-failed": {};
    "ui-recovery-key-word": { "number": MessageValue };
    "ui-recovery-key-word-wrong": { "number": MessageValue };
    "ui-recovery-key-written": {};
    "ui-remote-images-hidden": {};
    "ui-remote-images-show": {};
    "ui-row-managed": {};
    "ui-security-key-add-title": {};
    "ui-security-key-added": {};
    "ui-security-key-choose-pin": {};
    "ui-security-key-enter-pin": {};
    "ui-security-key-pin-confirm": {};
    "ui-security-key-pin-mismatch": {};
    "ui-security-key-plug-in": {};
    "ui-security-key-ready": {};
    "ui-security-key-touch": {};
    "ui-security-key-touch-again": {};
    "ui-security-key-waiting": {};
    "ui-select-placeholder": {};
    "ui-sign-in-add": {};
    "ui-sign-in-already-added": {};
    "ui-sign-in-blocked": {};
    "ui-sign-in-failed": {};
    "ui-sign-in-key-compromised": {};
    "ui-sign-in-key-not-allowed": {};
    "ui-sign-in-key-unverified": {};
    "ui-sign-in-managed": {};
    "ui-sign-in-no-card": {};
    "ui-sign-in-no-key": {};
    "ui-sign-in-not-authorized": {};
    "ui-sign-in-pin": {};
    "ui-sign-in-pin-too-simple": {};
    "ui-sign-in-timed-out": {};
    "ui-sign-in-wrong-pin": {};
    "ui-split-space": {};
    "ui-split-windows-size": { "size": MessageValue; "used": MessageValue };
    "ui-time-just-now": {};
    "ui-time-yesterday": { "time": MessageValue };
    "ui-toast-details": {};
    "ui-toast-dismiss": {};
    "ui-window-close": {};
    "ui-window-maximize": {};
    "ui-window-minimize": {};
    "ui-window-restore": {};
  }
}

export type App = {
  id: string,
  name: string,
  icon: string | null,
};

/** What a page says and where it leads, measured from its top left corner. */
export type Contents = {
  lines: Line[],
  links: Link[],
};

export type Coordinates = {
  latitude: number,
  longitude: number,
  altitude: number | null,
};

/** A part of a page, in pixels at the scale it is drawn at. */
export type Cut = {
  x: number,
  y: number,
  width: number,
  height: number,
};

export type Folder = {
  path: string,
  name: string,
};

export type FontAxis = {
  tag: string,
  name: string,
  min: number,
  default: number,
  max: number,
};

export type FontFace = {
  index: number,
  fullName: string | null,
  weight: number,
  italic: boolean,
  version: string | null,
  designer: string | null,
  manufacturer: string | null,
  license: string | null,
  licenseUrl: string | null,
  copyright: string | null,
  sample: string | null,
  glyphs: number,
  monospace: boolean,
  characters: ([number, number])[],
  axes: FontAxis[],
  instances: FontInstance[],
} & FontIdentity;

export type FontFile = {
  format: string,
  faces: FontFace[],
};

export type FontIdentity = {
  family: string,
  style: string,
  postscript: string | null,
};

export type FontInstance = {
  name: string,
  coordinates: ([string, number])[],
};

export type FontStatus = "missing" | "system" | "user";

export type Found = ({ shots: Shot[] }) & { files?: never; songs?: never } | ({ songs: Tags[] }) & { files?: never; shots?: never } | ({ files: Item[] }) & { shots?: never; songs?: never };

/** What's heard from a player. Times are in seconds. */
export type Heard = { what: "opened"; duration: number | null; size: [number, number] | null; subtitles: Track[]; seekable: boolean } | { what: "state"; position: number; duration: number | null; playing: boolean } | { what: "subtitle"; text: string | null } | { what: "bands"; bands: number[]; energy: [number, number, number] } | { what: "next" } | { what: "ended" } | { what: "failed"; codecs: string[] };

export type ImageDetails = {
  width: number | null,
  height: number | null,
  camera: string | null,
  lens: string | null,
  exposure: number | null,
  aperture: number | null,
  iso: number | null,
  focalLength: number | null,
  taken: string | null,
  location: Coordinates | null,
};

export type Item = {
  path: string,
  name: string,
  kind: Kind,
  /** In milliseconds since 1970. */
  modified: number,
  size: number,
};

export type Kind = "image" | "video" | "audio" | "document" | "font";

/** Letters that follow each other, and where each of them is. */
export type Line = {
  text: string,
  /** The left, top, right and bottom of every letter. */
  boxes: ([number, number, number, number])[],
};

/** Somewhere on a page that leads elsewhere. */
export type Link = {
  /** Its left, top, right and bottom. */
  area: [number, number, number, number],
  to: Target,
};

export type Listing = {
  folder: string,
  items: Item[],
  folders: Folder[],
};

/** What the person chose about how things are shown. */
export type Looks = {
  /** The other photos of the folder, along the bottom. */
  strip: boolean,
  /** How tall the rows of the library are. */
  wall: number,
};

/** Where something that was searched for is, which is more than one place when it runs over lines. */
export type Match = ([number, number, number, number])[];

export type MediaAction = { action: "play" } | { action: "pause" } | { action: "toggle" } | { action: "stop" } | { action: "next" } | { action: "previous" } | { action: "seek"; value: number } | { action: "position"; value: number } | { action: "raise" } | { action: "shuffle"; value: boolean } | { action: "repeat"; value: Repeat } | { action: "volume"; value: number } | { action: "rate"; value: number };

/** A part of a photo, which an image with the source `frame:<name>` shows. */
export type Part = {
  name: string,
  x: number,
  y: number,
  width: number,
  height: number,
};

export type Photo = {
  width: number,
  height: number,
  parts: Part[],
  moving: boolean,
  drawing: boolean,
};

export type Playback = {
  track: number,
  status: PlaybackStatus,
  title?: string | null,
  artist?: string | null,
  album?: string | null,
  art?: string | null,
  path?: string | null,
  length?: number | null,
  position: number,
  rate: number,
  volume: number,
  shuffle: boolean,
  repeat: Repeat,
  canNext: boolean,
  canPrevious: boolean,
};

export type PlaybackStatus = "Playing" | "Paused" | "Stopped";

export type Plays = "film" | "song";

/** Where someone left a video. Times are in seconds. */
export type Position = {
  path: string,
  size: number,
  at: number,
  length: number,
  /** When it was watched last, since 1970. */
  seen: number,
};

export type Ready = {
  path: string,
  thumbnail: string | null,
  modified: number,
};

export type Repeat = "None" | "Track" | "Playlist";

export type Role = "interface" | "monospace";

export type Section = "pictures" | "videos" | "music" | "documents";

/** A picture or film and what it is laid out by. */
export type Shot = {
  shape: [number, number] | null,
  /** When it was taken, in milliseconds since 1970. */
  at: number,
} & Item;

/** How something starts to play. Times are in seconds. */
export type Start = {
  at: number,
  playing: boolean,
  volume: number,
  muted: boolean,
  rate: number,
};

export type Style = "spectrum" | "ring" | "fields";

/** Subtitles in a file of their own, beside the video. */
export type SubtitleFile = {
  path: string,
  /** Its code, such as `de`. */
  language: string | null,
  title: string,
};

export type Tags = {
  path: string,
  title: string | null,
  artist: string | null,
  album: string | null,
  albumArtist: string | null,
  track: number | null,
  disc: number | null,
  year: number | null,
  genre: string | null,
  duration: number | null,
  /** The picture of the cover, as a file. */
  art: string | null,
};

export type Target = ({ address: string }) & { page?: never } |
/** Another page, counted from 0. */
({ page: number }) & { address?: never };

export type ThumbnailBatch = {
  items: Ready[],
};

/** Subtitles inside a video. */
export type Track = {
  id: string,
  /** Its code, such as `de`. */
  language: string | null,
  title: string | null,
};

/** What moves with the music. */
export type Visualizer = {
  on: boolean,
  style: Style,
};

/** How loud Magpie is. */
export type Volume = {
  /** From 0 to 1. */
  level: number,
  muted: boolean,
};

export type WallpaperStyle = "light" | "dark";
