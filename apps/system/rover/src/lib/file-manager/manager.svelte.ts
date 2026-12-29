import { tick } from 'svelte';
import { SvelteSet } from 'svelte/reactivity';
import { t } from '@luft/i18n';
import { appearance, basename, errorText, parent } from '@luft/ui';
import { commands } from '#lib/bindings.js';
import type { AppState, Changes, DriveInfo, FileEntry, GroupBy, Operation, SortBy, UserDirs, ViewMode } from '#lib/bindings.js';
import * as api from '#lib/bridge/index.js';
import * as documents from '#lib/features/documents.js';
import * as encryption from '#lib/features/encryption.svelte.js';
import { folderLooks } from '#lib/features/looks/looks.svelte.js';
import { FileActionsState } from '#lib/features/fileActions.svelte.js';
import { settings } from '#lib/state/settings.svelte.js';
import { Tabs } from '#lib/state/tabs.svelte.js';
import type { Arrival, ClipboardState, InlineDraft, KeptTabs, SidebarView, TabHistoryEntry, ViewMemory } from '#lib/types/index.js';
import { pathSegments, trimTrailingSlash } from '#lib/utils/paths.js';
import { FileActions } from './actions';
import { CloudState } from './places/cloud.svelte';
import { DrivesState } from './places/drives.svelte';
import { NetworkState, type DeviceEntry, type NetworkEntry } from './places/network.svelte';
import { sortedEntries, visibleEntries, withChanges } from './listing/entries';
import { groupEntries } from './listing/groups';
import { DelayedLoading } from './listing/loading.svelte';
import { viewModeForPath } from './listing/view-modes';
import type { SidebarRow } from './places/sidebar';
import { TrashState } from './places/trash.svelte';

export type ContextMenuState = { x: number; y: number; target: FileEntry | null };
export type SidebarPlace =
	| { kind: 'entry'; row: SidebarRow }
	| { kind: 'drive'; drive: DriveInfo }
	| { kind: 'network'; entry: NetworkEntry };
export type PlaceMenuState = { x: number; y: number; place: SidebarPlace };

function placeKey(place: SidebarPlace): string {
	switch (place.kind) {
		case 'entry':
			return `entry:${place.row.key}`;
		case 'drive':
			return `drive:${place.drive.mountPoint}`;
		case 'network':
			return `network:${place.entry.place.uri}`;
	}
}

const DUPLICATE_EVENT_MS = 120;
const LOCKED_SUFFIX = 'age';
const NOTICE_MS = 4000;
const VIEW_TITLES: Record<SidebarView, string> = {
	home: 'rover-place-home',
	recent: 'rover-place-recent',
	trash: 'rover-place-trash'
};

export class FileManager {
	readonly tabs = new Tabs();
	readonly selection = new SvelteSet<string>();
	readonly loading = new DelayedLoading();
	readonly drives = new DrivesState();
	readonly network = new NetworkState();
	readonly cloud = new CloudState();
	readonly trash = new TrashState();
	readonly fileActions = new FileActionsState();
	readonly actions = new FileActions(this);

	view = $state<SidebarView>('home');
	userDirs = $state.raw<UserDirs | null>(null);
	currentPath = $state('');
	entries = $state.raw<FileEntry[]>([]);
	writable = $state(true);
	error = $state<string | null>(null);
	searchQuery = $state('');
	viewMode = $state<ViewMode>('list');
	draft = $state<InlineDraft | null>(null);
	contextMenu = $state<ContextMenuState | null>(null);
	converter = $state(false);
	placeMenu = $state.raw<PlaceMenuState | null>(null);
	clipboard = $state.raw<ClipboardState>({ items: [], operation: null });
	canPaste = $state(false);
	entryFilter = $state.raw<((entry: FileEntry) => boolean) | null>(null);
	root = $state<string | null>(null);
	revealCreated = (entry: FileEntry): unknown => this.selectOnly(entry.path);
	notice = $state<string | null>(null);
	operations = $state.raw<Operation[]>([]);
	arrival = $state.raw<Arrival | null>(null);

