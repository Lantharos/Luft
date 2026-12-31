export type AccountsPolicy = {
	add: boolean,
	administrators: boolean,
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

export type CertificatesPolicy = {
	/** Certificate authorities every computer trusts, in PEM. */
	authorities: string[],
};

/**
 * Which of Luft's releases a computer follows: the stable versions, tagged with the major
 * version alone such as `:1`, or the nightly builds, tagged `:1-nightly`.
 */
export type Channel = "stable" | "nightly";

export type CrashReportSending = "always" | "never";

export type CrashReportsPolicy = {
	send: CrashReportSending | null,
};

export type DeveloperPolicy = {
	tools: boolean | null,
};

export type DevicesPolicy = {
	camera: boolean,
	microphone: boolean,
	bluetooth: boolean,
};

export type EncryptionPolicy = {
	"recovery-key-required": boolean,
	"trusted-startup-required": boolean,
};

export type ErasePolicy = {
	allowed: Erasing | null,
};

export type Erasing = "everyone" | "administrators" | "no-one";

export type ExtensionsPolicy = {
	unreviewed: boolean,
};

/** Where apps of a one-app account may open and save files. */
export type FilePicker = 
/** Only in the account's Documents folder. */
"documents" | 
/** Nowhere: apps can't ask for files. */
"off";

export type FirewallPolicy = {
	"home-networks": boolean,
	"public-access": boolean,
	"open-ports": boolean,
};

/** An organization's enrollment file, checked, with what its policy decides. */
export type Joining = {
	name: string,
	address: string,
	key: string,
	policy: Policy,
	text: string,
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

/** The organization this computer belongs to. */
export type Member = {
	name: string | null,
	address: string,
	key: string,
	computer: string,
};

export type NearbySharingPolicy = {
	"visible-to": Visibility | null,
};

export type NetworkPolicy = {
	wifi: ManagedWifi[],
	profiles: ManagedConnection[],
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

export type RegionPolicy = {
	/** A time zone from the tz database, such as `Europe/Tirane`. */
	"time-zone": string | null,
	/** A locale every account and the login screen use, such as `sq_AL.UTF-8`. */
	language: string | null,
};

export type RemoteLoginPolicy = {
	allowed: boolean,
	passwords: boolean,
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

export type SettingsPolicy = {
	/** Pages Settings doesn't show, such as `bluetooth` or `network/vpn`. */
	hidden: string[],
};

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

export type SignInWay = "security-key" | "smart-card" | "fingerprint" | "password";

export type SoftwarePolicy = {
	"system-packages": boolean,
	"package-sources": boolean,
	/** The only places apps may come from, or all of them when left out. */
	"app-sources": AppSource[] | null,
};

/**
 * What a plugged-in stick holds: an organization's enrollment file, or one that can't be
 * used, and why.
 */
export type Stick = {
	kind: "valid",
} & Joining | { kind: "invalid"; problem: string };

export type SystemUpdatesPolicy = {
	schedule: UpdateSchedule | null,
	download: boolean | null,
	channel: Channel | null,
	image: string | null,
};

export type TakenOut = "lock" | "sign-out";

/** A time of day as `HH:MM` on the 24-hour clock. */
export type TimeOfDay = string;

export type UpdateSchedule = "daily" | "weekly" | "never";

export type UsbPolicy = {
	protection: UsbProtectionMode | null,
	"read-only": boolean,
};

export type UsbProtectionMode = "off" | "while-locked" | "no-drives" | "known-only";

export type Visibility = "no-one" | "your-devices" | "everyone";
