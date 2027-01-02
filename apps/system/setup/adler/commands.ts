// Written by Adler from the app's Rust code.

import { command, event, topic, topicFromSetup, type MessageValue } from "@lantharos/adler";

/** Looks at every drive, and at what the systems on them are set to. */
export const survey = () => command<Survey>("survey");

export const install = (plan: InstallPlan) => command<void>("install", { plan });

/** Opens what was packed in Windows with the code Meet Luft showed there. */
export const openMovingBox = (code: string) => command<MovingBox>("open_moving_box", { code });

export const configure = (regional: Regional) => command<void>("configure", { regional });

export const createAccount = (account: Account) => command<void>("create_account", { account });

/** Makes the computer its owner’s, which restarts it. */
export const claim = (regional: Regional, account: Account) => command<void>("claim", { regional, account });

export const setNetworkType = (connection: string, kind: NetworkType) => command<void>("set_network_type", { connection, kind });

export const finishFirstBoot = () => command<void>("finish_first_boot");

export const leaveToOwner = () => command<void>("leave_to_owner");

/** Readies Luft’s key for Secure Boot, and gives the code the next start asks for. */
export const enrollSigningKey = () => command<string>("enroll_signing_key");

export const openDisks = () => command<void>("open_disks");

export const restart = () => command<void>("restart");

export const shutDown = () => command<void>("shut_down");

/** The keyboards and time zones there are, in the language in use. */
export const catalog = () => command<Catalog>("catalog");

/** What a keyboard’s letter keys type, from the top left. */
export const letters = (layout: string, variant: string) => command<string>("letters", { layout, variant });

/** The time zone the network says this computer is in, when it’s online. */
export const locate = () => command<string | null>("locate");

export const setKeyboard = (layout: string, variant: string) => command<void>("set_keyboard", { layout, variant });

export const setZone = (zone: string) => command<void>("set_zone", { zone });

/** Has Setup and everything else on this computer speak a language, given as its locale. */
export const useLanguage = (locale: string) => command<void>("use_language", { locale });

/** The country this computer is in, when nobody chose whose formats to follow yet. */
export const countryWithoutFormats = () => command<string | null>("country_without_formats");

export const setFormats = (region: string) => command<void>("set_formats", { region });

/** Looks for networks and keeps them up to date until they’re closed. */
export const openNetworks = () => command<void>("open_networks");

export const closeNetworks = () => command<void>("close_networks");

export const setWifi = (enabled: boolean) => command<void>("set_wifi", { enabled });

export const joinWifi = (join: Join) => command<void>("join_wifi", { join });

/** Connects to a network the computer knows already. */
export const activateWifi = (connection: string, device: string) => command<void>("activate_wifi", { connection, device });

/** Finds the organization a code belongs to. */
export const joinWithCode = (code: string) => command<Joining>("join_with_code", { code });

/** Makes a new recovery key. */
export const recoveryKey = () => command<string>("recovery_key");

/** Prints the key, unless the person decides not to. */
export const printKey = (key: string) => command<boolean>("print_key", { key });

/** Writes the key on a drive. */
export const saveKey = (key: string, block: string) => command<void>("save_key", { key, block });

export const fingerprints = () => command<Fingerprints | null>("fingerprints");

/** Has the reader learn a finger, and says how each touch went. */
export const addFingerprint = (finger: string, progress: (value: EnrollProgress) => void) => command<void>("add_fingerprint", { finger, progress });

export const stopFingerprint = () => command<void>("stop_fingerprint");

/** Waits until a security key is plugged in. */
export const waitForSecurityKey = () => command<FoundSecurityKey>("wait_for_security_key");

/** Adds the security key, and says each time it wants to be touched. */
export const addSecurityKey = (pin: string, touch: (value: number) => void) => command<SignInChange>("add_security_key", { pin, touch });

/** This computer, as it is when Setup starts. */
export const computer = topicFromSetup<Computer>("computer");

/** Whether the computer runs on its battery. */
export const onBattery = topic<boolean>("on-battery");

/** How installing stands. */
export const installer = topic<InstallerState>("installer");

/** The networks around, while somebody looks at them. */
export const networks = topic<Network>("networks");

/** An organization’s file on a stick that’s plugged in. */
export const stick = topic<Stick | null>("stick");

/** The USB drives a recovery key can go on. */
export const keyDrives = topic<KeyDrive[]>("key-drives");

/** A network couldn’t be joined. */
export const onNetworkFailed = event<Failure>("network-failed");

