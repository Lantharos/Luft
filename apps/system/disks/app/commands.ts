// Written by Adler from the app's Rust code.

import { command, event, topic, topicFromSetup, type MessageValue } from "@lantharos/adler";

/** What the files and links that Disks was opened with are about. */
export const openedWith = (files: string[], links: string[]) => command<Opened>("opened_with", { files, links });

/** Measures how full the drives are again. */
export const measureDrives = () => command<void>("measure_drives");

/**
 * Erases a drive and makes one partition on it, with a table that older computers can read when
 * `older`. Gives `false` when somebody declined.
 */
export const formatDrive = (block: string, size: number, older: boolean, format: Format) => command<boolean>("format_drive", { block, size, older, format });

/** Turns a drive off, or ejects it, so that it can be unplugged. */
export const removeDrive = (drive: string, block: string) => command<boolean>("remove_drive", { drive, block });

export const startSelftest = (drive: string, extended: boolean) => command<boolean>("start_selftest", { drive, extended });

export const stopSelftest = (drive: string) => command<boolean>("stop_selftest", { drive });

/** Mounts a partition and gives its folder, or nothing when somebody declined. */
export const mount = (block: string) => command<string | null>("mount", { block });

export const unmount = (block: string) => command<boolean>("unmount", { block });

/** Opens a folder in the app the person uses for it. */
export const openFolder = (path: string) => command<void>("open_folder", { path });

export const renameVolume = (block: string, label: string) => command<boolean>("rename_volume", { block, label });

/** Mounts a partition at `directory` whenever the computer starts, or stops doing so without one. */
export const mountAtStartup = (block: string, directory: string | null, readOnly: boolean) => command<boolean>("mount_at_startup", { block, directory, read_only: readOnly });

/** Whether the file system is undamaged, or nothing when somebody declined. */
export const checkVolume = (block: string) => command<boolean | null>("check_volume", { block });

export const repairVolume = (block: string) => command<boolean>("repair_volume", { block });

export const formatVolume = (block: string, format: Format) => command<boolean>("format_volume", { block, format });

export const deletePartition = (block: string) => command<boolean>("delete_partition", { block });

/**
 * Unlocks a partition with a passphrase, or the one that’s remembered without one. What’s done is
 * `false` when there’s no key for it.
 */
export const unlock = (block: string, passphrase: string | null, remember: boolean) => command<Outcome<boolean> | null>("unlock", { block, passphrase, remember });

export const lock = (block: string) => command<boolean>("lock", { block });

export const changePassphrase = (block: string, current: string, next: string) => command<Outcome<null> | null>("change_passphrase", { block, current, next });

export const remembersPassphrase = (block: string) => command<boolean>("remembers_passphrase", { block });

export const forgetPassphrase = (block: string) => command<void>("forget_passphrase", { block });

/** Whether a partition can be encrypted, and how. */
export const checkEncryption = (block: string) => command<DriveCheck>("check_encryption", { block });

export const newRecoveryKey = () => command<string>("new_recovery_key");

/** Starts encrypting a partition with what’s on it. */
export const encrypt = (block: string, recoveryKey: string, passphrase: string, autoUnlock: boolean) => command<boolean>("encrypt", { block, recovery_key: recoveryKey, passphrase, auto_unlock: autoUnlock });

/** Formats a partition as an encrypted one. */
export const formatEncrypted = (block: string, format: Format, recoveryKey: string, autoUnlock: boolean) => command<boolean>("format_encrypted", { block, format, recovery_key: recoveryKey, auto_unlock: autoUnlock });

/** Starts decrypting a partition with what’s on it. */
export const decrypt = (block: string, unlock: string) => command<Outcome<null> | null>("decrypt", { block, unlock });

export const setUpUnlocking = (block: string, unlock: string, recoveryKey: string, autoUnlock: boolean) => command<Outcome<null> | null>("set_up_unlocking", { block, unlock, recovery_key: recoveryKey, auto_unlock: autoUnlock });

export const pauseEncryption = (uuid: string) => command<void>("pause_encryption", { uuid });

export const resumeEncryption = (uuid: string, unlock: string) => command<Outcome<null> | null>("resume_encryption", { uuid, unlock });

export const showRecoveryKey = (uuid: string) => command<string>("show_recovery_key", { uuid });

/** Saves a recovery key as a file, and gives `false` when nobody chose one. */
export const saveRecoveryKey = (key: string, name: string) => command<boolean>("save_recovery_key", { key, name });

export const printRecoveryKey = (key: string, name: string) => command<boolean>("print_recovery_key", { key, name });

