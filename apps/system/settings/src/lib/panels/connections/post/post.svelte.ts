import { errorText } from '@luft/ui';
import type { Firewall } from '@luft/network';
import { commands, type PostState } from '#lib/bindings.js';
import { useSettings } from '#lib/state/gsettings.svelte.js';
import { POST_KEYS, POST_SCHEMA, type PostSettings, type Visibility } from './settings';

export class Post {
	settings = useSettings<PostSettings>(POST_SCHEMA, [...POST_KEYS]);
	info = $state<PostState | null>(null);
	firewall = $state<Firewall | null>(null);
	problem = $state('');

	visibility = $derived<Visibility>(this.settings.values.visibility ?? 'your-devices');
	devices = $derived(this.settings.values.devices ?? []);
	network = $derived(this.firewall?.networks[0] ?? null);
	publicHere = $derived(this.visibility !== 'no-one' && this.network !== null && this.network.networkType !== 'home');

	async load() {
		this.info = await commands.postState().catch(() => null);
		this.firewall = await commands.networkFirewall().catch(() => null);
	}

	async attempt(action: () => Promise<unknown>) {
		this.problem = '';
		try {
			await action();
		} catch (reason) {
			this.problem = errorText(reason);
		}
	}

	makeHome() {
		const connection = this.network?.connection;
		if (connection) void this.attempt(() => commands.networkSetType({ connection, networkType: 'home' }).then(() => this.load()));
	}

	forget(id: string) {
		void this.settings.set(
			'devices',
			this.devices.filter(([known]) => known !== id)
		);
	}
}