declare module "@lantharos/adler" {
  interface AppMessages {
    "kontur-color-hue": {};
    "kontur-color-lightness": {};
    "kontur-details": {};
    "kontur-dialog-cancel": {};
    "kontur-dialog-close": {};
    "kontur-dialog-done": {};
    "kontur-edit-copy": {};
    "kontur-edit-copy-link": {};
    "kontur-edit-cut": {};
    "kontur-edit-paste": {};
    "kontur-edit-redo": {};
    "kontur-edit-select-all": {};
    "kontur-edit-undo": {};
    "kontur-key-ctrl": {};
    "kontur-password-hide": {};
    "kontur-password-show": {};
    "kontur-password-strength-fair": {};
    "kontur-password-strength-minimum": { "count": MessageValue };
    "kontur-password-strength-strong": {};
    "kontur-password-strength-weak": {};
    "kontur-picker-empty": {};
    "kontur-picker-search": {};
    "kontur-recovery-key-copied": {};
    "kontur-recovery-key-copy": {};
    "kontur-recovery-key-print": {};
    "kontur-recovery-key-printing": {};
    "kontur-recovery-key-save": {};
    "kontur-recovery-key-saved": {};
    "kontur-retry": {};
    "kontur-search-clear": {};
    "kontur-select-placeholder": {};
    "kontur-stepper-less": {};
    "kontur-stepper-more": {};
    "kontur-strip-next": {};
    "kontur-strip-previous": {};
    "kontur-time-just-now": {};
    "kontur-toast-dismiss": {};
    "kontur-window-close": {};
    "kontur-window-maximize": {};
    "kontur-window-minimize": {};
    "kontur-window-restore": {};
    "kontur-window-sidebar": {};
    "organization-managed-accounts": {};
    "organization-managed-administrators": { "ways": MessageValue };
    "organization-managed-app-sources": { "sources": MessageValue };
    "organization-managed-blocked-apps": { "count": MessageValue };
    "organization-managed-bluetooth": {};
    "organization-managed-camera": {};
    "organization-managed-card-issuers": {};
    "organization-managed-certificates": { "count": MessageValue };
    "organization-managed-channel-nightly": {};
    "organization-managed-channel-stable": {};
    "organization-managed-crash-reports-always": {};
    "organization-managed-crash-reports-never": {};
    "organization-managed-developer-off": {};
    "organization-managed-developer-on": {};
    "organization-managed-download-off": {};
    "organization-managed-download-on": {};
    "organization-managed-downloaded": {};
    "organization-managed-erase-everyone": {};
    "organization-managed-erase-no-one": {};
    "organization-managed-hidden-apps": { "count": MessageValue };
    "organization-managed-hidden-settings": { "count": MessageValue };
    "organization-managed-home-networks": {};
    "organization-managed-installed-apps": { "count": MessageValue };
    "organization-managed-key-attestation": {};
    "organization-managed-kiosk-app": { "account": MessageValue };
    "organization-managed-kiosk-reset-after": { "duration": MessageValue };
    "organization-managed-kiosk-reset-at": { "time": MessageValue };
    "organization-managed-kiosk-site": { "account": MessageValue; "site": MessageValue };
    "organization-managed-language": { "language": MessageValue };
    "organization-managed-lock-after": { "duration": MessageValue };
    "organization-managed-lock-at-once": {};
    "organization-managed-lock-off": {};
    "organization-managed-lock-on": {};
    "organization-managed-microphone": {};
    "organization-managed-nearby-everyone": {};
    "organization-managed-nearby-no-one": {};
    "organization-managed-nearby-your-devices": {};
    "organization-managed-networks": { "count": MessageValue };
    "organization-managed-no-apps": {};
    "organization-managed-one-app": { "count": MessageValue };
    "organization-managed-one-app-documents": {};
    "organization-managed-one-app-files-off": {};
    "organization-managed-open-ports": {};
    "organization-managed-package-sources": {};
    "organization-managed-printers": { "count": MessageValue };
    "organization-managed-public-access": {};
    "organization-managed-recording": {};
    "organization-managed-recovery-key": {};
    "organization-managed-remote-login-keys": {};
    "organization-managed-remote-login-off": {};
    "organization-managed-screen-off": { "duration": MessageValue };
    "organization-managed-screen-stays-on": {};
    "organization-managed-screenshots": {};
    "organization-managed-security-keys": {};
    "organization-managed-sign-in-ways": { "ways": MessageValue };
    "organization-managed-system-packages": {};
    "organization-managed-taken-out-lock": {};
    "organization-managed-taken-out-sign-out": {};
    "organization-managed-time-zone": { "zone": MessageValue };
    "organization-managed-trusted-startup": {};
    "organization-managed-unreviewed-extensions": {};
    "organization-managed-updates-daily": {};
    "organization-managed-updates-never": {};
    "organization-managed-updates-weekly": {};
    "organization-managed-usb-known-only": {};
    "organization-managed-usb-no-drives": {};
    "organization-managed-usb-off": {};
    "organization-managed-usb-read-only": {};
    "organization-managed-usb-while-locked": {};
    "organization-managed-wallpaper": {};
    "organization-managed-way-fingerprint": {};
    "organization-managed-way-password": {};
    "organization-managed-way-security-key": {};
    "organization-managed-way-smart-card": {};
    "setup-account-computer-name": {};
    "setup-account-computer-name-invalid": {};
    "setup-account-encrypted": {};
    "setup-account-full-name": {};
    "setup-account-full-name-example": {};
    "setup-account-full-name-invalid": {};
    "setup-account-length": {};
    "setup-account-mismatch": {};
    "setup-account-names": {};
    "setup-account-password": {};
    "setup-account-recovery": {};
    "setup-account-recovery-required": {};
    "setup-account-recovery-warning": {};
    "setup-account-recovery-why": {};
    "setup-account-repeat": {};
    "setup-account-title": {};
    "setup-account-user-name": {};
    "setup-account-user-name-invalid": {};
    "setup-alongside-hint": { "drive": MessageValue };
    "setup-back": {};
    "setup-box-ask": {};
    "setup-box-code": {};
    "setup-box-description": {};
    "setup-box-open": {};
    "setup-box-skip": {};
    "setup-box-title": {};
    "setup-box-unpacked": { "size": MessageValue };
    "setup-cancel": {};
    "setup-close": {};
    "setup-confirm-early": {};
    "setup-confirm-empty-description": {};
    "setup-confirm-empty-title": { "drive": MessageValue };
    "setup-confirm-erase": {};
    "setup-confirm-erase-description": {};
    "setup-confirm-erase-short": {};
    "setup-confirm-erase-title": { "drive": MessageValue };
    "setup-confirm-free-title": {};
    "setup-confirm-install": {};
    "setup-confirm-install-description": {};
    "setup-confirm-meet-drive-title": { "drive": MessageValue };
    "setup-confirm-meet-title": {};
    "setup-confirm-shrink-title": { "size": MessageValue };
    "setup-continue": {};
    "setup-custom-free-label": {};
    "setup-custom-free-space": { "size": MessageValue };
    "setup-custom-look-again": {};
    "setup-custom-looking": {};
    "setup-custom-none": { "size": MessageValue };
    "setup-custom-on-drive": { "drive": MessageValue };
    "setup-custom-open-disks": {};
    "setup-destination-alongside-choice": { "windows": MessageValue };
    "setup-destination-alongside-choice-description": {};
    "setup-destination-alongside-description": {};
    "setup-destination-alongside-title": {};
    "setup-destination-beside": {};
    "setup-destination-choose-description": {};
    "setup-destination-choose-title": {};
    "setup-destination-custom-choice": {};
    "setup-destination-custom-choice-description": {};
    "setup-destination-custom-description": {};
    "setup-destination-custom-title": {};
    "setup-destination-erases": {};
    "setup-destination-failed": {};
    "setup-destination-free": {};
    "setup-destination-free-space": { "size": MessageValue };
    "setup-destination-install": {};
    "setup-destination-looking": {};
    "setup-destination-meet-choice": {};
    "setup-destination-meet-choice-description": { "size": MessageValue };
    "setup-destination-meet-description": {};
    "setup-destination-meet-drive-choice": { "drive": MessageValue };
    "setup-destination-meet-drive-choice-description": { "size": MessageValue; "drive": MessageValue };
    "setup-destination-meet-drive-description": {};
    "setup-destination-meet-drive-title": { "drive": MessageValue };
    "setup-destination-meet-title": {};
    "setup-destination-more-options": {};
    "setup-destination-room": {};
    "setup-destination-room-made": {};
    "setup-destination-share": {};
    "setup-destination-starting": {};
    "setup-destination-try-choice": {};
    "setup-destination-whole": {};
    "setup-destination-whole-choice": {};
    "setup-destination-whole-choice-description": {};
    "setup-destination-whole-choice-started-here": {};
    "setup-destination-whole-description": {};
    "setup-destination-whole-title": {};
    "setup-destination-windows": {};
    "setup-disks-failed": {};
    "setup-done": {};
    "setup-drive-empty": {};
    "setup-drive-has-systems": { "systems": MessageValue };
    "setup-drive-partitions": { "count": MessageValue };
    "setup-drive-parts": { "count": MessageValue };
    "setup-drive-read-only": {};
    "setup-drive-running": {};
    "setup-drive-too-small": {};
    "setup-drives-label": {};
    "setup-drives-none": {};
    "setup-drives-none-short": {};
    "setup-early-body": {};
    "setup-early-nightly": {};
    "setup-early-nightly-stable": {};
    "setup-early-report": {};
    "setup-early-report-short": {};
    "setup-early-reports": {};
    "setup-early-title": {};
    "setup-enroll-any-key": {};
    "setup-enroll-choose": { "option": MessageValue };
    "setup-enroll-code": {};
    "setup-enroll-code-hint": {};
    "setup-enroll-code-label": { "code": MessageValue };
    "setup-enroll-confirm": { "question": MessageValue; "option": MessageValue };
    "setup-enroll-missed": {};
    "setup-enroll-photo": {};
    "setup-enroll-pick": { "option": MessageValue };
    "setup-enroll-press-any-key": {};
    "setup-enroll-type": { "prompt": MessageValue; "option": MessageValue };
    "setup-failed-erased": {};
    "setup-failed-safe": {};
    "setup-fingerprint-add": {};
    "setup-fingerprint-add-another": {};
    "setup-fingerprint-another": {};
    "setup-fingerprint-choose-another": {};
    "setup-fingerprint-description": {};
    "setup-fingerprint-duplicate": {};
    "setup-fingerprint-finger": {};
    "setup-fingerprint-no-reader": {};
    "setup-fingerprint-other": {};
    "setup-fingerprint-title": {};
    "setup-fingerprint-which": {};
    "setup-finishing-description": {};
    "setup-finishing-details": {};
    "setup-finishing-details-title": {};
    "setup-finishing-failed-erased": {};
    "setup-finishing-failed-stick": {};
    "setup-finishing-failed-title": {};
    "setup-finishing-failed-trying": {};
    "setup-finishing-installed-title": {};
    "setup-finishing-installing-title": {};
    "setup-finishing-keep-trying": {};
    "setup-finishing-plug-in": {};
    "setup-finishing-restart": {};
    "setup-finishing-restart-started-stick": {};
    "setup-finishing-secure-boot": {};
    "setup-finishing-secure-boot-stick": {};
    "setup-finishing-take-out": {};
    "setup-finishing-try-again": {};
    "setup-finishing-use-stick": {};
    "setup-handed-over-description": {};
    "setup-handed-over-detail": {};
    "setup-handed-over-failed": {};
    "setup-handed-over-secure-boot": {};
    "setup-handed-over-title": {};
    "setup-handover-restart": {};
    "setup-handover-restart-stick": {};
    "setup-handover-secure-boot": {};
    "setup-handover-secure-boot-stick": {};
    "setup-installing-label": {};
    "setup-installing-progress": { "progress": MessageValue };
    "setup-meet-room-luft": { "size": MessageValue };
    "setup-meet-room-packed": { "size": MessageValue };
    "setup-network-all": {};
    "setup-network-cable": {};
    "setup-network-cable-short": {};
    "setup-network-connected": {};
    "setup-network-connecting": {};
    "setup-network-failed": {};
    "setup-network-hidden": {};
    "setup-network-hidden-open": {};
    "setup-network-intro": {};
    "setup-network-intro-owner": {};
    "setup-network-join": {};
    "setup-network-looking": {};
    "setup-network-more": {};
    "setup-network-name": {};
    "setup-network-none": {};
    "setup-network-password": {};
    "setup-network-saved": {};
    "setup-network-show-all": {};
    "setup-network-skip": {};
    "setup-network-switch": {};
    "setup-network-title": {};
    "setup-network-turn-off": {};
    "setup-network-turn-on": {};
    "setup-network-type-ask": { "network": MessageValue };
    "setup-network-type-description": { "network": MessageValue };
    "setup-network-type-failed": {};
    "setup-network-type-home": {};
    "setup-network-type-home-short": {};
    "setup-network-type-public": {};
    "setup-network-type-public-short": {};
    "setup-network-type-title": {};
    "setup-network-unavailable": {};
    "setup-network-wrong-password": {};
    "setup-not-now": {};
    "setup-organization-cancel": {};
    "setup-organization-code": {};
    "setup-organization-code-description": {};
    "setup-organization-code-title": {};
    "setup-organization-decides": { "organization": MessageValue };
    "setup-organization-description": { "organization": MessageValue };
    "setup-organization-join": {};
    "setup-organization-nothing": { "organization": MessageValue };
    "setup-organization-title": { "organization": MessageValue };
    "setup-organization-unusable-description": {};
    "setup-organization-unusable-title": {};
    "setup-owner-joins": { "organization": MessageValue };
    "setup-owner-later": {};
    "setup-owner-me": {};
    "setup-owner-me-description": {};
    "setup-owner-needs-key": {};
    "setup-owner-someone-else": {};
    "setup-owner-someone-else-description": {};
    "setup-owner-title": {};
    "setup-picker-no-match": {};
    "setup-picker-search": {};
    "setup-protect-claiming": {};
    "setup-protect-close": {};
    "setup-protect-keep-safe": {};
    "setup-protect-key-label": { "key": MessageValue };
    "setup-protect-plug-in": {};
    "setup-protect-print": {};
    "setup-protect-print-away": {};
    "setup-protect-print-failed": {};
    "setup-protect-print-short": {};
    "setup-protect-printed": {};
    "setup-protect-save-usb": {};
    "setup-protect-usb-close-saved": {};
    "setup-protect-usb-done": {};
    "setup-protect-usb-plug": {};
    "setup-protect-usb-rest": {};
    "setup-protect-usb-save": {};
    "setup-protect-usb-saved": { "drive": MessageValue };
    "setup-protect-usb-short": {};
    "setup-protect-usb-title": {};
    "setup-protect-write": {};
    "setup-protect-written": {};
    "setup-ready-done": {};
    "setup-ready-failed": {};
    "setup-ready-restart-title": {};
    "setup-ready-schelf-detail": {};
    "setup-ready-schelf-title": {};
    "setup-ready-secure-boot": {};
    "setup-ready-secure-boot-left": {};
    "setup-ready-settings-detail": {};
    "setup-ready-settings-secure-boot": {};
    "setup-ready-settings-title": {};
    "setup-ready-start": {};
    "setup-ready-start-detail": {};
    "setup-ready-start-title": {};
    "setup-ready-super": {};
    "setup-ready-title": {};
    "setup-recovery-title": {};
    "setup-region-field-keyboard": {};
    "setup-region-field-language": {};
    "setup-region-field-time-zone": {};
    "setup-region-guess-from-computer": { "fields": MessageValue };
    "setup-region-guess-from-network": { "fields": MessageValue };
    "setup-region-intro-guessed": { "guesses": MessageValue };
    "setup-region-intro-guessed-computer": {};
    "setup-region-keyboard": {};
    "setup-region-language": {};
    "setup-region-time-zone": {};
    "setup-region-title": {};
    "setup-region-yours-title": {};
    "setup-restart": {};
    "setup-restart-failed": {};
    "setup-restart-later": {};
    "setup-restart-now": {};
    "setup-saving": {};
    "setup-secure-boot-finish-title": {};
    "setup-secure-boot-get-code": {};
    "setup-secure-boot-getting": {};
    "setup-secure-boot-no-code": {};
    "setup-secure-boot-not-set-up": {};
    "setup-secure-boot-pending": {};
    "setup-secure-boot-why": {};
    "setup-security-key-add": {};
    "setup-security-key-description": {};
    "setup-security-key-title": {};
    "setup-shut-down": {};
    "setup-shut-down-failed": {};
    "setup-sign-in-finger": {};
    "setup-sign-in-key": {};
    "setup-sign-in-title": {};
    "setup-stage-configuring": {};
    "setup-stage-copying": {};
    "setup-stage-finished": {};
    "setup-stage-idle": {};
    "setup-stage-preparing": {};
    "setup-stage-waiting": {};
    "setup-stuck-bitlocker": {};
    "setup-stuck-bitlocker-do": {};
    "setup-stuck-bitlocker-or": {};
    "setup-stuck-dirty": {};
    "setup-stuck-dirty-do": {};
    "setup-stuck-full": {};
    "setup-stuck-full-do": { "size": MessageValue };
    "setup-stuck-help": {};
    "setup-stuck-hibernated": {};
    "setup-stuck-hibernated-do": {};
    "setup-stuck-start-luft": {};
    "setup-stuck-start-windows": {};
    "setup-try-again": {};
    "setup-welcome-line": {};
    "setup-welcome-organization": { "organization": MessageValue };
    "setup-welcome-start": {};
    "setup-welcome-title": {};
    "setup-window-title": {};
    "setup-windows-bitlocker": {};
    "setup-windows-bluetooth": {};
    "setup-windows-bluetooth-description": { "count": MessageValue };
    "setup-windows-clock": {};
    "setup-windows-dirty": {};
    "setup-windows-fast-startup": {};
    "setup-windows-fast-startup-description": {};
    "setup-windows-fast-startup-why": {};
    "setup-windows-full": { "size": MessageValue };
    "setup-windows-hibernated": {};
    "setup-windows-title": {};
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
    "ui-finger-left-little": {};
    "ui-finger-left-middle": {};
    "ui-finger-left-ring": {};
    "ui-finger-left-thumb": {};
    "ui-finger-right-index": {};
    "ui-finger-right-little": {};
    "ui-finger-right-middle": {};
    "ui-finger-right-ring": {};
    "ui-finger-right-thumb": {};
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

export type Account = {
  name: string,
  fullName: string,
  password: string,
  recoveryKey: string,
};

export type AccountsPolicy = {
  add: boolean,
  administrators: boolean,
};

export type Airplane = {
  enabled: boolean,
  hardware: boolean,
};

export type AppSource = "schelf-store" | "flathub" | "appimage" | "ubuntu";

export type AppearancePolicy = {
  /** The picture every desktop and the login screen shows. */
  wallpaper: string | null,
};

export type AppsPolicy = {
  /** Apps left out of Start, search and Open with, by their app ID. */
  hidden: string[],
  /** Apps nobody but administrators can run, by their app ID. */
  blocked: string[],
  /** Apps every account gets: a schelf.store app ID, or `flathub:` and a Flathub app ID. */
  installed: string[],
  /**
   * Whether programs people download or make themselves run. Off, only the system's own
   * programs and Flatpaks installed for everyone run for anyone but administrators.
   */
  downloaded: boolean,
};

export type Catalog = {
  keyboards: KeyboardLayout[],
  zones: Zone[],
};

export type CertificatesPolicy = {
  /** Certificate authorities every computer trusts, in PEM. */
  authorities: string[],
};

/**
 * Which of Luft's releases a computer follows: the stable versions, tagged with the major
 * version alone such as `:1`, or the nightly builds, tagged `:1-nightly`.
 */
export type Channel = "stable" | "nightly";

export type Computer = {
  phase: Phase,
  nvidia: boolean,
  portable: boolean,
  /** Whether it has a fingerprint reader. */
  fingerprint: boolean,
  /** Whether a security key is plugged in. */
  securityKey: boolean,
  /** Whether Meet Luft started this from Windows, rather than a USB stick. */
  fromWindows: boolean,
  onCable: boolean,
  encryption: EncryptionPolicy,
  trust: TrustState | null,
  /** The networks it’s on that nobody said the type of yet. */
  newNetworks: NewNetwork[],
  /** The organization it belongs to already. */
  organization: string | null,
};

export type CrashReportSending = "always" | "never";

export type CrashReportsPolicy = {
  send: CrashReportSending | null,
};

export type Details = {
  ipv4: string[],
  ipv6: string[],
  gateway: string | null,
  dns: string[],
  mac: string,
};

export type DeveloperPolicy = {
  tools: boolean | null,
};

export type DevicesPolicy = {
  camera: boolean,
  microphone: boolean,
  bluetooth: boolean,
};

export type Drive = {
  block: string,
  device: string,
  name: string,
  size: number,
  kind: DriveKind,
  removable: boolean,
  blocked: DriveBlock | null,
  partitions: number,
  esp: Space | null,
  startupSpace: number,
  windows: WindowsVolume | null,
  /** The names of the Linux systems installed on it. */
  linux: string[],
  free: Space[],
  meet: boolean,
};

export type DriveBlock = "running" | "read-only" | "too-small";

export type DriveKind = "nvme" | "ssd" | "hdd" | "usb" | "card" | "optical" | "image";

export type EapMethod = "peap" | "ttls" | "tls";

export type EncryptionPolicy = {
  "recovery-key-required": boolean,
  "trusted-startup-required": boolean,
};

export type EnrollProgress = {
  result: string,
  done: boolean,
};

export type Enterprise = {
  method: EapMethod,
  inner: string,
  identity: string,
  anonymousIdentity: string,
  caCertificate?: string | null,
  systemCertificates: boolean,
  domain: string,
  clientCertificate?: string | null,
  privateKey?: string | null,
};

export type ErasePolicy = {
  allowed: Erasing | null,
};

export type Erasing = "everyone" | "administrators" | "no-one";

export type ExtensionsPolicy = {
  unreviewed: boolean,
};

export type Failure = {
  path: string,
  name: string,
  reason: Reason,
};

/** Where apps of a one-app account may open and save files. */
export type FilePicker =
/** Only in the account's Documents folder. */
"documents" |
/** Nowhere: apps can't ask for files. */
"off";

export type Fingerprints = {
  swipe: boolean,
  stages: number,
  enrolled: string[],
};

export type FirewallPolicy = {
  "home-networks": boolean,
  "public-access": boolean,
  "open-ports": boolean,
};

export type FoundSecurityKey = {
  found: boolean,
  hasPin: boolean,
  checksFingerprints: boolean,
};

export type Hints = {
  language: string | null,
  locale: string | null,
  timezone: string | null,
  keyboards: Keyboard[],
};

export type InstallPlan = {
  target: Target,
  variant: string,
  windows?: WindowsChoices,
  forSomeoneElse?: boolean,
  /** An organization's enrollment file the new system joins. */
  organization?: string | null,
};

export type InstallerState = {
  phase: Phase,
  stage: Stage,
  progress: number,
  error: string,
  secureBootCode: string,
  erased: boolean,
  /** Whether the Luft being installed is still an early one. */
  early: boolean,
};

export type Intent = "try" | "install";

export type Join = {
  device: string,
  ssid: string,
  security: Security,
  password?: string,
  hidden?: boolean,
  enterprise?: Enterprise | null,
  /** The saved connection to give the new password, when there is one. */
  saved?: string | null,
};

/** An organization's enrollment file, checked, with what its policy decides. */
export type Joining = {
  name: string,
  address: string,
  key: string,
  policy: Policy,
  text: string,
};

export type KeyDrive = {
  block: string,
  name: string,
  size: number,
};

export type Keyboard = {
  layout: string,
  variant: string,
};

export type KeyboardLayout = {
  layout: string,
  variant: string,
  name: string,
};

export type KioskPolicy = {
  /** The account that signs in by itself and shows only the kiosk. */
  account: string | null,
  /** The one app the kiosk shows full screen, by its app ID. */
  app: string | null,
  /** The website a web kiosk shows, the browser kept from every other. */
  site: string | null,
  /** Seconds without input after which the kiosk starts over clean. */
  "reset-after": number | null,
  /** The time of day the kiosk starts over clean, such as `03:00`. */
  "reset-at": TimeOfDay | null,
};

export type Known = {
  connection: string,
  ssid: string,
  networkType: NetworkType | null,
  managed: boolean,
};

export type KnownWired = {
  connection: string,
  name: string,
  networkType: NetworkType | null,
  managed: boolean,
};

export type Link = "connected" | "connecting" | "disconnected" | "unplugged";

/**
 * Any other connection, such as a VPN or a Wi-Fi network that signs in with a certificate,
 * as a NetworkManager keyfile.
 */
export type ManagedConnection = {
  name: string,
};

/** A printer added on every computer, by its address, such as `ipp://printer.example/ipp/print`. */
export type ManagedPrinter = {
  name: string,
  address: string,
};

/** A Wi-Fi network every computer joins, open or with a password. */
export type ManagedWifi = {
  name: string,
  hidden: boolean,
};

export type MeetSurvey = {
  drive: string,
  space: Space | null,
  otherDrive: boolean,
  intent: Intent,
  room: Room | null,
  movingBox: boolean,
};

export type MovingBox = {
  bytes: number,
  fullName: string | null,
  userName: string | null,
};

export type NearbySharingPolicy = {
  "visible-to": Visibility | null,
};

export type Network = {
  wifi: Wifi | null,
  known: Known[],
  knownWired: KnownWired[],
  wired: Wired[],
  vpns: Vpn[],
  airplane: Airplane | null,
};

export type NetworkPolicy = {
  wifi: ManagedWifi[],
  profiles: ManagedConnection[],
};

export type NetworkType = "home" | "public";

export type NewNetwork = {
  connection: string,
  name: string,
};

export type OneAppPolicy = {
  /** The accounts that sign in as usual and get only `apps`. */
  accounts: string[],
  /** The apps these accounts may open, by their app ID. */
  apps: string[],
  "file-picker": FilePicker,
};

export type OrganizationPolicy = {
  name: string | null,
};

export type Phase = "live" | "handover" | "unclaimed" | "first-boot" | "installed";

/**
 * The settings an organization decided for its computers. A value left out stays the
 * person's choice; one given is applied by the service that owns the setting, which refuses
 * to change it.
 */
export type Policy = {
  organization: OrganizationPolicy,
  "screen-lock": ScreenLockPolicy,
  updates: SystemUpdatesPolicy,
  firewall: FirewallPolicy,
  software: SoftwarePolicy,
  developer: DeveloperPolicy,
  extensions: ExtensionsPolicy,
  encryption: EncryptionPolicy,
  accounts: AccountsPolicy,
  "remote-login": RemoteLoginPolicy,
  "nearby-sharing": NearbySharingPolicy,
  "crash-reports": CrashReportsPolicy,
  "sign-in": SignInPolicy,
  usb: UsbPolicy,
  erase: ErasePolicy,
  devices: DevicesPolicy,
  "screen-capture": ScreenCapturePolicy,
  network: NetworkPolicy,
  certificates: CertificatesPolicy,
  printers: ManagedPrinter[],
  appearance: AppearancePolicy,
  region: RegionPolicy,
  settings: SettingsPolicy,
  apps: AppsPolicy,
  kiosk: KioskPolicy,
  "one-app": OneAppPolicy,
};

export type Radio = {
  frequency: number,
  bssid: string,
  bitrate: number,
};

export type Reason = "password" | "other";

export type RegionPolicy = {
  /** A time zone from the tz database, such as `Europe/Tirane`. */
  "time-zone": string | null,
  /** A locale every account and the login screen use, such as `sq_AL.UTF-8`. */
  language: string | null,
};

export type Regional = {
  locale: string,
  keyboard: Keyboard,
  timezone: string,
  hostname: string,
};

export type RemoteLoginPolicy = {
  allowed: boolean,
  passwords: boolean,
};

export type Room = {
  offset: number,
  size: number,
  otherDrive: boolean,
};

export type ScreenCapturePolicy = {
  screenshots: boolean,
  recording: boolean,
};

export type ScreenLockPolicy = {
  enabled: boolean | null,
  "screen-off": number | null,
  "lock-after": number | null,
};

export type SecureBoot = "on" | "off" | "setup" | "unsupported";

export type Security = "open" | "owe" | "wep" | "psk" | "sae" | "enterprise";

export type SettingsPolicy = {
  /** Pages Settings doesn't show, such as `bluetooth` or `network/vpn`. */
  hidden: string[],
};

export type SignInChange = { outcome: "done" } | { outcome: "refused"; refusal: SignInRefusal };

export type SignInPolicy = {
  /** The only ways anyone signs in, or all of them when left out. */
  ways: SignInWay[] | null,
  /** The AAGUIDs of the only models of security key that may be added. */
  "security-keys": string[] | null,
  /**
   * Whether a security key must prove its model with its maker's certificate before it's
   * added, and only keys that did count.
   */
  "key-attestation": boolean,
  /**
   * The certificates, in PEM, of authorities whose keys prove their model besides the makers
   * the FIDO Alliance lists, such as the organization's own.
   */
  "key-attestation-roots": string[] | null,
  /** The certificates, in PEM, of the only authorities whose smart cards may be added. */
  "card-issuers": string[] | null,
  "taken-out": TakenOut | null,
  /** The only ways administrators confirm it's them, or the ways they sign in with. */
  administrators: SignInWay[] | null,
};

/** Why adding or changing failed, for the page to say in its own words. */
export type SignInRefusal = "not-authorized" | "no-key" | "no-card" | "wrong-pin" | "blocked" | "pin-too-simple" | "timed-out" | "already-enrolled" | "key-not-allowed" | "key-unverified" | "key-compromised" | "managed" | "failed";

export type SignInWay = "security-key" | "smart-card" | "fingerprint" | "password";

export type SigningKey = "none" | "pending" | "enrolled";

export type SoftwarePolicy = {
  "system-packages": boolean,
  "package-sources": boolean,
  /** The only places apps may come from, or all of them when left out. */
  "app-sources": AppSource[] | null,
};

export type Space = {
  offset: number,
  size: number,
};

export type Stage = "idle" | "preparing" | "copying" | "waiting" | "configuring" | "finished" | "failed";

/**
 * What a plugged-in stick holds: an organization's enrollment file, or one that can't be
 * used, and why.
 */
export type Stick = {
  kind: "valid",
} & Joining | { kind: "invalid"; problem: string };

export type Survey = {
  drives: Drive[],
  hints: Hints,
  smallestSystem: number,
  meet: MeetSurvey | null,
};

export type SystemUpdatesPolicy = {
  schedule: UpdateSchedule | null,
  download: boolean | null,
  channel: Channel | null,
  image: string | null,
};

export type TakenOut = "lock" | "sign-out";

export type Target = { kind: "whole"; drive: string } | { kind: "alongside"; drive: string; size: number } | { kind: "free"; drive: string; offset: number };

/** A time of day as `HH:MM` on the 24-hour clock. */
export type TimeOfDay = string;

export type TrustState = {
  secureBoot: SecureBoot,
  key: SigningKey,
  keyAvailable: boolean,
};

export type UpdateSchedule = "daily" | "weekly" | "never";

export type UsbPolicy = {
  protection: UsbProtectionMode | null,
  "read-only": boolean,
};

export type UsbProtectionMode = "off" | "while-locked" | "no-drives" | "known-only";

export type Visibility = "no-one" | "your-devices" | "everyone";

export type Vpn = {
  connection: string,
  name: string,
  active: string | null,
  state: Link,
  managed: boolean,
  withoutPresharedKey: boolean,
};

export type Wifi = {
  device: string,
  enabled: boolean,
  hardwareEnabled: boolean,
  networks: WifiNetwork[],
};

export type WifiNetwork = {
  ssid: string,
  strength: number,
  security: Security,
  saved: string | null,
  joined: boolean,
  state: Link,
  details: Details | null,
  radio: Radio | null,
};

export type WindowsBlock = "bitlocker" | "hibernated" | "dirty" | "full";

export type WindowsChoices = {
  fastStartupOff?: boolean,
  universalClock?: boolean,
  bluetooth?: boolean,
};

export type WindowsVolume = {
  block: string,
  offset: number,
  size: number,
  used: number,
  smallest: number,
  room: number,
  version: string | null,
  fastStartup: boolean,
  universalClock: boolean,
  bluetooth: number,
  blocked: WindowsBlock | null,
};

export type Wired = {
  device: string,
  connection: string | null,
  name: string,
  phone: boolean,
  state: Link,
  speed: number | null,
  details: Details | null,
};

export type Zone = {
  id: string,
  city: string,
  code: string,
};
