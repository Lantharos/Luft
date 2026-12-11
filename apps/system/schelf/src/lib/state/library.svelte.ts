import { commands, events, type CatalogApp, type InstalledApp, type Updates } from '#lib/bindings.js';
import { SLOW } from '#lib/bridge/index.js';

class Library {
	installed = $state.raw<InstalledApp[]>([]);
	loaded = $state(false);
	updates = $state.raw<Updates | null>(null);
	checking = $state(false);
	error = $state<string | null>(null);

	#byKey = $derived(new Map(this.installed.map((app) => [app.key, app])));
	#byListing = $derived(new Map(this.installed.filter((app) => app.listing).map((app) => [app.listing!, app])));
	#byFlatpak = $derived(new Map(this.installed.filter((app) => app.source === 'flatpak').map((app) => [app.id, app])));
	#byDebian = $derived(new Map(this.installed.filter((app) => app.source === 'debian' && app.package).map((app) => [app.package!, app])));
	#bySystem = $derived(new Map(this.installed.filter((app) => app.source === 'system').map((app) => [app.id, app])));
	#updatesByKey = $derived(new Map((this.updates?.apps ?? []).map((update) => [update.key, update])));

	async start() {
		await this.watch();
		void this.check();
	}

	async watch() {
		events.schelfLibrary(({ keys, action, succeeded }) => {
			if (succeeded && action !== 'install') this.forget(keys);
			void this.refresh();
		});
		await this.refresh();
	}

	async refresh() {
		this.installed = await commands.libraryInstalled();
		this.loaded = true;
	}

	async check() {
		if (this.checking) return;
		this.checking = true;
		try {
			this.updates = await commands.updatesCheck(SLOW);
			this.error = null;
		} catch (reason) {
			this.error = String(reason);
		} finally {
			this.checking = false;
		}
	}

	private forget(keys: string[]) {
		if (this.updates) this.updates = { ...this.updates, apps: this.updates.apps.filter((update) => !keys.includes(update.key)) };
	}

	byKey(key: string) {
		return this.#byKey.get(key) ?? null;
	}

	flatpak(id: string) {
		return this.#byFlatpak.get(id) ?? null;
	}

	deb(name: string) {
		return this.#byDebian.get(name) ?? null;
	}

	system(name: string) {
		return this.#bySystem.get(name) ?? null;
	}

	forListing(listing: Pick<CatalogApp, 'origin' | 'id' | 'package'>) {
		if (listing.origin === 'schelf') return this.#byListing.get(listing.id) ?? null;
		if (listing.origin === 'flathub') return this.flatpak(listing.id);
		return this.system(listing.package ?? listing.id);
	}

	update(key: string) {
		return this.#updatesByKey.get(key) ?? null;
	}

	get updateCount() {
		return this.updates?.apps.length ?? 0;
	}
}

export const library = new Library();
