import { commands } from '#lib/bindings.js';
import type { ListColumn, Settings } from '#lib/bindings.js';

export const DEFAULT_LIST_COLUMNS: ListColumn[] = [
	{ id: 'date', width: 150, visible: true },
	{ id: 'size', width: 84, visible: true },
	{ id: 'kind', width: 132, visible: true }
];

const DEFAULT_SETTINGS: Settings = {
	folderViewModes: {},
	sortBy: 'name',
	sortAsc: true,
	showHidden: false,
	sidebar: [],
	gridSize: 88,
	detailsOpen: false,
	listColumns: DEFAULT_LIST_COLUMNS,
	groupBy: 'none',
	networkPlaces: [],
	recentServers: [],
	trustedFolders: [],
	vaultIdleMinutes: 0
};

class SettingsState {
	value = $state<Settings>(DEFAULT_SETTINGS);
	#saving = false;
	#dirty = false;

	update(change: (current: Settings) => Settings) {
		this.value = change(this.value);
		void this.#persist();
	}

	async #persist() {
		if (this.#saving) {
			this.#dirty = true;
			return;
		}
		this.#saving = true;
		do {
			this.#dirty = false;
			await commands.updateSettings({ settings: $state.snapshot(this.value) }).catch((error) => console.error('Could not save settings', error));
		} while (this.#dirty);
		this.#saving = false;
	}
}

export const settings = new SettingsState();

