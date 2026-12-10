import { t } from '@luft/i18n';
import type { Firewall, Network, Vpn, Wifi, Wired } from '@luft/network';
import { commands, events } from '#lib/bindings.js';
import { linkLabel, speedLabel } from './describe';

export class NetworkState {
	network = $state<Network | null>(null);
	firewall = $state<Firewall | null>(null);
	problems = $state<Record<string, string>>({});

	start() {
		const stopChanged = events.networkChanged((next) => {
			this.network = next;
			void this.refreshFirewall();
		});
		const stopFailed = events.networkFailed((failure) => {
			const vpn = this.network?.vpns.find((candidate) => candidate.active === failure.path || candidate.name === failure.name);
			const wired = this.network?.wired.find((candidate) => candidate.device === failure.path);
			const key = wired?.device ?? vpn?.connection;
			if (key) this.problems[key] = t('settings-network-connect-failed');
		});
		void commands.networkOpen().then((initial) => (this.network = initial));
		void this.refreshFirewall();
		return () => {
			stopChanged();
			stopFailed();
			void commands.networkClose();
		};
	}

	async refreshFirewall() {
		this.firewall = await commands.networkFirewall().catch(() => null);
	}

	wifiSummary(wifi: Wifi) {
		if (!wifi.hardwareEnabled) return t('settings-network-wifi-hardware-off');
		const connected = wifi.enabled && wifi.networks.find((candidate) => candidate.state === 'connected');
		return connected ? t('settings-network-wifi-connected', { network: connected.ssid }) : undefined;
	}

	wifiConnection = $derived(this.network?.wifi?.enabled ? this.network.wifi.networks.find((candidate) => candidate.state === 'connected') : undefined);
	wiredConnection = $derived(this.network?.wired.find((wired) => wired.state === 'connected'));

	cables = $derived(this.network?.wired.filter((wired) => !wired.phone) ?? []);
	phones = $derived(this.network?.wired.filter((wired) => wired.phone) ?? []);

	wiredTitle(wired: Wired) {
		if (wired.phone) return wired.name || t('settings-network-phone');
		return this.cables.length > 1 ? t('settings-network-ethernet-named', { name: wired.name }) : t('settings-network-ethernet');
	}

	wiredSummary(wired: Wired) {
		if (this.problems[wired.device]) return this.problems[wired.device];
		if (wired.state === 'connected' && wired.speed) return t('settings-network-wired-connected', { speed: speedLabel(wired.speed) });
		return wired.state === 'disconnected' ? undefined : linkLabel(wired.state);
	}

	vpnSummary(vpn: Vpn) {
		return this.problems[vpn.connection] ?? (vpn.state === 'disconnected' ? undefined : linkLabel(vpn.state));
	}

	toggleWired(wired: Wired, on: boolean) {
		void this.attempt(wired.device, () => (on ? commands.networkActivate({ device: wired.device }) : commands.networkDisconnect({ device: wired.device })));
	}

	toggleVpn(vpn: Vpn, on: boolean) {
		void this.attempt(vpn.connection, () => (on ? commands.networkActivate({ connection: vpn.connection }) : commands.networkDeactivate({ active: vpn.active! })));
	}

	private async attempt(key: string, action: () => Promise<unknown>) {
		delete this.problems[key];
		try {
			await action();
		} catch {
			this.problems[key] = t('settings-network-connect-failed');
		}
	}
}