/** Where images are saved unless somebody chooses another folder. */
export const imageFolder = () => command<string>("image_folder");

export const chooseImageFolder = (folder: string) => command<string | null>("choose_image_folder", { folder });

export const chooseImage = () => command<ChosenImage | null>("choose_image");

/** Begins to save a drive or a partition as a new file at `path`. */
export const saveImage = (block: string, path: string) => command<boolean>("save_image", { block, path });

/** Begins to put the image at `path` on a drive or a partition. */
export const writeImage = (block: string, path: string) => command<boolean>("write_image", { block, path });

/** Stops the image that’s being saved or written, and waits until that’s cleaned up. */
export const stopImage = () => command<void>("stop_image");

/** Forgets an image that’s finished. */
export const dismissImage = () => command<void>("dismiss_image");

/** Makes the changes of a plan one after another. */
export const carryOut = (plan: Plan, progress: (value: PlanProgress) => void) => command<Carried>("carry_out", { plan, progress });

/** Stops the partition that’s being copied. */
export const stopCopy = () => command<void>("stop_copy");

/** The block of the partition that starts at a place, if there’s one. */
export const partitionAt = (place: Place) => command<string | null>("partition_at", { place });

/** Finishes a move that was cut short. */
export const finishMove = (id: string, progress: (value: MoveProgress) => void) => command<boolean>("finish_move", { id, progress });

/** Removes another system, and gives its space to Luft where that’s next to it. */
export const removeSystem = (id: string, progress: (value: SystemStep) => void) => command<Removed | null>("remove_system", { id, progress });

/** Lets Luft take the free space after it. */
export const growLuft = (unlock: string) => command<Outcome<number> | null>("grow_luft", { unlock });

/** What has to happen before Luft can take the free space at `offset`. */
export const previewGift = (offset: number) => command<LuftGift>("preview_gift", { offset });

/** Gives the free space at `offset` to Luft, and moves a partition that’s in the way. */
export const giveToLuft = (offset: number, progress: (value: MoveProgress) => void) => command<LuftGiven | null>("give_to_luft", { offset, progress });

/** Gives the space that Meet Luft took back to the partition it’s from. */
export const giveBack = (block: string, size: number) => command<boolean>("give_back", { block, size });

/** Begins to measure a folder. */
export const measureFolder = (folder: string) => command<SpaceUpdate>("measure_folder", { folder });

/** Begins to measure Luft’s own drive by its parts. */
export const measureLuft = () => command<SpaceUpdate>("measure_luft");

/** Looks at a folder in the one that’s measured, by the names on the way to it. */
export const viewFolder = (path: string[]) => command<SpaceUpdate>("view_folder", { path });

export const moveToTrash = (path: string[]) => command<SpaceUpdate>("move_to_trash", { path });

export const cleanUp = (what: Cleanup) => command<void>("clean_up", { what });

/** Shows something that was measured in the file manager. */
export const showInFiles = (path: string[]) => command<void>("show_in_files", { path });

export const stopMeasuring = () => command<void>("stop_measuring");

/** Every drive of the computer. */
export const drives = topic<Drive[]>("drives");

/** The file systems that can be made here. */
export const formats = topic<Support[]>("formats");

/** How Luft protects the drives it keeps keys for. */
export const protection = topic<Protection>("protection");

/** The disk image that’s being saved or written, or was until just now. */
export const image = topic<ImageProgress | null>("image");

/** The moves that were cut short and can be finished. */
export const interrupted = topic<InterruptedMove[]>("interrupted");

/** What was measured last of a folder. */
export const space = topic<SpaceUpdate>("space");

/** Where the drive Luft runs from is mounted whole. */
export const sysroot = topicFromSetup<string>("sysroot");

/** The other systems on this computer. */
export const systems = topic<OtherSystem[]>("systems");

/** Why a disk image couldn’t be saved or written to the end. */
export const onImageFailed = event<string>("image-failed");