	shownMode = $derived<ViewMode>(this.view === 'home' ? this.viewMode : 'list');
	grouping = $derived(this.shownMode === 'list' ? settings.value.groupBy : 'none');
	#listed = $derived.by(() => {
		if (this.view === 'trash') return this.trash.items;
		if (this.view === 'recent') return this.entries;
		const documents = this.cloud.documentEntries;
		return sortedEntries(documents.length > 0 ? [...this.entries, ...documents] : this.entries, settings.value.sortBy, settings.value.sortAsc);
	});
	#grouped = $derived(
		groupEntries(
			visibleEntries(this.#listed, this.searchQuery, this.entryFilter),
			this.grouping,
			this.view === 'home' && settings.value.sortBy === 'date' && settings.value.sortAsc
		)
	);
	displayEntries = $derived(this.#grouped.entries);
	sections = $derived(this.#grouped.sections);
	cuttingPaths = $derived(
		new Set(this.clipboard.operation === 'cut' ? this.clipboard.items.map((item) => item.path) : [])
	);
	pathSegments = $derived(pathSegments(this.currentPath));

	#lastContextMenu = { x: 0, y: 0, key: null as string | null, at: 0 };
	#lastNavigationButton = { button: 0, at: 0 };
	#noticeTimer: ReturnType<typeof setTimeout> | undefined;
	#finishedOperations = new Set<string>();
	#selectingWhenDone = new Set<string>();
	#offeringApps = new Set<string>();
	#cutWhenDone = new Map<string, string[]>();
	#capture: () => ViewMemory | null = () => null;
	#recalling: ViewMemory | null = null;
	#viewer: number;
	#beside: string[] = [];

	constructor(viewer: number) {
		this.#viewer = viewer;
	}

	captureViewWith = (capture: () => ViewMemory | null) => {
		this.#capture = capture;
	};

	notify = (caught: unknown) => {
		this.notice = errorText(caught);
		clearTimeout(this.#noticeTimer);
		this.#noticeTimer = setTimeout(() => (this.notice = null), NOTICE_MS);
	};

	receiveOperations = (operations: Operation[]) => {
		this.operations = operations;
		const finished = operations.filter((operation) => operation.completedAt !== null);
		const settled = finished.filter((operation) => !this.#finishedOperations.has(operation.id));
		this.#finishedOperations = new Set(finished.map((operation) => operation.id));
		if (settled.length > 0) void this.#settle(settled);
	};

	selectWhenDone = (id: string) => {
		this.#selectingWhenDone.add(id);
		const finished = this.operations.find((operation) => operation.id === id && operation.completedAt !== null);
		if (finished) void this.#settle([finished]);
	};

	/** Selects what the extraction made once it's done, and offers to install it when it's an app. */
	offerAppWhenDone = (id: string) => {
		this.#offeringApps.add(id);
		this.selectWhenDone(id);
	};

	offerMovedWhenDone = (id: string, cut: string[]) => {
		this.#cutWhenDone.set(id, cut);
		const finished = this.operations.find((operation) => operation.id === id && operation.completedAt !== null);
		if (finished) void this.#settle([finished]);
	};

	async #settle(settled: Operation[]) {
		for (const operation of settled) {
			const cut = this.#cutWhenDone.get(operation.id);
			if (!cut) continue;
			this.#cutWhenDone.delete(operation.id);
			if (operation.status === 'Completed' && operation.created.length > 0) void this.actions.offerMoved(cut, operation.created);
		}
		for (const operation of settled.filter((operation) => this.#offeringApps.delete(operation.id) && operation.status === 'Completed'))
			for (const path of operation.created) void api.offerApp(path).catch(this.notify);
		await (this.view === 'trash' ? this.#refreshTrash() : this.refreshListing(this.currentPath));
		const present = new Set(this.entries.map((entry) => entry.path));
		const created = settled
			.filter((operation) => this.#selectingWhenDone.delete(operation.id))
			.flatMap((operation) => operation.created)
			.filter((path) => present.has(path));
		if (created.length > 0) this.replaceSelection(created);
	}

	ejectDrive = (drive: DriveInfo) => this.#leavingUnmounted(() => this.drives.eject(drive));

	reloadDrives = () => this.#leavingUnmounted(this.drives.load);

	reloadNetwork = async () => {
		const location = this.view === 'home' ? this.network.holding(this.currentPath) : undefined;
		await this.network.load();
		if (location && !this.network.holding(this.currentPath)) await this.navigate(this.homePath);
	};

	disconnectNetwork = async (uri: string) => {
		const leaving = this.view === 'home' && this.network.holding(this.currentPath)?.uri === uri;
		if (leaving) await this.navigate(this.homePath);
		await this.network.disconnect(uri).catch(this.notify);
	};

	openDevice = async (device: DeviceEntry, show: (path: string) => Promise<void> = this.navigate) => {
		const path = await this.network.open(device).catch((caught) => void this.notify(caught));
		if (path) await show(path);
	};

	openAddress = async (address: string, show: (path: string) => Promise<void> = this.navigate, keep = false) => {
		const path = await this.network.connect(address, keep).catch((caught) => void this.notify(caught));
		if (path) await show(path);
	};

	async #leavingUnmounted(change: () => Promise<void>) {
		const drive = this.view === 'home' ? this.drives.containing(this.currentPath) : undefined;
		await change().catch(this.notify);
		if (drive && !this.drives.isMounted(drive)) await this.navigate(this.homePath);
	}

	get homePath() {
		return this.root ?? this.userDirs?.home ?? '/';
	}

	get selectedEntries() {
		return this.entries.filter((entry) => this.selection.has(entry.path));
	}

	start = async (state: AppState, startPath?: string, kept: KeptTabs | null = null) => {
		void this.#findConverter();
		settings.value = state.settings;
		this.userDirs = state.userDirs;
		folderLooks.useFolders(state.userDirs);
		appearance.start(state);
		this.drives.manageable = state.canManageDrives;
		void this.drives.load();
		void this.network.load();
		void this.cloud.load();
		void this.fileActions.load();
		const tabs = !startPath && kept?.tabs.length ? kept.tabs : [this.#homeEntry(startPath ?? this.homePath)];
		for (const tab of tabs) this.tabs.open(tab);
		this.tabs.activeId = (this.tabs.list[kept?.active ?? 0] ?? this.tabs.list[0]).id;
		await this.#restore(this.tabs.current!);
	};

	keptTabs = (): KeptTabs => ({
		tabs: this.tabs.list.map(({ path, title, view }) => ({ path, title, view })),
		active: this.tabs.list.findIndex((tab) => tab.id === this.tabs.activeId)
	});

	loadDirectory = async (wanted: string) => {
		const path = this.#reachable(wanted);
		const token = this.loading.start();
		this.error = null;
		try {
			const listing = await commands.listDirectory({ path, showHidden: settings.value.showHidden });
			if (!this.loading.isCurrent(token)) return;
			this.#showListing(listing.path, listing.entries, listing.writable);
			void tick().then(this.#watch);
		} catch (caught) {
			if (!this.loading.isCurrent(token)) return;
			this.#showListing(path, [], false);
			this.error = errorText(caught);
		} finally {
			this.loading.finish(token);
		}
	};

	refreshListing = async (path: string) => {
		if (this.view !== 'home' || this.currentPath !== path || this.loading.active) return;
		const listing = await commands.listDirectory({ path, showHidden: settings.value.showHidden }).catch(() => null);
		if (!listing || this.view !== 'home' || this.currentPath !== path || this.loading.active) return;
		this.entries = listing.entries;
		this.writable = listing.writable;
		this.cloud.follow(path);
		this.#keepSelected(listing.entries);
	};

	async #refreshTrash() {
		const contents = await commands.listTrash().catch(() => null);
		if (!contents || this.view !== 'trash' || this.loading.active) return;
		this.trash.contents = contents;
		this.#keepSelected(this.trash.items);
	}

	#keepSelected(entries: FileEntry[]) {
		const present = new Set(entries.map((entry) => entry.path));
		for (const selected of this.selection) if (!present.has(selected)) this.selection.delete(selected);
	}

	applyChanges = (path: string, changes: Changes) => {
		if (this.view !== 'home' || this.currentPath !== path || this.loading.active) return;
		for (const removed of changes.gone) this.selection.delete(removed);
		this.entries = withChanges(this.entries, changes);
		this.cloud.follow(path);
	};

	/** Follows changes in the folders shown beside the current one as well. */
	watchBeside = (paths: string[]) => {
		this.#beside = paths;
		return this.#watch();
	};

	#watch = () => commands.watchDirectories({ viewer: this.#viewer, paths: [this.currentPath, ...this.#beside] });

	loadTrash = async () => {
		const token = this.loading.start();
		this.error = null;
		try {
			const trash = await commands.listTrash();
			if (!this.loading.isCurrent(token)) return;
			this.trash.contents = trash;
			this.selection.clear();
			this.#arrive('');
		} catch (caught) {
			if (!this.loading.isCurrent(token)) return;
			this.trash.clear();
			this.error = errorText(caught);
		} finally {
			this.loading.finish(token);
		}
	};

	chooseTrash = (location: string) => {
		this.selection.clear();
		this.trash.choose(location);
	};

	loadRecent = async () => {
		const token = this.loading.start();
		this.entries = [];
		try {
			const recent = await commands.recentFiles();
			if (!this.loading.isCurrent(token)) return;
			this.entries = recent;
			this.#arrive('');
		} catch (caught) {
			if (this.loading.isCurrent(token)) this.error = errorText(caught);
		} finally {
			this.loading.finish(token);
		}
	};

	navigate = async (path: string) => {
		this.#remember();
		this.tabs.navigate(this.#homeEntry(path));
		await this.loadDirectory(path);
	};

	showView = async (view: SidebarView) => {
		if (view === 'home' || this.root) return this.navigate(this.homePath);
		this.#remember();
		this.tabs.navigate({ path: this.currentPath || this.homePath, title: t(VIEW_TITLES[view]), view });
		await this.#enterView(view);
	};

	openTab = async (path = this.currentPath || this.homePath) => {
		this.#remember();
		this.tabs.open(this.#homeEntry(path));
		await this.loadDirectory(path);
	};

	openViewInTab = async (view: SidebarView) => {
		if (view === 'home' || this.root) return this.openTab(this.homePath);
		this.#remember();
		this.tabs.open({ path: this.currentPath || this.homePath, title: t(VIEW_TITLES[view]), view });
		await this.#enterView(view);
	};

	switchTab = (id: string) => {
		this.#remember();
		this.tabs.activeId = id;
		if (this.tabs.current) void this.#restore(this.tabs.current);
	};

	closeTab = (id: string) => {
		if (this.tabs.list.length === 1) return this.actions.closeWindow();
		const wasActive = this.tabs.activeId === id;
		this.tabs.close(id);
		if (wasActive && this.tabs.current) void this.#restore(this.tabs.current);
	};

	goBack = () => {
		this.#remember();
		const entry = this.tabs.back();
		if (entry) void this.#restore(entry);
	};

	goForward = () => {
		this.#remember();
		const entry = this.tabs.forward();
		if (entry) void this.#restore(entry);
	};

	goUp = () => {
		if (this.currentPath && this.currentPath !== '/') void this.navigate(parent(this.currentPath));
	};

	refresh = async () => {
		if (this.view === 'home') return this.loadDirectory(this.currentPath || this.homePath);
		await this.#enterView(this.view);
	};

	setSortBy = (sortBy: SortBy) => {
		settings.update((current) => ({
			...current,
			sortBy,
			sortAsc: current.sortBy === sortBy ? !current.sortAsc : true
		}));
	};

	setGroupBy = (groupBy: GroupBy) => {
		settings.update((current) => ({ ...current, groupBy }));
	};

	setViewMode = (mode: ViewMode) => {
		this.viewMode = mode;
		const path = trimTrailingSlash(this.currentPath);
		settings.update((current) => ({ ...current, folderViewModes: { ...current.folderViewModes, [path]: mode } }));
	};

	toggleHidden = async () => {
		settings.update((current) => ({ ...current, showHidden: !current.showHidden }));
		await this.loadDirectory(this.currentPath || this.homePath);
	};

	selectOnly = (path: string) => {
		this.selection.clear();
		this.selection.add(path);
	};

	replaceSelection = (paths: Iterable<string>) => {
		this.selection.clear();
		for (const path of paths) this.selection.add(path);
	};

	toggleSelected = (path: string) => {
		if (!this.selection.delete(path)) this.selection.add(path);
	};

	openEntry = (entry: Pick<FileEntry, 'path' | 'isDir'> | FileEntry) => {
		if ('locked' in entry && (entry.locked === 'file' || entry.locked === 'vault')) void encryption.open(this, entry);
		else if (entry.isDir) void this.navigate(entry.path);
		else if (this.cloud.documentAt(entry.path)) void documents.open(this, entry.path);
		else if (this.cloud.unreachable(entry.path)) this.notify(t('rover-cloud-unreachable'));
		else void this.openFile(entry.path);
	};

	openFile = async (path: string, app?: string) => {
		if (path.endsWith(`.${LOCKED_SUFFIX}`)) {
			await commands.getFileInfo({ path }).then((entry) => encryption.open(this, entry), this.notify);
			return;
		}
		try {
			const extract = app ? await api.openWithApp(path, app) : await api.openWithDefault(path);
			if (extract) await this.actions.extractNextTo(path);
		} catch (caught) {
			this.notify(caught);
		}
	};

	openContextMenu = (event: MouseEvent, entry?: FileEntry) => {
		if (this.#repeatedMenu(event, entry?.path ?? null)) return;
		if (entry && !this.selection.has(entry.path)) this.selectOnly(entry.path);
		this.placeMenu = null;
		this.contextMenu = { x: event.clientX, y: event.clientY, target: entry ?? null };
		void this.#findConverter();
	};

	#findConverter = async () => {
		this.converter = await commands.converterInstalled();
	};

	openPlaceMenu = (event: MouseEvent, place: SidebarPlace) => {
		if (this.#repeatedMenu(event, placeKey(place))) return;
		this.contextMenu = null;
		this.placeMenu = { x: event.clientX, y: event.clientY, place };
	};

	closeMenus = () => {
		this.contextMenu = null;
		this.placeMenu = null;
	};

	#repeatedMenu(event: MouseEvent, key: string | null) {
		event.preventDefault();
		event.stopPropagation();
		const previous = this.#lastContextMenu;
		const now = performance.now();
		const repeated =
			now - previous.at < DUPLICATE_EVENT_MS &&
			Math.abs(event.clientX - previous.x) < 2 &&
			Math.abs(event.clientY - previous.y) < 2 &&
			previous.key === key;
		if (!repeated) this.#lastContextMenu = { x: event.clientX, y: event.clientY, key, at: now };
		return repeated;
	}

	handleNavigationButton = (event: MouseEvent) => {
		if (event.button !== 3 && event.button !== 4) return;
		event.preventDefault();
		const now = performance.now();
		const previous = this.#lastNavigationButton;
		if (previous.button === event.button && now - previous.at < DUPLICATE_EVENT_MS) return;
		this.#lastNavigationButton = { button: event.button, at: now };
		if (event.button === 3) this.goBack();
		else this.goForward();
	};

	startCreate = (itemType: 'file' | 'folder') => {
		this.draft = { mode: 'create', itemType, targetPath: null, value: defaultName(itemType), originalName: null };
		this.contextMenu = null;
		this.selection.clear();
	};

	startRename = (entry: FileEntry) => {
		this.draft = {
			mode: 'rename',
			itemType: entry.isDir ? 'folder' : 'file',
			targetPath: entry.path,
			value: entry.name,
			originalName: entry.name
		};
		this.contextMenu = null;
	};

	updateDraft = (value: string) => {
		if (this.draft) this.draft.value = value;
	};

	cancelDraft = () => {
		this.draft = null;
	};

	commitDraft = async () => {
		const draft = this.draft;
		const name = draft?.value.trim();
		if (!draft || !name || name === (draft.originalName ?? defaultName(draft.itemType))) return this.cancelDraft();
		try {
			if (draft.mode === 'rename' && this.cloud.documentAt(draft.targetPath!)) {
				await documents.rename(draft.targetPath!, name);
				this.draft = null;
				await this.refreshListing(this.currentPath);
				return this.selectOnly(`${parent(draft.targetPath!)}/${name}`);
			}
			const entry =
				draft.mode === 'rename'
					? await commands.renameItem({ path: draft.targetPath!, newName: name })
					: draft.itemType === 'folder'
						? await commands.createDirectory({ path: this.currentPath, name })
						: await commands.createFile({ path: this.currentPath, name });
			this.draft = null;
			await this.refreshListing(this.currentPath);
			if (draft.mode === 'create') await this.revealCreated(entry);
			else this.selectOnly(entry.path);
		} catch (caught) {
			this.notify(caught);
		}
	};

	#homeEntry(path: string): TabHistoryEntry {
		return { path, title: path === this.homePath ? t('rover-place-home') : basename(path) || '/', view: 'home' };

	}

	#remember() {
		this.#recalling = null;
		this.tabs.remember(this.#capture());
	}

	#arrive(from: string) {
		this.arrival = { from, memory: this.#recalling };
		this.#recalling = null;
	}

	#reachable(path: string) {
		const root = this.root;
		return root === null || path === root || path.startsWith(`${root}/`) ? path : root;
	}

	#showListing(path: string, entries: FileEntry[], writable: boolean) {
		const from = this.currentPath;
		this.currentPath = path;
		this.entries = entries;
		this.writable = writable;
		this.cloud.follow(path);
		this.viewMode = this.viewMode === 'columns' ? 'columns' : viewModeForPath(path, entries, settings.value, this.userDirs);
		this.view = 'home';
		this.searchQuery = '';
		this.draft = null;
		this.closeMenus();
		this.selection.clear();
		this.#arrive(from);
	}

	async #restore(entry: TabHistoryEntry) {
		this.#recalling = entry.memory ?? null;
		if (entry.view === 'home') return this.loadDirectory(entry.path);
		this.currentPath = entry.path;
		await this.#enterView(entry.view);
	}

	async #enterView(view: SidebarView) {
		this.view = view;
		this.searchQuery = '';
		this.draft = null;
		this.closeMenus();
		this.error = null;
		this.selection.clear();
		this.loading.cancel();
		if (view === 'recent') await this.loadRecent();
		if (view === 'trash') await this.loadTrash();
	}
}

export function defaultName(itemType: 'file' | 'folder') {
	return itemType === 'folder' ? t('rover-default-folder-name') : `${t('rover-default-file-name')}.txt`;

}
