import { commands, events, type InstalledFromStore, type StoreState } from '#lib/bindings.js';
import { SLOW } from '#lib/bridge/index.js';

const CATALOG_EVERY_MS = 6 * 60 * 60 * 1000;
const REVOCATIONS_EVERY_MS = 60 * 60 * 1000;

class Catalog {
	version = $state(0);
	state = $state<StoreState | null>(null);
	private started = false;
	private catalogTimer: ReturnType<typeof setInterval> | null = null;
	private revocationsTimer: ReturnType<typeof setInterval> | null = null;
	private pendingRefresh = false;
	private pendingRevocations = false;
	private onVisibility: (() => void) | null = null;

	async start() {
		if (this.started) return;
		this.started = true;
		events.schelfLibrary(async () => (this.state = await commands.storeState()));
		this.state = await commands.storeState();
		void this.refresh();
		this.catalogTimer = setInterval(() => {
			if (document.hidden) {
				this.pendingRefresh = true;
				return;
			}
			void this.refresh();
		}, CATALOG_EVERY_MS);
		this.revocationsTimer = setInterval(() => {
			if (document.hidden) {
				this.pendingRevocations = true;
				return;
			}
			void this.checkRevocations();
		}, REVOCATIONS_EVERY_MS);
		this.onVisibility = () => {
			if (document.hidden) return;
			if (this.pendingRefresh) {
				this.pendingRefresh = false;
				void this.refresh();
			}
			if (this.pendingRevocations) {
				this.pendingRevocations = false;
				void this.checkRevocations();
			}
		};
		document.addEventListener('visibilitychange', this.onVisibility);
	}

	stop() {
		if (!this.started) return;
		this.started = false;
		if (this.catalogTimer !== null) clearInterval(this.catalogTimer);
		if (this.revocationsTimer !== null) clearInterval(this.revocationsTimer);
		if (this.onVisibility) document.removeEventListener('visibilitychange', this.onVisibility);
		this.catalogTimer = null;
		this.revocationsTimer = null;
		this.onVisibility = null;
		this.pendingRefresh = false;
		this.pendingRevocations = false;
	}

	async refresh() {
		this.state = await commands.storeRefresh(SLOW).catch(() => this.state);
		this.version += 1;
	}

	async checkRevocations() {
		this.state = await commands.storeRevocations(SLOW).catch(() => this.state);
	}

	installed(id: string): InstalledFromStore | null {
		return this.state?.installed.find((app) => app.id === id) ?? null;
	}
}

export const catalog = new Catalog();
