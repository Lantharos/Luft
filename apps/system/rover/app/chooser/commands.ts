// Written by Adler from the app's Rust code.

import { command, event, topic, topicFromSetup, type MessageValue } from "@lantharos/adler";

/** Makes thumbnails of files, instead of the ones asked for before. */
export const makeThumbnails = (paths: string[]) => command<void>("make_thumbnails", { paths });

/** Makes larger thumbnails of pictures, instead of the ones asked for before. */
export const makePhotos = (paths: string[]) => command<void>("make_photos", { paths });

/** Finds out the shapes of pictures, in this order and instead of the ones asked for before. */
export const findShapes = (paths: string[]) => command<void>("find_shapes", { paths });

/** Looks for files to show on folders, instead of on the ones asked for before. */
export const sampleFolders = (paths: string[]) => command<void>("sample_folders", { paths });

/** Counts what is in folders, instead of in the ones asked for before. */
export const countFolders = (paths: string[]) => command<void>("count_folders", { paths });

/** Loads pictures by their addresses, one after the other. */
export const loadPictures = (urls: string[], told: (value: RemotePicture) => void) => command<void>("load_pictures", { urls, told });

export const forgetPictures = () => command<void>("forget_pictures");

/**
 * Takes a first look at a file. Nothing when there is nothing to see, or another one was asked for
 * meanwhile.
 */
export const snippet = (uri: string, of: SnippetOf) => command<Snippet | null>("snippet", { uri, of });

export const forgetSnippet = () => command<void>("forget_snippet");

/** Shows a file in the frame named `preview`, until [`close_preview`] or the next one. */
export const openPreview = (uri: string, of: PreviewOf, told: (value: Shown) => void) => command<void>("open_preview", { uri, of, told });

export const showPage = (index: number) => command<void>("show_page", { index });

export const play = (playing: boolean) => command<void>("play", { playing });

export const mute = (muted: boolean) => command<void>("mute", { muted });

export const seek = (millis: number) => command<void>("seek", { millis });

export const closePreview = () => command<void>("close_preview");

/** Opens a folder to pick from. */
export const visit = (uri: string) => command<void>("visit", { uri });

/** Opens the folder a typed address leads to. */
export const goTo = (address: string) => command<void>("go_to", { address });

/** Makes a folder in the open one and opens it. */
export const createFolder = (name: string) => command<void>("create_folder", { name });

/**
 * Picks files, or the name to save one under as it was typed and as it is once it's complete. Gives
 * the names of files that would be written over, which [`replace`] allows.
 */
export const pick = (uris: string[], typed: string, completed: string, filter?: number | null) => command<string[]>("pick", { uris, typed, completed, filter });

/** Picks a file from the sidebar, and gives the same as [`pick`]. */
export const pickPinned = (uri: string, filter?: number | null) => command<string[]>("pick_pinned", { uri, filter });

/** Goes ahead with what was picked although it writes over files. */
export const replace = () => command<void>("replace");

/**
 * Looks closely at a file in the open folder. A preview has what is written in it, with its
 * formatting if wanted.
 */
export const inspect = (uri: string, preview: boolean, formatted: boolean) => command<Metadata>("inspect", { uri, preview, formatted });

/** Follows these folders as well, for as long as they're among the ones asked for. */
export const followBeside = (uris: string[]) => command<void>("follow_beside", { uris });

/** Reads every folder on screen again. */
export const refresh = () => command<void>("refresh");

/** The names of the folders in the folder a typed address leads to, for completing it. */
export const foldersIn = (base: string, address: string) => command<string[]>("folders_in", { base, address });

/** Remembers how folders are shown. */
export const keepLayout = (layout: Layout) => command<void>("keep_layout", { layout });

/** Remembers how one folder is shown. */
export const keepFolderView = (address: string, view: View) => command<void>("keep_folder_view", { address, view });

/** Opens a drive of Windows, and gives the path of its folder. */
export const openWindows = (device: string, readOnly: boolean) => command<string>("open_windows", { device, read_only: readOnly });

/** What is to be picked. */
export const wanted = topicFromSetup<ChooserConfig>("wanted");

/** The folder files are picked from. */
export const pickedFrom = topic<Folder>("picked-from");

/** The folders everyone has, and the trash. */
export const places = topicFromSetup<Place[]>("places");

/** How folders are shown. */
export const layout = topicFromSetup<Layout>("layout");

/** How folders that were arranged by hand are shown, by their address. */
export const folderViews = topicFromSetup<{ [key in string]: View }>("folder-views");

/** What the sidebar shows above the drives. */
export const sidebar = topicFromSetup<Sidebar>("sidebar");

/** Everything that is connected or plugged in. */
export const devices = topic<Device[]>("devices");

/** How full the computer's own drive is. */
export const systemSpace = topic<Space | null>("system-space");

/** The drives of Windows that aren't open. */
export const windows = topic<WindowsDrive[]>("windows");

