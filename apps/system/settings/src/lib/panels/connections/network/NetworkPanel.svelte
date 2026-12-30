<script lang="ts">
	import { t } from '@luft/i18n';
	import type { Wired } from '@luft/network';
	import { onMount } from 'svelte';
	import { app } from '#lib/state/app.svelte.js';
	import ConnectionPage from './connection/ConnectionPage.svelte';
	import type { Target } from '../../../../../adler/connections/network/mac';
	import EthernetPage from './ethernet/EthernetPage.svelte';
	import FirewallPage from './firewall/FirewallPage.svelte';
	import Overview from './Overview.svelte';
	import { useProxy } from './proxy/proxy.svelte';
	import ProxyPage from './proxy/ProxyPage.svelte';
	import { NetworkState } from './state.svelte';
	import VpnPage from './vpn/VpnPage.svelte';
	import KnownNetworks from './wifi/KnownNetworks.svelte';
	import { Post } from '../post/post.svelte';

	interface Editing {
		target: Target;
		title: string;
	}

	const connections = new NetworkState();
	const proxy = useProxy();
	const post = new Post();

	let editing = $state<Editing | null>(null);
	let browsingKnown = $state(false);
	let phoneDevice = $state<string | null>(null);

	let network = $derived(connections.network);
	let section = $derived(app.section);
	let phone = $derived(connections.phones.find((candidate) => candidate.device === phoneDevice));

	const close = () => (app.section = null);
	const configure = (target: Target, title: string) => (editing = { target, title });

	onMount(() => connections.start());

	$effect(() => {
		void post.settings.values.name;
		void post.settings.values.folder;
		void post.load();
	});
</script>

<svelte:window onfocus={() => post.load()} />

{#if network && editing}
	<ConnectionPage target={editing.target} title={editing.title} {network} onclose={() => (editing = null)} />
{:else if network && browsingKnown}
	<KnownNetworks {network} onconfigure={configure} onclose={() => (browsingKnown = false)} />
{:else if phone}
	<EthernetPage title={connections.wiredTitle(phone)} {connections} wired={[phone]} onconfigure={configure} onclose={() => (phoneDevice = null)} />
{:else if connections.cables.length && section === 'ethernet'}
	<EthernetPage title={t('settings-page-ethernet')} {connections} wired={connections.cables} onconfigure={configure} onclose={close} />
{:else if network && section === 'vpn'}
	<VpnPage {connections} vpns={network.vpns} onconfigure={configure} onclose={close} />
{:else if connections.firewall && section === 'firewall'}
	<FirewallPage {connections} firewall={connections.firewall} onclose={close} />
{:else if proxy.available && section === 'proxy'}
	<ProxyPage {proxy} onclose={close} />
{:else if network}
	<Overview
		{connections}
		{network}
		{proxy}
		{post}
		onopen={(page) => (app.section = page)}
		onphone={(wired: Wired) => (phoneDevice = wired.device)}
		onknown={() => (browsingKnown = true)}
		onconfigure={configure}
	/>
{/if}
