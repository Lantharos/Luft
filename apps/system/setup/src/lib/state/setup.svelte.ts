import { i18n } from '@luft/i18n';
import { appearance } from '@luft/ui';
import { commands, type Hardware, type NewNetwork, type TrustState } from '#lib/bindings.js';
import { NO_HARDWARE } from '#lib/bridge/system.js';
import { flow, type Step } from './flow.svelte.js';
import { install } from './install.svelte.js';
import { organization } from './organization.svelte.js';
import { regional } from './regional.svelte.js';

async function onCable() {
	const network = await commands.networkOpen().catch(() => null);
	void commands.networkClose().catch(() => {});
	return network?.wired.some((link) => link.state === 'connected') ?? false;
}

function firstBootSkips(trust: TrustState | null, hardware: Hardware, newNetworks: NewNetwork[]): Step[] {
	const skips: Step[] = [];
	if (!newNetworks.length) skips.push('network-type');
	if (!trust || trust.secureBoot !== 'on' || trust.key === 'enrolled' || !trust.keyAvailable) skips.push('secure-boot');
	if (!hardware.fingerprint && !hardware.securityKey) skips.push('fingerprint');
	return skips;
}

class SetupState {
	hardware = $state<Hardware>(NO_HARDWARE);
	trust = $state<TrustState | null>(null);
	secureBootCode = $state('');
	refusedFingers = $state<string[]>([]);
	newNetworks = $state<NewNetwork[]>([]);
	ready = $state(false);

	async start() {
		const state = await commands.appState();
		const stops = [appearance.start(state)];
		await i18n.ready;
		this.hardware = state.hardware;
		install.encryption = state.encryption;
		stops.push(await install.start(state.hardware, state.meet));
		const phase = install.status?.phase ?? 'live';
		this.trust = await commands.trustState().catch(() => null);
		if (phase === 'first-boot') {
			void regional.adoptFormats().catch(() => {});
			this.newNetworks = (await commands.networkFirewall().catch(() => null))?.unclassified ?? [];
			flow.begin(phase, firstBootSkips(this.trust, this.hardware, this.newNetworks));
		} else if (phase === 'handover') {
			flow.begin(phase, firstBootSkips(this.trust, this.hardware, []));
		} else {
			await regional.start();
			const skips: Step[] = install.status?.release.early ? ['organization'] : ['early', 'organization'];
			if (await onCable()) skips.push('network');
			flow.begin(phase, skips);
		}
		if (phase === 'live' || phase === 'installed') stops.push(await organization.start());
		else if (phase === 'unclaimed') void organization.lookUp();
		this.ready = true;
		return () => stops.forEach((stop) => stop());
	}
}

export const setup = new SetupState();
