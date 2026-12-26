<script lang="ts">
	import BrickWallShield from '@luft/symbols/icons/brick-wall-shield';
	import Globe from '@luft/symbols/icons/globe';
	import House from '@luft/symbols/icons/house';
	import { i18n, t } from '@luft/i18n';
	import { errorText, Row, Section } from '@luft/ui';
	import SubPage from '#lib/components/shell/SubPage.svelte';
	import StateHero from '#lib/components/cards/StateHero.svelte';
	import OptionTiles from '#lib/components/tiles/OptionTiles.svelte';
	import { waitForPerson, type Firewall, type FirewallAccess, type FirewallApp, type GuardedNetwork, type NetworkType, type OpenPort } from '@luft/network';
	import { commands } from '#lib/bindings.js';
	import { extensions } from '#lib/panels/personalization/extensions/extensions.svelte.js';
	import { policy } from '#lib/state/policy.svelte.js';
	import type { NetworkState } from '../state.svelte';
	import AppsSection from './AppsSection.svelte';
	import HowDialog from './HowDialog.svelte';
	import ServicesGroup from './ServicesGroup.svelte';
	import { firewallSummary } from './summary';

	interface Props {
		connections: NetworkState;
		firewall: Firewall;
		onclose: () => void;
	}

	let { connections, firewall, onclose }: Props = $props();

	let listening = $derived((extensions.list ?? []).filter((extension) => extension.enabled && extension.listen.length));

	void extensions.load();

	let explaining = $state(false);
	let problem = $state('');

	let types = $derived<{ value: NetworkType; label: string }[]>([
		{ value: 'home', label: t('settings-network-firewall-home') },
		{ value: 'public', label: t('settings-network-firewall-public') }
	]);

	const TYPE_ICONS = { home: House, public: Globe };

	const portList = (ports: number[]) => new Intl.ListFormat(i18n.formats, { type: 'conjunction' }).format(ports.map(String));

	let unchosen = $derived(firewall.networks.some((network) => !network.networkType));
	let locked = $derived(policy.current?.firewall['home-networks'] === false);

	async function attempt(action: () => Promise<unknown>) {
		problem = '';
		try {
			await action();
			await connections.refreshFirewall();
			return true;
		} catch (reason) {
			problem = errorText(reason);
			return false;
		}
	}

	function classify(network: GuardedNetwork, networkType: NetworkType) {
		void attempt(() => commands.networkSetType({ connection: network.connection, networkType }));
	}

	function allow(app: FirewallApp, access: FirewallAccess) {
		void attempt(() => commands.networkSetAppAccess({ kind: app.kind, id: app.id, access }, waitForPerson));
	}

	function forget(app: FirewallApp) {
		void attempt(() => commands.networkForgetApp({ kind: app.kind, id: app.id }, waitForPerson));
	}

	async function closePort(port: OpenPort) {
		await attempt(() => commands.networkClosePort(port, waitForPerson));
	}
</script>

<SubPage title={t('settings-page-firewall')} {onclose}>
	{#if problem}
		<p class="-my-3 px-2 text-[13px] text-[var(--danger)]">{problem}</p>
	{/if}

	<StateHero
		title={firewallSummary(firewall) ?? t('settings-network-firewall-offline')}
		detail={unchosen ? t('settings-network-firewall-unchosen') : t('settings-network-firewall.description')}
		icon={BrickWallShield}
		tint="connections"
	>
		{#snippet trailing()}
			<button type="button" class="button" onclick={() => (explaining = true)}>{t('settings-network-firewall-how')}</button>
		{/snippet}
	</StateHero>

	{#each firewall.networks as network (network.connection)}
		<OptionTiles title={network.name} options={types} value={network.networkType ?? 'public'} disabled={locked} onchange={(networkType) => classify(network, networkType)}>
			{#snippet visual(option)}
				{const Icon = $derived(TYPE_ICONS[option.value])}
				<Icon size={26} />
			{/snippet}
		</OptionTiles>
	{/each}

	<AppsSection apps={firewall.apps} onchange={allow} onforget={forget} />

	{#if listening.length}
		<Section title={t('settings-network-firewall-extensions')}>
			{#each listening as extension (extension.id)}
				<Row title={extension.name} description={t('settings-network-firewall-extension-ports', { count: extension.listen.length, ports: portList(extension.listen) })} />
			{/each}
		</Section>
	{/if}

	<ServicesGroup ports={firewall.openPorts} onopen={(port) => attempt(() => commands.networkOpenPort(port, waitForPerson))} onclosePort={closePort} />
</SubPage>

{#if explaining}
	<HowDialog onclose={() => (explaining = false)} />
{/if}