/** How full cloud drives are, by the address of their folder. */
export const quotas = topic<{ [key in string]: Usage }>("quotas");

/** Thumbnails that are ready. */
export const onThumbnails = event<ThumbnailBatch>("thumbnails");

/** Thumbnails for pictures shown larger than in a grid. */
export const onPhotos = event<ThumbnailBatch>("photos");

/** How wide and tall pictures are, by their path. Nothing for the ones that can't tell. */
export const onShapes = event<([string, [number, number] | null])[]>("shapes");

/** Files to show on a folder, by its path. */
export const onSamples = event<[string, Sample[]]>("samples");

/**
 * How many items a folder shows, and how many more it hides, by its path. Nothing where that would
 * take too long to find out.
 */
export const onCounted = event<[string, [number, number] | null]>("counted");

/** What is in a folder on screen, once it is known and when it was read again. */
export const onListed = event<Listed>("listed");

/** What became different in a folder on screen. */
export const onChanged = event<Changed>("changed");

/** The paths of files that may look different, even where their entries are the same. */
export const onTouched = event<string[]>("touched");

declare module "@lantharos/adler" {
  interface AppMessages {
    "rover-address-name": { "folder": MessageValue; "host": MessageValue };
    "rover-apply-mode": {};
    "rover-apps-converter-missing": {};
    "rover-apps-missing": {};
    "rover-apps-no-default": {};
    "rover-archive-tar": {};
    "rover-archive-zip": {};
    "rover-ask-as": {};
    "rover-ask-as-guest": {};
    "rover-ask-as-user": {};
    "rover-ask-domain": {};
    "rover-ask-password": {};
    "rover-ask-remember": {};
    "rover-ask-title": {};
    "rover-ask-username": {};
    "rover-cancel": {};
    "rover-change-lock-title": { "name": MessageValue };
    "rover-change-password": {};
    "rover-change-password-add": {};
    "rover-change-password-set": {};
    "rover-change-save": {};
    "rover-chooser-confined": {};
    "rover-chooser-file-name": {};
    "rover-chooser-files": { "count": MessageValue };
    "rover-chooser-filter": {};
    "rover-chooser-no-save": {};
    "rover-chooser-pick-file": {};
    "rover-chooser-pick-folder": {};
    "rover-chooser-replace": {};
    "rover-chooser-replace-description": { "count": MessageValue; "names": MessageValue };
    "rover-chooser-replace-title": { "count": MessageValue; "name": MessageValue };
    "rover-chooser-save": {};
    "rover-chooser-save-as": {};
    "rover-chooser-select": {};
    "rover-chooser-selected": { "count": MessageValue };
    "rover-chooser-untitled": {};
    "rover-close": {};
    "rover-closing-close": {};
    "rover-closing-description": {};
    "rover-closing-keep": {};
    "rover-closing-title": {};
    "rover-cloud-add-account": {};
    "rover-cloud-add-google": {};
    "rover-cloud-add-other": {};
    "rover-cloud-conflict": { "file": MessageValue; "provider": MessageValue; "copy": MessageValue };
    "rover-cloud-conflict-show": {};
    "rover-cloud-connecting": {};
    "rover-cloud-freed": {};
    "rover-cloud-freeing": {};
    "rover-cloud-link-copied": {};
    "rover-cloud-mark-local": {};
    "rover-cloud-mark-online": {};
    "rover-cloud-mark-syncing": {};
    "rover-cloud-not-connected": {};
    "rover-cloud-offline": {};
    "rover-cloud-offline-kept": {};
    "rover-cloud-online-document": {};
    "rover-cloud-paused-battery": {};
    "rover-cloud-paused-metered": {};
    "rover-cloud-remove-question": { "name": MessageValue };
    "rover-cloud-remove-several": { "count": MessageValue };
    "rover-cloud-sign-in-again": {};
    "rover-cloud-syncing-changes": { "count": MessageValue };
    "rover-cloud-try-again": {};
    "rover-cloud-unreachable": {};
    "rover-compress-confirm": {};
    "rover-compress-default-name": {};
    "rover-compress-name": {};
    "rover-compress-tar-hint": {};
    "rover-compress-title": { "count": MessageValue };
    "rover-compress-zip-hint": {};
    "rover-conflict-apply-to-all": {};
    "rover-conflict-copying": {};
    "rover-conflict-existing": {};
    "rover-conflict-in": { "folder": MessageValue };
    "rover-conflict-keep-both": {};
    "rover-conflict-merge": {};
    "rover-conflict-merge-description": {};
    "rover-conflict-modified-unknown": {};
    "rover-conflict-moving": {};
    "rover-conflict-replace": {};
    "rover-conflict-replace-description": {};
    "rover-conflict-skip": {};
    "rover-conflict-stop": {};
    "rover-conflict-title": { "kind": MessageValue; "name": MessageValue };
    "rover-connect": {};
    "rover-connect-address": {};
    "rover-connect-forget": { "address": MessageValue };
    "rover-connect-invalid-address": {};
    "rover-connect-keep": {};
    "rover-connect-kind-ftp": {};
    "rover-connect-kind-nfs": {};
    "rover-connect-kind-smb": {};
    "rover-connect-kind-ssh": {};
    "rover-connect-kind-web": {};
    "rover-connect-nearby": {};
    "rover-connect-recent": {};
    "rover-connect-title": {};
    "rover-connect-to-server": {};
    "rover-continue": {};
    "rover-create": {};
    "rover-decrypt": {};
    "rover-decrypt-title": { "count": MessageValue; "name": MessageValue };
    "rover-default-file-name": {};
    "rover-default-folder-name": {};
    "rover-delete-forever-confirm": {};
    "rover-delete-forever-description": {};
    "rover-delete-forever-title": { "count": MessageValue };
    "rover-details": {};
    "rover-details-contains": {};
    "rover-details-dimensions": { "width": MessageValue; "height": MessageValue };
    "rover-details-duration": {};
    "rover-details-items": { "count": MessageValue };
    "rover-details-size": {};
    "rover-details-where": {};
    "rover-dismiss": {};
    "rover-document-format": { "format": MessageValue; "kind": MessageValue };
    "rover-document-open": { "kind": MessageValue };
    "rover-document-save-as": {};
    "rover-document-saving": { "name": MessageValue };
    "rover-document-trash": {};
    "rover-drive-eject": {};
    "rover-drive-eject-named": { "name": MessageValue };
    "rover-drive-foreign": { "drive": MessageValue; "command": MessageValue };
    "rover-drive-foreign-copy": {};
    "rover-drive-manage": {};
    "rover-drive-owner-notice": { "drive": MessageValue };
    "rover-drive-summary": { "free": MessageValue; "total": MessageValue };
    "rover-drive-unmount": {};
    "rover-drive-unmount-named": { "name": MessageValue };
    "rover-drives-home": {};
    "rover-drives-no-disks": {};
    "rover-drives-not-drive": {};
    "rover-drives-system": {};
    "rover-empty-clear-search": {};
    "rover-empty-denied-message": {};
    "rover-empty-denied-title": {};
    "rover-empty-disconnected-title": {};
    "rover-empty-failed-title": {};
    "rover-empty-folder-title": {};
    "rover-empty-go-back": {};
    "rover-empty-go-home": {};
    "rover-empty-locked-title": {};
    "rover-empty-missing-message": {};
    "rover-empty-missing-title": {};
    "rover-empty-no-matches-title": {};
    "rover-empty-recent-title": {};
    "rover-empty-trash": {};
    "rover-empty-trash-description": {};
    "rover-empty-trash-title": {};
    "rover-encrypt": {};
    "rover-encrypt-add-key": {};
    "rover-encrypt-confirm": {};
    "rover-encrypt-mismatch": {};
    "rover-encrypt-password": {};
    "rover-encrypt-title": { "count": MessageValue };
    "rover-encrypt-title-one": { "name": MessageValue };
    "rover-encrypted-not-yours": {};
    "rover-encryption-beside": { "name": MessageValue };
    "rover-encryption-beside-where": { "copy": MessageValue };
    "rover-encryption-check-failed": {};
    "rover-encryption-damaged": {};
    "rover-encryption-identity-damaged": {};
    "rover-encryption-needs-a-way": {};
    "rover-encryption-not-a-key": {};
    "rover-encryption-not-luft": {};
    "rover-encryption-not-plain-file": {};
    "rover-encryption-not-recovery-key": {};
    "rover-encryption-not-yours": {};
    "rover-encryption-share-nowhere": {};
    "rover-encryption-share-title": {};
    "rover-encryption-too-slow": {};
    "rover-encryption-unsaved": { "name": MessageValue };
    "rover-encryption-unsaved-closed": { "reason": MessageValue };
    "rover-encryption-unsaved-open": { "reason": MessageValue };
    "rover-encryption-wrong-password": {};
    "rover-encryption-wrong-recovery-key": {};
    "rover-files-already-exists": { "name": MessageValue };
    "rover-files-file-exists": { "path": MessageValue };
    "rover-files-folder-exists": { "path": MessageValue };
    "rover-files-invalid-file-name": {};
    "rover-files-invalid-source": {};
    "rover-files-name-taken": {};
    "rover-filter-folder": {};
    "rover-free-up-space": {};
    "rover-google-browser-again": {};
    "rover-google-browser-description": {};
    "rover-google-working-title": {};
    "rover-group-archive": {};
    "rover-group-audio": {};
    "rover-group-code": {};
    "rover-group-document": {};
    "rover-group-file": {};
    "rover-group-folder": {};
    "rover-group-image": {};
    "rover-group-month": {};
    "rover-group-no-date": {};
    "rover-group-package": {};
    "rover-group-today": {};
    "rover-group-video": {};
    "rover-group-week": {};
    "rover-group-yesterday": {};
    "rover-history-changed": {};
    "rover-history-created": { "name": MessageValue };
    "rover-history-incomplete": {};
    "rover-history-permissions": {};
    "rover-history-redo": {};
    "rover-history-redone": {};
    "rover-history-renamed": { "from": MessageValue; "to": MessageValue };
    "rover-history-renamed-many": { "count": MessageValue };
    "rover-history-restored": { "count": MessageValue };
    "rover-history-undo": {};
    "rover-history-undone": {};
    "rover-key-add": {};
    "rover-key-add-again": {};
    "rover-key-add-title": {};
    "rover-key-alt": {};
    "rover-key-blocked": {};
    "rover-key-choose-pin": {};
    "rover-key-confirm-pin": {};
    "rover-key-ctrl": {};
    "rover-key-delete": {};
    "rover-key-failed": {};
    "rover-key-needs-pin": {};
    "rover-key-none": {};
    "rover-key-pin": {};
    "rover-key-pin-mismatch": {};
    "rover-key-pin-too-simple": {};
    "rover-key-plug-in": {};
    "rover-key-remove": { "name": MessageValue };
    "rover-key-shift": {};
    "rover-key-timed-out": {};
    "rover-key-touch": {};
    "rover-key-touch-again": {};
    "rover-key-unnamed": {};
    "rover-key-wrong-pin": {};
    "rover-kind-folder": {};
    "rover-list-deleted": {};
    "rover-list-items": { "count": MessageValue };
    "rover-list-location": {};
    "rover-list-reset-columns": {};
    "rover-list-resize": { "column": MessageValue };
    "rover-lock-mark": {};
    "rover-lock-mark-open": {};
    "rover-look-color-blue": {};
    "rover-look-color-default": {};
    "rover-look-color-green": {};
    "rover-look-color-orange": {};
    "rover-look-color-pink": {};
    "rover-look-color-purple": {};
    "rover-look-color-red": {};
    "rover-look-color-teal": {};
    "rover-look-color-yellow": {};
    "rover-look-icon-archive": {};
    "rover-look-icon-baby": {};
    "rover-look-icon-book-open": {};
    "rover-look-icon-bookmark": {};
    "rover-look-icon-briefcase": {};
    "rover-look-icon-building-2": {};
    "rover-look-icon-calendar": {};
    "rover-look-icon-camera": {};
    "rover-look-icon-car": {};
    "rover-look-icon-cat": {};
    "rover-look-icon-cloud": {};
    "rover-look-icon-code": {};
    "rover-look-icon-coffee": {};
    "rover-look-icon-dog": {};
    "rover-look-icon-download": {};
    "rover-look-icon-dumbbell": {};
    "rover-look-icon-file-text": {};
    "rover-look-icon-film": {};
    "rover-look-icon-flask-conical": {};
    "rover-look-icon-folder": {};
    "rover-look-icon-gamepad-2": {};
    "rover-look-icon-gift": {};
    "rover-look-icon-graduation-cap": {};
    "rover-look-icon-headphones": {};
    "rover-look-icon-heart": {};
    "rover-look-icon-house": {};
    "rover-look-icon-image": {};
    "rover-look-icon-leaf": {};
    "rover-look-icon-lightbulb": {};
    "rover-look-icon-lock": {};
    "rover-look-icon-map": {};
    "rover-look-icon-monitor": {};
    "rover-look-icon-mountain": {};
    "rover-look-icon-music": {};
    "rover-look-icon-palette": {};
    "rover-look-icon-pen-tool": {};
    "rover-look-icon-plane": {};
    "rover-look-icon-receipt": {};
    "rover-look-icon-rocket": {};
    "rover-look-icon-shopping-bag": {};
    "rover-look-icon-star": {};
    "rover-look-icon-sun": {};
    "rover-look-icon-terminal": {};
    "rover-look-icon-trophy": {};
    "rover-look-icon-users": {};
    "rover-look-icon-utensils": {};
    "rover-look-icon-video": {};
    "rover-look-icon-wallet": {};
    "rover-look-not-owner": {};
    "rover-look-read-only": {};
    "rover-look-reset": {};
    "rover-look-save": {};
    "rover-look-title": { "count": MessageValue };
    "rover-look-title-one": { "name": MessageValue };
    "rover-look-unsupported": {};
    "rover-managed": {};
    "rover-menu-add-to-sidebar": {};
    "rover-menu-change-icon": {};
    "rover-menu-change-lock": {};
    "rover-menu-compress": {};
    "rover-menu-convert": {};
    "rover-menu-copy-link": {};
    "rover-menu-copy-paths": { "count": MessageValue };
    "rover-menu-copy-share-link": {};
    "rover-menu-decrypt": {};
    "rover-menu-delete-permanently": {};
    "rover-menu-duplicate": {};
    "rover-menu-encrypt": {};
    "rover-menu-explore-space": {};
    "rover-menu-extract-here": {};
    "rover-menu-keep-on-device": {};
    "rover-menu-lock": {};
    "rover-menu-more": {};
    "rover-menu-move-to-trash": {};
    "rover-menu-open-in": {};
    "rover-menu-open-in-browser": {};
    "rover-menu-open-in-tab": {};
    "rover-menu-open-in-terminal": {};
    "rover-menu-print": {};
    "rover-menu-properties": {};
    "rover-menu-quick-look": {};
    "rover-menu-remove-from-sidebar": {};
    "rover-menu-rename": {};
    "rover-menu-rename-several": {};
    "rover-menu-search-here": {};
    "rover-menu-share-encrypted": {};
    "rover-menu-show-in-folder": {};
    "rover-menu-terminal-here": {};
    "rover-more": {};
    "rover-more-go-to-location": {};
    "rover-more-icon-size": {};
    "rover-more-refresh": {};
    "rover-more-show-hidden": {};
    "rover-my-key-copied": {};
    "rover-my-key-copy": {};
    "rover-my-key-description": {};
    "rover-my-key-title": {};
    "rover-name-field-folder": {};
    "rover-network-disconnect": {};
    "rover-network-disconnect-named": { "name": MessageValue };
    "rover-network-untrusted": {};
    "rover-new": {};
    "rover-new-file": {};
    "rover-new-folder": {};
    "rover-new-tab": {};
    "rover-open": {};
    "rover-open-in-default": {};
    "rover-open-in-none": {};
    "rover-open-in-other": {};
    "rover-open-with": {};
    "rover-operation-bytes": { "done": MessageValue; "total": MessageValue };
    "rover-operation-bytes-left": { "done": MessageValue; "total": MessageValue; "rate": MessageValue; "left": MessageValue };
    "rover-operation-bytes-rate": { "done": MessageValue; "total": MessageValue; "rate": MessageValue };
    "rover-operation-cancelled": {};
    "rover-operation-done": { "operation": MessageValue };
    "rover-operation-failed": {};
    "rover-operation-finalizing": {};
    "rover-operation-finalizing-unplug": {};
    "rover-operation-items": { "count": MessageValue; "done": MessageValue };
    "rover-operation-left-out": { "count": MessageValue };
    "rover-operation-pause": {};
    "rover-operation-percent": { "percent": MessageValue };
    "rover-operation-preparing": {};
    "rover-operation-resume": {};
    "rover-operation-running": { "operation": MessageValue };
    "rover-operation-safe-to-eject": {};
    "rover-operations-already-here": {};
    "rover-operations-answered": {};
    "rover-operations-cancelled": {};
    "rover-operations-contains-it": { "path": MessageValue };
    "rover-operations-finished": {};
    "rover-operations-free-space-unknown": {};
    "rover-operations-inside-itself": {};
    "rover-operations-invalid-destination": {};
    "rover-operations-keep-awake": {};
    "rover-operations-no-space": { "drive": MessageValue; "needed": MessageValue; "available": MessageValue };
    "rover-operations-no-space-here": { "needed": MessageValue; "available": MessageValue };
    "rover-operations-not-folder": {};
    "rover-operations-original-kept": { "name": MessageValue };
    "rover-original-changed": {};
    "rover-pane-label": {};
    "rover-paste-into": {};
    "rover-path-edit": {};
    "rover-path-location": {};
    "rover-path-matching": {};
    "rover-permissions-can": { "who": MessageValue; "right": MessageValue };
    "rover-permissions-everyone": {};
    "rover-permissions-group": {};
    "rover-permissions-open": {};
    "rover-permissions-owner": {};
    "rover-permissions-read": {};
    "rover-permissions-run": {};
    "rover-permissions-write": {};
    "rover-place-computer": {};
    "rover-place-home": {};
    "rover-place-open-in-new-tab": {};
    "rover-place-recent": {};
    "rover-place-show": { "name": MessageValue };
    "rover-place-trash": {};
    "rover-preview-next-page": {};
    "rover-preview-previous-page": {};
    "rover-preview-source": {};
    "rover-preview-unavailable": {};
    "rover-print-pages-error": {};
    "rover-print-portal-error": {};
    "rover-print-prepare-error": {};
    "rover-print-read-error": { "name": MessageValue };
    "rover-print-submit-error": {};
    "rover-properties-access": { "access": MessageValue };
    "rover-properties-allow-running": {};
    "rover-properties-bytes": { "bytes": MessageValue };
    "rover-properties-choose-app": {};
    "rover-properties-contents": { "size": MessageValue; "files": MessageValue };
    "rover-properties-contents-folders": { "size": MessageValue; "files": MessageValue; "folders": MessageValue };
    "rover-properties-created": {};
    "rover-properties-dimensions": {};
    "rover-properties-done": {};
    "rover-properties-drive-size": { "used": MessageValue; "total": MessageValue };
    "rover-properties-file-size": { "size": MessageValue; "bytes": MessageValue };
    "rover-properties-free": {};
    "rover-properties-inside": { "files": MessageValue; "folders": MessageValue };
    "rover-properties-items": { "count": MessageValue };
    "rover-properties-kind": {};
    "rover-properties-kind-drive": {};
    "rover-properties-kind-files": { "files": MessageValue };
    "rover-properties-kind-folders": { "folders": MessageValue };
    "rover-properties-kind-mixed": { "folders": MessageValue; "files": MessageValue };
    "rover-properties-location": {};
    "rover-properties-measuring": {};
    "rover-properties-modified": {};
    "rover-properties-no-app": {};
    "rover-properties-opened": {};
    "rover-properties-opens-with": {};
    "rover-properties-owner": {};
    "rover-properties-owner-only": { "owner": MessageValue };
    "rover-properties-owner-value": { "owner": MessageValue; "group": MessageValue };
    "rover-properties-permissions": {};
    "rover-properties-pixels": { "width": MessageValue; "height": MessageValue };
    "rover-properties-points-to": {};
    "rover-properties-several-folders": {};
    "rover-properties-size": {};
    "rover-properties-used": {};
    "rover-quicklook-file-subtitle": { "kind": MessageValue; "size": MessageValue; "position": MessageValue; "count": MessageValue };
    "rover-quicklook-folder-subtitle": { "kind": MessageValue; "position": MessageValue; "count": MessageValue };
    "rover-quicklook-label": { "name": MessageValue };
    "rover-recovery-beside": {};
    "rover-recovery-description": {};
    "rover-recovery-explanation": {};
    "rover-recovery-file-name": {};
    "rover-recovery-not-printed": {};
    "rover-recovery-not-saved": {};
    "rover-recovery-save": {};
    "rover-recovery-subject": {};
    "rover-recovery-title": {};
    "rover-rename-base": {};
    "rover-rename-base-placeholder": {};
    "rover-rename-case": {};
    "rover-rename-case-lower": {};
    "rover-rename-case-sentence": {};
    "rover-rename-case-title": {};
    "rover-rename-case-upper": {};
    "rover-rename-confirm": {};
    "rover-rename-confirm-count": { "count": MessageValue };
    "rover-rename-digits": {};
    "rover-rename-find": {};
    "rover-rename-how": {};
    "rover-rename-match-case": {};
    "rover-rename-mode-case": {};
    "rover-rename-mode-number": {};
    "rover-rename-mode-replace": {};
    "rover-rename-problem-empty": {};
    "rover-rename-problem-repeated": {};
    "rover-rename-problem-slash": {};
    "rover-rename-problem-taken": {};
    "rover-rename-replacement": {};
    "rover-rename-start": {};
    "rover-rename-title": { "count": MessageValue };
    "rover-search-contents": {};
    "rover-search-field": {};
    "rover-search-kind": {};
    "rover-search-kind-any": {};
    "rover-search-kind-archive": {};
    "rover-search-kind-audio": {};
    "rover-search-kind-code": {};
    "rover-search-kind-document": {};
    "rover-search-kind-folder": {};
    "rover-search-kind-image": {};
    "rover-search-kind-video": {};
    "rover-search-modified": {};
    "rover-search-modified-any": {};
    "rover-search-modified-day": {};
    "rover-search-modified-month": {};
    "rover-search-modified-week": {};
    "rover-search-modified-year": {};
    "rover-search-more": { "count": MessageValue };
    "rover-search-nothing": {};
    "rover-search-results": { "count": MessageValue };
    "rover-search-results-label": {};
    "rover-search-searching": {};
    "rover-search-size": {};
    "rover-search-size-any": {};
    "rover-search-size-large": {};
    "rover-search-size-medium": {};
    "rover-search-size-small": {};
    "rover-search-so-far": { "count": MessageValue };
    "rover-search-start": {};
    "rover-search-title": { "folder": MessageValue };
    "rover-search-truncated": { "count": MessageValue; "shown": MessageValue };
    "rover-share-my-key": {};
    "rover-share-password": {};
    "rover-share-person": {};
    "rover-share-person-field": {};
    "rover-share-save": {};
    "rover-share-title": { "name": MessageValue };
    "rover-sidebar-drop": {};
    "rover-size-bytes": { "count": MessageValue };
    "rover-size-gigabytes": { "size": MessageValue };
    "rover-size-kilobytes": { "size": MessageValue };
    "rover-size-megabytes": { "size": MessageValue };
    "rover-size-petabytes": { "size": MessageValue };
    "rover-size-terabytes": { "size": MessageValue };
    "rover-sort": {};
    "rover-sort-ascending": {};
    "rover-sort-descending": {};
    "rover-sort-group-date": {};
    "rover-sort-group-kind": {};
    "rover-sort-group-none": {};
    "rover-sort-kind": {};
    "rover-sort-modified": {};
    "rover-sort-name": {};
    "rover-sort-size": {};
    "rover-status-free": { "size": MessageValue };
    "rover-status-items": { "count": MessageValue };
    "rover-status-selected": { "count": MessageValue; "selected": MessageValue };
    "rover-status-selected-size": { "count": MessageValue; "selected": MessageValue; "size": MessageValue };
    "rover-tabs-close": {};
    "rover-terminal-failed": { "error": MessageValue };
    "rover-terminal-missing": {};
    "rover-terminal-no-folder": {};
    "rover-toolbar-parent": {};
    "rover-trash-cloud": {};
    "rover-trash-empty": {};
    "rover-trash-failed": {};
    "rover-trash-home-missing": {};
    "rover-trash-impossible": {};
    "rover-trash-invalid-item": { "item": MessageValue };
    "rover-trash-location": {};
    "rover-trash-origin-unknown": { "path": MessageValue };
    "rover-trash-outside": { "item": MessageValue };
    "rover-trash-restore": {};
    "rover-unlock": {};
    "rover-unlock-key": {};
    "rover-unlock-password": {};
    "rover-unlock-recovery": {};
    "rover-unlock-title": { "name": MessageValue };
    "rover-unlock-vault-title": { "name": MessageValue };
    "rover-unlock-with": {};
    "rover-vault-actions": {};
    "rover-vault-confirm-recovery": {};
    "rover-vault-damaged": {};
    "rover-vault-failed": {};
    "rover-vault-idle": {};
    "rover-vault-idle-after": { "minutes": MessageValue };
    "rover-vault-idle-never": {};
    "rover-vault-in-the-way": {};
    "rover-vault-lock-now": { "name": MessageValue };
    "rover-vault-missing-gocryptfs": {};
    "rover-vault-recovery-safe": {};
    "rover-vault-settings": {};
    "rover-vault-unusual-contents": {};
    "rover-view": {};
    "rover-view-columns": {};
    "rover-view-files": {};
    "rover-view-folder-columns": {};
    "rover-view-grid": {};
    "rover-view-list": {};
    "rover-windows-asleep-description": {};
    "rover-windows-asleep-title": {};
    "rover-windows-failed": { "name": MessageValue };
    "rover-windows-open-read-only": {};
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
    "ui-encryption-checking": {};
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
    "ui-passphrase-confirm": {};
    "ui-passphrase-field": {};
    "ui-passphrase-length": { "min": MessageValue };
    "ui-passphrase-mismatch": {};
    "ui-passphrase-type-again": {};
    "ui-password-hide": {};
    "ui-password-show": {};
    "ui-power-watts": { "watts": MessageValue };
    "ui-recovery-key-check": { "first": MessageValue; "second": MessageValue; "third": MessageValue };
    "ui-recovery-key-check-title": {};
    "ui-recovery-key-checked": {};
    "ui-recovery-key-copied": {};
    "ui-recovery-key-copy": {};
    "ui-recovery-key-copy-failed": {};
    "ui-recovery-key-label": { "key": MessageValue };
    "ui-recovery-key-print": {};
    "ui-recovery-key-print-failed": {};
    "ui-recovery-key-printing": {};
    "ui-recovery-key-save": {};
    "ui-recovery-key-save-failed": {};
    "ui-recovery-key-saved": {};
    "ui-recovery-key-word": { "number": MessageValue };
    "ui-recovery-key-word-wrong": { "number": MessageValue };
    "ui-recovery-key-write": {};
    "ui-recovery-key-write-description": {};
    "ui-recovery-key-write-title": {};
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

export type Changed = {
  uri: string,
  patch: Patch,
};

export type ChooserConfig = {
  mode: ChooserMode,
  title: string,
  acceptLabel: string,
  directory: boolean,
  multiple: boolean,
  currentFolder: string | null,
  currentName: string | null,
  files: string[],
  filters: ChooserFilter[],
  filter: number | null,
  root: string | null,
};

export type ChooserFilter = {
  name: string,
  patterns: string[],
  mimeTypes: string[],
};

export type ChooserMode = "open" | "save" | "saveFiles";

export type Column = {
  id: ColumnId,
  width: number,
  visible: boolean,
};

export type ColumnId = "date" | "size" | "kind";

export type Device = {
  uri: string,
  name: string,
  icon: PlaceIcon,
  /** What can be done to take it away. */
  action: Removal | null,
  /** Whether it holds files of someone else. */
  foreign: boolean,
  disk: boolean,
  space: Space | null,
};

/** A file or folder. */
export type Entry = {
  uri: string,
  name: string,
  icon: PlaceIcon,
  directory: boolean,
  locked: boolean,
  /** An encrypted folder that’s open, with its files showing. */
  unlocked?: boolean,
  archive: boolean,
  look?: FolderLook,
  hidden: boolean,
  kind: string,
  mimeType: string | null,
  thumbnail: string | null,
  size: string | null,
  bytes: number,
  timestamp: number,
  original: string | null,
  location?: string,
  trash?: Trash,
};

/** Why a folder can't be shown. */
export type Failure = { kind: "denied" } | { kind: "missing" } |
/** It's inside this encrypted folder. */
{ kind: "locked"; message: string } | { kind: "disconnected"; message: string } | { kind: "other"; message: string };

export type FileDetails = {
  kind: string,
  mimeType: string | null,
  created: number | null,
  accessed: number | null,
  dimensions: [number, number] | null,
  itemCount: number | null,
  linkTarget: string | null,
};

export type Folder = {
  uri: string,
  address: string,
  parent: Place | null,
  trail: Place[],
  writable: boolean,
};

export type FolderLook = {
  icon: string | null,
  color: string | null,
};

export type GroupBy = "none" | "kind" | "date";

/** What was never chosen is missing. */
export type Layout = {
  sortBy: SortBy | null,
  sortAsc: boolean | null,
  gridSize: number | null,
  showHidden: boolean | null,
  listColumns: Column[] | null,
  groupBy: GroupBy | null,
  detailsOpen: boolean | null,
};

export type Listed = {
  uri: string,
  entries: Entry[],
  error: Failure | null,
};

/** What is known about a file beyond what a folder shows of it. */
export type Metadata = {
  location: string,
  /**
   * Which file it is exactly, for changing what people may do with this one and no other.
   * Missing when nobody can change that here.
   */
  identity: string | null,
  owner: string | null,
  group: string | null,
  mode: number | null,
  /** Where a link leads. */
  target: string | null,
  created: number | null,
  modified: number | null,
  text: Text | null,
  opened: number | null,
  dimensions: [number, number] | null,
  /** Whether a program may run. Missing for other files. */
  allowed: boolean | null,
};

/** What's different about a folder: what left it, then what goes where among the rest. */
export type Patch = {
  gone: string[],
  added: ([number, Entry])[],
};

/** Something people put in the sidebar. */
export type Pin = {
  key: string,
  directory: boolean,
  locked: boolean,
  look: FolderLook | null,
} & Place;

export type Place = {
  uri: string,
  name: string,
  icon: PlaceIcon,
};

/** What folders, drives and files are drawn with. */
export type PlaceIcon = "folder" | "folder-documents" | "folder-download" | "folder-music" | "folder-pictures" | "folder-videos" | "user-home" | "user-trash" | "document-open-recent" | "drive-harddisk" | "media-removable" | "network-workgroup" | "server" | "cloud" | "lock-open" | "smartphone" | "camera" | "text-x-generic" | "image-x-generic" | "audio-x-generic" | "video-x-generic" | "package-x-generic";

export type PreviewOf = "video" | "audio" | "pdf" | "image";

export type Ready = {
  path: string,
  thumbnail: string | null,
  modified: number,
};

export type RemotePicture = {
  index: number,
  /** Where it is now, or nothing when it couldn't be loaded. */
  path: string | null,
};

export type Removal = "eject" | "unmount" | "disconnect";

/** A file on the picture of a folder. */
export type Sample = {
  name: string,
  uri: string,
  mimeType: string | null,
  timestamp: number,
};

/** What a part of a program is, which its color tells. */
export type Shade = "text" | "comment" | "keyword" | "constant" | "string" | "function" | "type";

/** What the frame named `preview` shows now. */
export type Shown =
/** In milliseconds. */
{ kind: "playback"; position: number; duration: number; playing: boolean; muted: boolean } | { kind: "page"; index: number; count: number } | { kind: "failed" };

export type Sidebar = {
  /** Everything in it, in order: the name of a place, or the key of a pin. */
  keys: string[],
  pins: Pin[],
};

/** A first look at a file. */
export type Snippet = {
  details: FileDetails,
  dimensions: [number, number] | null,
  /** In milliseconds. */
  duration: number | null,
  text: Text | null,
  /** Whether the frame named `snippet` shows it. */
  picture: boolean,
};

export type SnippetOf = "video" | "audio" | "pdf" | "text" | "formatted" | "details";

export type SortBy = "name" | "type" | "date" | "size";

export type Space = {
  fraction: number,
  free: string,
  total: string,
};

/** What a part of a text is. */
export type Style = "empty-archive" | "file" | "folder" | "plain" | "body" | "row" | "slide" | "title" | "heading" | "code" | "link" |
/** A picture on this computer. */
"picture" |
/** A picture somewhere else, by its address. */
"remote";

/** What is written in a file. */
export type Text = {
  blocks: ([Style, string])[],
  truncated: boolean,
  /** The first part of a program, in color. */
  lines: (([Shade, string])[])[],
};

export type ThumbnailBatch = {
  items: Ready[],
};

/** Where something in the trash is kept. */
export type Trash = {
  uri: string,
  /** The drive it was deleted from, or nothing for the one with the home folder. */
  root: string,
  deleted: number | null,
};

export type Usage = {
  used: number,
  total: number,
};

export type View = "list" | "grid" | "columns";

export type WindowsDrive = {
  device: string,
  name: string,
  hibernated: boolean,
};
