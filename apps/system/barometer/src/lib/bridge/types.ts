import type { AppState, Catalog, Entry, commands, Details, Devices, ListedProcess, Signal, Snapshot, Tick, Wait } from '#lib/bindings.js';

export type View = Parameters<typeof commands.monitorView>[0];
export type SavedSettings = Parameters<typeof commands.settingsWrite>[0];

export interface Backend extends SystemBackend {
	appState(): Promise<AppState>;
	saveSettings(settings: SavedSettings): Promise<unknown>;
}

export interface SystemBackend {
	view(view: View): Promise<unknown>;
	configure(interval: number, history: number): Promise<unknown>;
	snapshot(after: number): Promise<Snapshot>;
	details(pid: number): Promise<Details>;
	signal(processes: ListedProcess[], signal: Signal): Promise<unknown>;
	signalApp(key: string, signal: Signal): Promise<unknown>;
	openApp(key: string, token: string | null): Promise<unknown>;
	stopApp(key: string): Promise<unknown>;
	priority(pid: number, nice: number): Promise<unknown>;
	priorityApp(key: string, nice: number): Promise<unknown>;
	onTick(callback: (tick: Tick) => void): void;
	onDevices(callback: (devices: Devices) => void): void;
	onEntries(callback: (entries: Entry[]) => void): void;
	onWaits(callback: (waits: Wait[]) => void): void;
	onCatalog(callback: (catalog: Catalog) => void): void;
	onProcesses(callback: (rows: Float32Array) => void): void;
}
