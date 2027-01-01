export type Amount = {
	size: number,
	items: number,
	measured: boolean,
};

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

export type EncryptionState = "encrypting" | "decrypting" | "paused" | "waiting" | "on" | "off";

export type Filesystem = "ext4" | "btrfs" | "exfat" | "ntfs" | "vfat" | "xfs" | "f2fs" | "swap";

export type Health = {
	state: HealthState,
	temperature: number | null,
	powerOnHours: number | null,
	badSectors: number,
	warnings: string[],
	selftest: Selftest,
};

export type HealthState = "good" | "warning" | "failing";

export type ImageProgress = {
	block: string,
	restoring: boolean,
	copied: number,
	total: number,
	rate: number,
	finished: boolean,
	error: string | null,
};

export type Job = {
	operation: string,
	progress: number | null,
};

export type LargeFile = {
	path: string[],
	size: number,
};

export type LuftReach = { kind: "after" } | { kind: "apart"; between: string[] };

export type LuftRoom = {
	offset: number,
	size: number,
	reach: LuftReach,
};

export type Outcome<T> = { done: T } | { wrongKey: string };

export type Check = {
	id: string,
	passed: boolean,
	sentence: string,
};

export type DriveCheck = {
	method: "in-place" | "reformat" | "none",
	checks: Check[],
	autoUnlock: string,
};

export type Format = {
	filesystem: Filesystem,
	label: string,
	passphrase: string | null,
	remember: boolean,
	erase: boolean,
};

export type ChosenImage = {
	path: string,
	name: string,
	size: number,
};

export type MoveProgress = {
	copied: number,
	total: number,
};

export type InterruptedMove = {
	id: string,
	drive: string,
	label: string,
};

export type Launch = {
	target: { drive: string; block: string | null } | null,
	image: ChosenImage | null,
	space: string | null,
	system: string | null,
	luft: boolean,
};

export type Removed = {
	grown: number,
	needsKey: boolean,
	drive: string,
	free: Span | null,
	giveBack: { block: string; name: string; size: number } | null,
};

export type RemovalStep = { kind: "startup" } | { kind: "partition"; block: string } | { kind: "grow" };

/** What has to happen before Luft can take the space next to it. */
export type Gift = { kind: "ready" } | { kind: "move-first"; name: string; size: number } | { kind: "refused"; reason: string };

export type Given = { kind: "grown"; bytes: number } | { kind: "needs-key"; message: string };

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

/**
 *  A part of Luft's drive, named for people. Only `Files` can be opened, at `path` in the scan.
 *  `Luft` has the running version, such as 1.2-nightly.27, when the updater knows it.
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

export type Segment = {
	kind: "volume",
} & Volume | { kind: "free"; offset: number; size: number };

export type Selftest = {
	status: string,
	remaining: number | null,
};

export type SpaceItem = { kind: "dir"; name: string; size: number; items: number; done: boolean; inner: number[] } | { kind: "file"; name: string; size: number } | { kind: "other"; count: number; size: number };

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
