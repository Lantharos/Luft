<script lang="ts">
	import BrickWallShield from '@luft/symbols/icons/brick-wall-shield';
	import EthernetPort from '@luft/symbols/icons/ethernet-port';
	import Globe from '@luft/symbols/icons/globe';
	import History from '@luft/symbols/icons/history';
	import Plane from '@luft/symbols/icons/plane';
	import Shield from '@luft/symbols/icons/shield';
	import Smartphone from '@luft/symbols/icons/smartphone';
	import { t } from '@luft/i18n';
	import { Row, Section, Switch } from '@luft/ui';
	import type { Network, Wired } from '@luft/network';
	import { commands } from '#lib/bindings.js';
	import MoreButton from '#lib/components/tiles/MoreButton.svelte';
	import NavGrid from '#lib/components/tiles/NavGrid.svelte';
	import NavTile from '#lib/components/tiles/NavTile.svelte';
	import { hiddenByPolicy } from '#lib/panels/registry.js';
	import PostMore from '../post/PostMore.svelte';
	import type { Post } from '../post/post.svelte';
	import PostSection from '../post/PostSection.svelte';
	import type { Target } from '../../../../../adler/connections/network/mac';
	import { firewallSummary } from './firewall/summary';
	import ConnectionHero from './overview/ConnectionHero.svelte';
	import { proxyLabel, type Proxy } from './proxy/proxy.svelte';
	import type { NetworkState } from './state.svelte';
	import JoinDialog from './wifi/JoinDialog.svelte';
	import WifiSection from './wifi/WifiSection.svelte';

	type Page = 'ethernet' | 'vpn' | 'firewall' | 'proxy';

	interface Props {
		connections: NetworkState;
		network: Network;
		proxy: Proxy;
		post: Post;
		onopen: (page: Page) => void;
		onphone: (phone: Wired) => void;
		onknown: () => void;
		onconfigure: (target: Target, title: string) => void;
	}

	let { connections, network, proxy, post, onopen, onphone, onknown, onconfigure }: Props = $props();

	let joiningHidden = $state(false);

	let activeVpn = $derived(network.vpns.find((vpn) => vpn.state !== 'disconnected'));
	let vpnValue = $derived(activeVpn ? (connections.problems[activeVpn.connection] ?? activeVpn.name) : t(network.vpns.length ? 'settings-network-vpn-off' : 'settings-network-vpn-none'));
	let showPost = $derived(!hiddenByPolicy('post'));
	let empty = $derived(!network.wifi && !network.airplane && !network.wired.length);
</script>

{#if empty}
	<Section>
		<Row title={t('settings-network-empty')} description={t('settings-network-empty.description')} />
	</Section>
{:else}
	<ConnectionHero {connections} {network} {onconfigure} />
{/if}

{#if network.wifi?.enabled}
	<WifiSection wifi={network.wifi} {onconfigure} />
{/if}

<NavGrid>
	{#if !hiddenByPolicy('network/vpn')}
		<NavTile title={t('settings-network-vpn')} icon={Shield} tint="connections" value={vpnValue} alert={Boolean(activeVpn && connections.problems[activeVpn.connection])} onclick={() => onopen('vpn')} />
	{/if}
	{#if connections.firewall && !hiddenByPolicy('network/firewall')}
		<NavTile title={t('settings-page-firewall')} icon={BrickWallShield} tint="connections" value={firewallSummary(connections.firewall)} onclick={() => onopen('firewall')} />
	{/if}
	{#if proxy.available && !hiddenByPolicy('network/proxy')}
		<NavTile
			title={t('settings-network-proxy')}
			icon={Globe}
			tint="connections"
			value={proxy.mode === 'none' ? t('settings-network-proxy-off') : proxyLabel(proxy.mode)}
			onclick={() => onopen('proxy')}
		/>
	{/if}
	{#if connections.cables.length && !hiddenByPolicy('network/ethernet')}
		<NavTile title={t('settings-page-ethernet')} icon={EthernetPort} tint="connections" value={connections.wiredSummary(connections.cables[0])} onclick={() => onopen('ethernet')} />
	{/if}
	{#each connections.phones as phone (phone.device)}
		<NavTile title={connections.wiredTitle(phone)} icon={Smartphone} tint="connections" value={connections.wiredSummary(phone)} onclick={() => onphone(phone)} />
	{/each}
</NavGrid>

{#if showPost}
	<PostSection {post} />
{/if}

<MoreButton title={t('settings-network-more')}>
	<Section>
		{#if network.airplane}
			{const airplane = $derived(network.airplane)}
			<Row title={t('settings-network-airplane')} icon={Plane} description={airplane.hardware ? t('settings-network-airplane-hardware') : undefined}>
				<Switch label={t('settings-network-airplane')} checked={airplane.enabled || airplane.hardware} disabled={airplane.hardware} onchange={(enabled) => commands.networkSetAirplane({ enabled })} />
			</Row>
		{/if}
		{#if network.known.length}
			<Row title={t('settings-network-known')} icon={History} description={t('settings-network-known-count', { count: network.known.length })} onclick={onknown} />
		{/if}
		{#if network.wifi?.enabled}
			<Row title={t('settings-network-hidden-open')} onclick={() => (joiningHidden = true)} />
		{/if}
	</Section>
	{#if showPost}
		<PostMore {post} />
	{/if}
</MoreButton>

{#if joiningHidden && network.wifi}
	<JoinDialog device={network.wifi.device} onclose={() => (joiningHidden = false)} />
{/if}