declare module "@lantharos/adler" {
  interface AppMessages {
    "disks-action-copy": {};
    "disks-action-delete": {};
    "disks-action-details": {};
    "disks-action-drive-details": {};
    "disks-action-edit": {};
    "disks-action-encrypt": {};
    "disks-action-encryption": {};
    "disks-action-forget": {};
    "disks-action-format": {};
    "disks-action-format-drive": {};
    "disks-action-lock": {};
    "disks-action-mount": {};
    "disks-action-open": {};
    "disks-action-passphrase": {};
    "disks-action-pause": {};
    "disks-action-rename": {};
    "disks-action-resize": {};
    "disks-action-restore-image": {};
    "disks-action-resume": {};
    "disks-action-save-image": {};
    "disks-action-unlock": {};
    "disks-action-unmount": {};
    "disks-admin-needed": {};
    "disks-apply-changes": { "count": MessageValue };
    "disks-apply-final": {};
    "disks-apply-final-copies": {};
    "disks-apply-final-moves": {};
    "disks-apply-final-unmounts": {};
    "disks-apply-passphrase": { "name": MessageValue };
    "disks-back": {};
    "disks-cancel": {};
    "disks-check": {};
    "disks-check-found": { "state": MessageValue };
    "disks-check-repair": {};
    "disks-clean-caches": {};
    "disks-clean-caches-action": {};
    "disks-clean-caches-description": { "size": MessageValue };
    "disks-clean-downloads": {};
    "disks-clean-downloads-action": {};
    "disks-clean-downloads-description": { "count": MessageValue; "size": MessageValue };
    "disks-clean-trash": {};
    "disks-clean-trash-action": {};
    "disks-clean-trash-description": { "size": MessageValue };
    "disks-close": {};
    "disks-continue": {};
    "disks-copied": { "name": MessageValue };
    "disks-delete-action": {};
    "disks-delete-description": { "size": MessageValue; "drive": MessageValue };
    "disks-delete-title": { "name": MessageValue };
    "disks-details-access": {};
    "disks-details-contents-uuid": {};
    "disks-details-device": {};
    "disks-details-encrypted": { "filesystem": MessageValue };
    "disks-details-format": {};
    "disks-details-holds": {};
    "disks-details-holds-files": {};
    "disks-details-holds-system": {};
    "disks-details-kind": {};
    "disks-details-locked": {};
    "disks-details-model": {};
    "disks-details-mounted-at": {};
    "disks-details-partition": {};
    "disks-details-partition-name": {};
    "disks-details-partition-number": { "number": MessageValue; "device": MessageValue };
    "disks-details-partition-type": {};
    "disks-details-read-only": {};
    "disks-details-serial": {};
    "disks-details-size": {};
    "disks-details-size-bytes": { "count": MessageValue; "size": MessageValue };
    "disks-details-startup": {};
    "disks-details-startup-off": {};
    "disks-details-table": {};
    "disks-details-table-kind": { "table": MessageValue };
    "disks-details-uuid": {};
    "disks-discard-action": {};
    "disks-discard-description": {};
    "disks-discard-title": {};
    "disks-done": {};
    "disks-drive-eject": {};
    "disks-drive-kind": { "kind": MessageValue };
    "disks-drive-remove": {};
    "disks-drive-summary": { "kind": MessageValue; "size": MessageValue };
    "disks-drives": {};
    "disks-editor-apply": {};
    "disks-editor-delete": {};
    "disks-editor-erase-as": { "filesystem": MessageValue };
    "disks-editor-exact": {};
    "disks-editor-exact-title": { "name": MessageValue };
    "disks-editor-exact.tooltip": {};
    "disks-editor-format": {};
    "disks-editor-free-after": {};
    "disks-editor-free-after-label": {};
    "disks-editor-free-before": {};
    "disks-editor-free-before-label": {};
    "disks-editor-keep": {};
    "disks-editor-keep-editing": {};
    "disks-editor-mbr-full": {};
    "disks-editor-name": {};
    "disks-editor-new-partition": {};
    "disks-editor-no-filesystem": {};
    "disks-editor-note-before-system": {};
    "disks-editor-note-converting": {};
    "disks-editor-note-locked": {};
    "disks-editor-note-mount": {};
    "disks-editor-note-system-fixed": {};
    "disks-editor-note-unknown-contents": {};
    "disks-editor-note-unmounts": {};
    "disks-editor-open": {};
    "disks-editor-outcome": { "state": MessageValue };
    "disks-editor-settings": {};
    "disks-editor-settings-name": {};
    "disks-editor-settings-name-label": {};
    "disks-editor-settings-name-none": {};
    "disks-editor-settings-type": {};
    "disks-editor-settings-type-label": {};
    "disks-editor-size": {};
    "disks-editor-size-exact": { "label": MessageValue };
    "disks-editor-size-range": { "min": MessageValue; "max": MessageValue };
    "disks-editor-size-unit": {};
    "disks-editor-table-full": {};
    "disks-editor-undo": {};
    "disks-encrypt-blocked": { "name": MessageValue };
    "disks-encrypt-description": {};
    "disks-encrypt-finish": {};
    "disks-encrypt-finish-reformat": {};
    "disks-encrypt-key": {};
    "disks-encrypt-key-description": {};
    "disks-encrypt-ready": {};
    "disks-encrypt-ready-reformat": {};
    "disks-encrypt-reformat": { "name": MessageValue };
    "disks-encrypt-reformat-description": {};
    "disks-encrypt-summary-auto": { "drive": MessageValue };
    "disks-encrypt-summary-background": {};
    "disks-encrypt-summary-erased": { "name": MessageValue };
    "disks-encrypt-summary-formatted": {};
    "disks-encrypt-summary-keep-on": { "drive": MessageValue };
    "disks-encrypt-summary-until-done": {};
    "disks-encrypt-title": { "name": MessageValue };
    "disks-encrypt-unlock": {};
    "disks-encrypt-use-passphrase": {};
    "disks-encrypt-use-passphrase.hint": { "drive": MessageValue };
    "disks-encryption-auto-unlock": {};
    "disks-encryption-auto-unlock.hint": { "drive": MessageValue };
    "disks-encryption-forget": {};
    "disks-encryption-key-prompt": {};
    "disks-encryption-own-key-prompt": {};
    "disks-encryption-passphrase": {};
    "disks-encryption-passphrase-change": {};
    "disks-encryption-passphrase.hint": {};
    "disks-encryption-paused": { "progress": MessageValue };
    "disks-encryption-progress": { "progress": MessageValue };
    "disks-encryption-progress-hours": { "count": MessageValue; "progress": MessageValue };
    "disks-encryption-progress-minutes": { "count": MessageValue; "progress": MessageValue };
    "disks-encryption-progress-seconds": { "progress": MessageValue };
    "disks-encryption-recovery-key": {};
    "disks-encryption-recovery-key-new": {};
    "disks-encryption-recovery-key-show": {};
    "disks-encryption-recovery-key.hint": {};
    "disks-encryption-row-paused": { "change": MessageValue };
    "disks-encryption-row-running": { "change": MessageValue; "progress": MessageValue };
    "disks-encryption-row-waiting": { "change": MessageValue };
    "disks-encryption-saved": {};
    "disks-encryption-saved.hint": {};
    "disks-encryption-title": { "name": MessageValue };
    "disks-encryption-title-decrypting": { "name": MessageValue };
    "disks-encryption-title-encrypting": { "name": MessageValue };
    "disks-encryption-turn-off": {};
    "disks-encryption-turn-off-description": {};
    "disks-encryption-turn-off-more": {};
    "disks-encryption-turn-off-title": { "name": MessageValue };
    "disks-encryption-unavailable": {};
    "disks-encryption-waiting": { "progress": MessageValue };
    "disks-encryption-wrong-key": {};
    "disks-encryption-wrong-own-key": {};
    "disks-filesystem-encrypted": {};
    "disks-filesystem-none": {};
    "disks-filesystem-swap": {};
    "disks-filesystem-unknown": {};
    "disks-finish-move-action": {};
    "disks-finish-move-description": { "drive": MessageValue };
    "disks-finish-move-description-unnamed": {};
    "disks-finish-move-moving": {};
    "disks-finish-move-title": { "name": MessageValue };
    "disks-flag-bootable": {};
    "disks-flag-bootable.description": {};
    "disks-flag-firmware": {};
    "disks-flag-firmware.description": {};
    "disks-flag-hidden": {};
    "disks-flag-hidden.description": {};
    "disks-flag-legacy-boot": {};
    "disks-flag-legacy-boot.description": {};
    "disks-flag-no-automount": {};
    "disks-flag-no-automount.description": {};
    "disks-format-action": {};
    "disks-format-drive-loss": { "drive": MessageValue; "size": MessageValue };
    "disks-format-drive-title": {};
    "disks-format-encrypt": {};
    "disks-format-encrypt.tooltip": {};
    "disks-format-filesystem": {};
    "disks-format-needs": { "filesystem": MessageValue; "missing": MessageValue };
    "disks-format-needs-software": { "filesystem": MessageValue };
    "disks-format-older": {};
    "disks-format-older.tooltip": {};
    "disks-format-overwrite": {};
    "disks-format-overwrite.tooltip": {};
    "disks-format-partition-loss": { "name": MessageValue; "drive": MessageValue };
    "disks-format-partition-title": {};
    "disks-format-purpose": {};
    "disks-format-purpose-everywhere": {};
    "disks-format-purpose-linux": {};
    "disks-format-purpose-other": {};
    "disks-free": { "size": MessageValue };
    "disks-free-give-luft": {};
    "disks-free-short": {};
    "disks-free-space": {};
    "disks-give-action": {};
    "disks-give-copied": { "copied": MessageValue; "total": MessageValue };
    "disks-give-grown": { "size": MessageValue };
    "disks-give-key": {};
    "disks-give-move-first": { "name": MessageValue; "size": MessageValue };
    "disks-give-move-first-keep-on": { "name": MessageValue };
    "disks-give-moving": {};
    "disks-give-now": {};
    "disks-give-refused": {};
    "disks-give-title": { "size": MessageValue };
    "disks-health-advice-failing": {};
    "disks-health-advice-sectors": { "count": MessageValue };
    "disks-health-advice-warning": {};
    "disks-health-full-test": {};
    "disks-health-full-test.tooltip": {};
    "disks-health-powered-on": {};
    "disks-health-quick-test": {};
    "disks-health-quick-test.tooltip": {};
    "disks-health-sectors": {};
    "disks-health-selftest": {};
    "disks-health-selftest-never": {};
    "disks-health-selftest-running": {};
    "disks-health-selftest-running-progress": { "progress": MessageValue };
    "disks-health-stop-test": {};
    "disks-health-temperature": {};
    "disks-health-title": { "state": MessageValue };
    "disks-image-copied": { "size": MessageValue };
    "disks-image-file": {};
    "disks-image-folder": {};
    "disks-image-progress": { "direction": MessageValue; "finished": MessageValue };
    "disks-image-progress-rate": { "copied": MessageValue; "total": MessageValue; "rate": MessageValue };
    "disks-image-progress-total": { "copied": MessageValue; "total": MessageValue };
    "disks-image-save-title": {};
    "disks-image-write-confirm": { "name": MessageValue; "drive": MessageValue };
    "disks-image-write-loss": { "drive": MessageValue; "size": MessageValue; "image": MessageValue };
    "disks-image-write-none": { "size": MessageValue };
    "disks-image-write-title": { "name": MessageValue };
    "disks-job": { "operation": MessageValue };
    "disks-job-progress": { "operation": MessageValue; "progress": MessageValue };
    "disks-keep-on": {};
    "disks-key-ctrl": {};
    "disks-make-partition": {};
    "disks-more": { "name": MessageValue };
    "disks-name": {};
    "disks-name-limit": { "limit": MessageValue };
    "disks-new-partition": {};
    "disks-no-drives": {};
    "disks-no-partitions": {};
    "disks-partition-numbered": { "number": MessageValue };
    "disks-partition-type-apple-apfs": {};
    "disks-partition-type-apple-hfs": {};
    "disks-partition-type-bios-boot": {};
    "disks-partition-type-efi": {};
    "disks-partition-type-extended": {};
    "disks-partition-type-linux": {};
    "disks-partition-type-linux-boot": {};
    "disks-partition-type-linux-data": {};
    "disks-partition-type-linux-encrypted": {};
    "disks-partition-type-linux-home": {};
    "disks-partition-type-linux-lvm": {};
    "disks-partition-type-linux-root": {};
    "disks-partition-type-linux-swap": {};
    "disks-partition-type-luft-state": {};
    "disks-partition-type-microsoft-data": {};
    "disks-partition-type-microsoft-reserved": {};
    "disks-partition-type-ntfs-exfat": {};
    "disks-partition-type-windows-recovery": {};
    "disks-partitions": {};
    "disks-passphrase": {};
    "disks-passphrase-change-action": {};
    "disks-passphrase-change-title": { "name": MessageValue };
    "disks-passphrase-confirm": {};
    "disks-passphrase-current": {};
    "disks-passphrase-current-wrong": {};
    "disks-passphrase-mismatch": {};
    "disks-passphrase-new": {};
    "disks-passphrase-new-confirm": {};
    "disks-paste": { "name": MessageValue };
    "disks-paste-needs": { "name": MessageValue; "size": MessageValue };
    "disks-plan-change": { "name": MessageValue; "changes": MessageValue };
    "disks-plan-change-flags": {};
    "disks-plan-change-label": { "label": MessageValue };
    "disks-plan-change-label-remove": {};
    "disks-plan-change-name": { "name": MessageValue };
    "disks-plan-change-name-clear": {};
    "disks-plan-change-type": { "type": MessageValue };
    "disks-plan-copy": { "name": MessageValue; "drive": MessageValue };
    "disks-plan-copy-here": { "name": MessageValue };
    "disks-plan-create": { "size": MessageValue; "filesystem": MessageValue };
    "disks-plan-create-empty": { "size": MessageValue };
    "disks-plan-create-empty-named": { "size": MessageValue; "name": MessageValue };
    "disks-plan-create-named": { "size": MessageValue; "filesystem": MessageValue; "name": MessageValue };
    "disks-plan-delete": { "name": MessageValue; "size": MessageValue };
    "disks-plan-format": { "name": MessageValue; "filesystem": MessageValue };
    "disks-plan-format-named": { "name": MessageValue; "filesystem": MessageValue; "label": MessageValue };
    "disks-plan-grow": { "name": MessageValue; "change": MessageValue };
    "disks-plan-loss-erased": { "name": MessageValue; "size": MessageValue };
    "disks-plan-move": { "direction": MessageValue; "sizing": MessageValue; "name": MessageValue; "distance": MessageValue; "change": MessageValue };
    "disks-plan-shrink": { "name": MessageValue; "change": MessageValue };
    "disks-reclaim": {};
    "disks-reclaim-caches": {};
    "disks-reclaim-caches-action": {};
    "disks-reclaim-caches.description": {};
    "disks-reclaim-downloads": {};
    "disks-reclaim-downloads-action": {};
    "disks-reclaim-downloads-none": {};
    "disks-reclaim-downloads.description": { "count": MessageValue };
    "disks-reclaim-largest": {};
    "disks-reclaim-largest-trash": {};
    "disks-reclaim-old-downloads": {};
    "disks-reclaim-trash": {};
    "disks-reclaim-trash-action": {};
    "disks-reclaim-trash.description": {};
    "disks-recovery-key-description": {};
    "disks-recovery-key-title": { "name": MessageValue };
    "disks-remember": {};
    "disks-remove-action": { "name": MessageValue };
    "disks-remove-bitlocker": {};
    "disks-remove-copy-first": {};
    "disks-remove-deleted-files": {};
    "disks-remove-free-windows": { "size": MessageValue };
    "disks-remove-give-back": {};
    "disks-remove-key": {};
    "disks-remove-open": {};
    "disks-remove-system": { "name": MessageValue };
    "disks-remove-title": { "phase": MessageValue; "name": MessageValue };
    "disks-rename-action": {};
    "disks-rename-title": { "name": MessageValue };
    "disks-restore-action": {};
    "disks-restore-drive": { "drive": MessageValue; "size": MessageValue; "image": MessageValue };
    "disks-restore-partition": { "name": MessageValue; "drive": MessageValue; "image": MessageValue };
    "disks-restore-title": { "name": MessageValue };
    "disks-save": {};
    "disks-segment": { "name": MessageValue; "size": MessageValue };
    "disks-segment.tooltip": { "name": MessageValue; "size": MessageValue };
    "disks-selftest-passed": {};
    "disks-selftest-problems": {};
    "disks-selftest-stopped": {};
    "disks-space-empty": {};
    "disks-space-folders": {};
    "disks-space-measuring": { "count": MessageValue };
    "disks-space-measuring-part": {};
    "disks-space-part-apps": {};
    "disks-space-part-apps.description": {};
    "disks-space-part-files": {};
    "disks-space-part-files.description": {};
    "disks-space-part-luft": {};
    "disks-space-part-luft.description": {};
    "disks-space-part-older-luft": {};
    "disks-space-part-older-luft.description": {};
    "disks-space-part-other": {};
    "disks-space-part-other.description": {};
    "disks-space-part-update": {};
    "disks-space-part-update.description": {};
    "disks-space-refresh": {};
    "disks-space-show": {};
    "disks-space-small-files": { "count": MessageValue };
    "disks-space-smaller-items": { "count": MessageValue };
    "disks-space-total": { "count": MessageValue; "size": MessageValue };
    "disks-space-trash": {};
    "disks-space-unreadable": { "count": MessageValue };
    "disks-space-using": {};
    "disks-space-version": { "version": MessageValue };
    "disks-space-version-nightly": { "version": MessageValue; "number": MessageValue };
    "disks-space-view": {};
    "disks-space-view-list": {};
    "disks-space-view-map": {};
    "disks-startup-enabled": {};
    "disks-startup-folder": {};
    "disks-startup-folder-invalid": {};
    "disks-startup-read-only": {};
    "disks-startup-title": { "name": MessageValue };
    "disks-still-working": {};
    "disks-still-working-description": { "work": MessageValue };
    "disks-still-working-keep": {};
    "disks-still-working-stop": {};
    "disks-stop": {};
    "disks-system-part-labelled": { "system": MessageValue; "label": MessageValue };
    "disks-system-part-meet-box": {};
    "disks-system-part-meet-startup": {};
    "disks-system-part-meet-try": {};
    "disks-system-part-recovery": {};
    "disks-system-part-reserved": {};
    "disks-system-startup-files": { "name": MessageValue };
    "disks-system-step-grow": {};
    "disks-trash-action": {};
    "disks-trash-description": { "kind": MessageValue; "size": MessageValue };
    "disks-trash-title": { "name": MessageValue };
    "disks-typed-name": { "name": MessageValue };
    "disks-typed-name-label": {};
    "disks-unlock-title": { "name": MessageValue };
    "disks-unlock-wrong": {};
    "disks-untitled": {};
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

export type Amount = {
  size: number,
  items: number,
  measured: boolean,
};

/** How a plan ended. */
export type Carried = { kind: "done" } |
/** Somebody declined or stopped it before anything was changed. */
{ kind: "unchanged" } |
/** Nothing was changed, since a passphrase doesn't open its partition. */
{ kind: "wrongPassphrase"; key: string } |
/** Somebody stopped a copy. What came before it is done. */
{ kind: "stopped" } |
/** Somebody declined to give a password partway. */
{ kind: "declined" };

/** A disk image to write to a drive. */
export type ChosenImage = {
  path: string,
  name: string,
  size: number,
};

export type Cleanup = "trash" | "downloads" | "caches";

export type Drive = {
  id: string,
  block: string,
  device: string,
  name: string,
  model: string,
  serial: string,
  size: number,
  kind: DriveKind,
  removable: boolean,
  canPowerOff: boolean,
  system: boolean,
  readOnly: boolean,
  table: PartitionTable | null,
  extended: Span | null,
  segments: Segment[],
  luft: LuftRoom[],
  health: Health | null,
  job: Job | null,
};

export type DriveCheck = {
  method: EncryptionMethod,
  checks: EncryptionCheck[],
  autoUnlock: string,
};

export type DriveEncryption = {
  state: EncryptionState,
  change: EncryptionChange | null,
  progress: number,
  remaining: number,
  autoUnlock: boolean,
  recoveryKeyStored: boolean,
};

export type DriveKind = "nvme" | "ssd" | "hdd" | "usb" | "card" | "optical" | "image";

export type Encryption = {
  kind: string,
  cleartext: Volume | null,
};

export type EncryptionChange = "encrypt" | "decrypt";

export type EncryptionCheck = {
  id: string,
  passed: boolean,
  sentence: string,
};

export type EncryptionMethod = "in-place" | "reformat" | "none";

export type EncryptionState = "encrypting" | "decrypting" | "paused" | "waiting" | "on" | "off";

export type Filesystem = "ext4" | "btrfs" | "exfat" | "ntfs" | "vfat" | "xfs" | "f2fs" | "swap";

export type Format = {
  filesystem: Filesystem,
  label: string,
  passphrase?: string | null,
  remember: boolean,
  erase: boolean,
};

export type GiveBack = {
  block: string,
  name: string,
  size: number,
};

export type Health = {
  state: HealthState,
  temperature: number | null,
  powerOnHours: number | null,
  badSectors: number,
  warnings: string[],
  selftest: Selftest,
};

export type HealthState = "good" | "warning" | "failing";

/** How much of a disk image is saved, or written to a drive. */
export type ImageProgress = {
  /** The drive or partition it's about. */
  block: string,
  restoring: boolean,
  copied: number,
  total: number,
  /** How many bytes are copied in a second. */
  rate: number,
  finished: boolean,
};

/** A move that was cut short and can be finished. */
export type InterruptedMove = {
  id: string,
  drive: string,
  label: string,
};

export type Job = {
  operation: string,
  progress: number | null,
};

export type LargeFile = {
  path: string[],
  size: number,
};

export type LuftGift = { kind: "ready" } | { kind: "move-first"; name: string; size: number } | { kind: "refused"; reason: string };

export type LuftGiven = { kind: "grown"; bytes: number } | { kind: "needs-key"; message: string };

export type LuftReach = { kind: "after" } | { kind: "apart"; between: string[] };

export type LuftRoom = {
  offset: number,
  size: number,
  reach: LuftReach,
};

export type MoveProgress = {
  copied: number,
  total: number,
};

/** What Disks was opened to show. */
export type Opened = {
  target: Target | null,
  image: ChosenImage | null,
  /** The folder to measure. */
  space: string | null,
  /** The other system to remove. */
  system: string | null,
  /** Whether to give free space to Luft. */
  luft: boolean,
};

/** An encrypted partition, and the passphrase that was typed for it. */
export type Opening = {
  key: string,
  passphrase?: string | null,
};

export type OtherSystem = {
  id: string,
  kind: SystemKind,
  name: string,
  drive: string,
  size: number,
  parts: SystemPart[],
  startups: SystemStartup[],
  bitlocker: boolean,
  files: string | null,
};

export type Outcome<T> = ({ done: T }) & { wrongKey?: never } | ({ wrongKey: string }) & { done?: never };

/**
 * A part of Luft's drive, named for people. Only `Files` can be opened, at `path` in the scan.
 * `Luft` has the running version, such as 1.2-nightly.27, when the updater knows it.
 */
export type Part = {
  kind: PartKind,
  size: number,
  measured: boolean,
  path: string[],
  version: string | null,
};

export type PartKind = "files" | "apps" | "luft" | "olderLuft" | "update" | "other";

export type PartRole = "system" | "reserved" | "recovery" | "meet";

export type PartitionTable = "gpt" | "dos";

/**
 * Where a partition starts on its drive. That stays the same when others go, unlike the number
 * and the block of one inside an extended partition.
 */
export type Place = {
  table: string,
  offset: number,
};

/** Changes to the partitions of a drive, in the order they're made. */
export type Plan = {
  /** The drive, by its block. */
  table: string,
  /** The partitions that are there before anything changes. */
  partitions: PlannedPartition[],
  /** The encrypted partitions that get another size. */
  encrypted: Opening[],
  steps: PlanStep[],
};

export type PlanChange = { kind: "create"; offset: number; size: number; type: string; name: string; flags: number[]; filesystem: string; label: string;
/** The partition it becomes a copy of. */
source?: Place | null } | { kind: "delete" } | { kind: "place"; offset: number; size: number } | { kind: "format"; filesystem: string; label: string } | { kind: "change"; type?: string | null; name?: string | null; flags?: number[] | null; label?: string | null };

export type PlanProgress =
/** The next step began. */
({ kind: "began"; step: number }) & { key?: never; offset?: never } |
/** A partition is being copied or moved. */
{
  kind: "copied",
} & MoveProgress |
/** A partition is somewhere else now, or just came to be. */
({ kind: "placed"; key: string; offset: number }) & { step?: never };

/** One change to the partition that goes by `key` in the plan. */
export type PlanStep = {
  key: string,
} & PlanChange;

export type PlannedPartition = {
  key: string,
  offset: number,
};

export type Protection = {
  available: boolean,
  autoUnlock: string,
  drives: { [key in string]: DriveEncryption },
};

export type Reclaim = {
  trash: Amount | null,
  downloads: Amount | null,
  caches: Amount | null,
  largest: LargeFile[],
};

export type Removed = {
  grown: number,
  needsKey: boolean,
  drive: string,
  free: Space | null,
  giveBack: GiveBack | null,
};

export type Segment = {
  kind: "volume",
} & Volume | { kind: "free"; offset: number; size: number };

export type Selftest = {
  status: string,
  remaining: number | null,
};

export type Space = {
  offset: number,
  size: number,
};

export type SpaceItem = { kind: "dir"; name: string; size: number; items: number; done: boolean; inner: number[] } | { kind: "file"; name: string; size: number } | { kind: "other"; count: number; size: number };

/** How far the measuring of a folder is, and what’s in the one that’s looked at. */
export type SpaceUpdate = {
  scan: number,
  root: string,
  view: SpaceView | null,
  scanning: boolean,
  totalItems: number,
  totalSize: number,
  unreadable: number,
  seconds: number,
  reclaim: Reclaim | null,
  parts: Part[] | null,
};

export type SpaceView = {
  path: string[],
  size: number,
  items: number,
  done: boolean,
  children: SpaceItem[],
  hiddenCount: number,
  hiddenSize: number,
};

export type Span = {
  offset: number,
  size: number,
};

export type Startup = {
  directory: string,
  options: string,
};

/** Whether a filesystem can be made and resized here. */
export type Support = {
  filesystem: Filesystem,
  available: boolean,
  missing: string,
  resize: number,
};

export type SystemKind = "windows" | "linux";

export type SystemPart = {
  block: string,
  device: string,
  size: number,
  role: PartRole,
  label: string,
  filesystem: string,
};

export type SystemStartup = {
  folder: string,
  entries: string[],
};

export type SystemStep = { kind: "startup" } | { kind: "partition"; block: string } | { kind: "grow" };

/** A drive, or a partition on it. */
export type Target = {
  drive: string,
  block: string | null,
};

export type Volume = {
  block: string,
  device: string,
  number: number | null,
  offset: number,
  size: number,
  label: string,
  usage: string,
  fsType: string,
  uuid: string,
  mountPoints: string[],
  used: number | null,
  swapActive: boolean,
  system: boolean,
  partitionType: string | null,
  partitionName: string,
  partitionUuid: string,
  flags: number[],
  logical: boolean,
  encryption: Encryption | null,
  startup: Startup | null,
  job: Job | null,
};
