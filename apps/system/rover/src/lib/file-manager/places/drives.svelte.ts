import { isInside } from '@luft/ui';
import { SvelteSet } from 'svelte/reactivity';
import { commands } from '#lib/bindings.js';
import type { DriveInfo, WindowsDrive } from '#lib/bindings.js';

export class DrivesState {
	list = $state.raw<DriveInfo[]>([]);
	home = $state.raw<DriveInfo | null>(null);
	windows = $state.raw<WindowsDrive[]>([]);
	readonly ejecting = new SvelteSet<string>();
	readonly opening = new SvelteSet<string>();
	readonly understood = new SvelteSet<string>();
	manageable = $state(false);

	ordered = $derived(this.list.toSorted((a, b) => rank(a) - rank(b) || a.name.localeCompare(b.name)));

	load = async () => {
		const [drives, windows] = await Promise.all([commands.listDrives().catch(() => this), commands.listWindows().catch(() => [])]);
		this.list = drives.list;
		this.home = drives.home;
		this.windows = windows;
	};

	open = async (drive: WindowsDrive, readOnly: boolean) => {
		this.opening.add(drive.device);
		try {
			return await commands.openWindows({ device: drive.device, readOnly }, { timeoutMs: 300_000 });
		} finally {
			this.opening.delete(drive.device);
			await this.load();
		}
	};

	eject = async (drive: DriveInfo) => {
		if (this.ejecting.has(drive.mountPoint)) return;
		this.ejecting.add(drive.mountPoint);
		try {
			await commands.ejectDrive({ mountPoint: drive.mountPoint });
		} finally {
			this.ejecting.delete(drive.mountPoint);
			await this.load();
		}
	};

	containing(path: string) {
		return this.list
			.filter((drive) => drive.mountPoint !== '/' && isInside(path, drive.mountPoint))
			.sort((a, b) => b.mountPoint.length - a.mountPoint.length)[0];
	}

	holding(path: string) {
		return this.containing(path) ?? this.list.find((drive) => drive.mountPoint === '/');
	}

	/** What `path` takes room from: a home can have a volume to itself. */
	filling(path: string) {
		return this.containing(path) ?? (this.home && isInside(path, this.home.mountPoint) ? this.home : this.holding(path));
	}

	isMounted(drive: DriveInfo) {
		return this.list.some((candidate) => candidate.mountPoint === drive.mountPoint);
	}
}

function rank(drive: DriveInfo) {
	if (drive.mountPoint === '/') return 0;
	return drive.isRemovable ? 2 : 1;
}
