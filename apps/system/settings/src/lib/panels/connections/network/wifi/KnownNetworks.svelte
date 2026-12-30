<script lang="ts">
	import Settings from '@luft/symbols/icons/settings';
	import { t } from '@luft/i18n';
	import { ConfirmDialog, errorText, IconButton, Row, Section, Segmented, Spinner } from '@luft/ui';
	import SubPage from '#lib/components/shell/SubPage.svelte';
	import { waitForPerson, type Known, type Network, type NetworkType } from '@luft/network';
	import { commands } from '#lib/bindings.js';
	import type { Target } from '../../../../../../adler/connections/network/mac';
	import { linkLabel } from '../describe';

	interface Props {
		network: Network;
		onconfigure: (target: Target, title: string) => void;
		onclose: () => void;
	}

	let { network, onconfigure, onclose }: Props = $props();

	let forgetting = $state<Known | null>(null);
	let problem = $state('');

	let types = $derived<{ value: NetworkType; label: string }[]>([
		{ value: 'home', label: t('settings-network-firewall-home') },
		{ value: 'public', label: t('settings-network-firewall-public') }
	]);

	let nearby = $derived(new Map((network.wifi?.networks ?? []).map((candidate) => [candidate.ssid, candidate])));

	function describe(known: Known) {
		const seen = nearby.get(known.ssid);
		if (!seen) return undefined;
		return seen.state === 'disconnected' ? t('settings-network-known-in-range') : linkLabel(seen.state);
	}

	async function classify(known: Known, networkType: NetworkType) {
		problem = '';
		try {
			await commands.networkSetType({ connection: known.connection, networkType });
		} catch (reason) {
			problem = errorText(reason);
		}
	}

	$effect(() => {
		if (network.known.length === 0) onclose();
	});
</script>

<SubPage title={t('settings-network-known')} {onclose}>
	{#if problem}
		<p class="-my-3 px-2 text-[13px] text-[var(--danger)]">{problem}</p>
	{/if}

	<Section>
		{#each network.known as known (known.connection)}
			<Row title={known.ssid} description={describe(known) ?? (known.managed ? t('ui-row-managed') : undefined)}>
				{#if nearby.get(known.ssid)?.state === 'connecting'}<Spinner />{/if}
				<Segmented label={known.ssid} options={types} value={known.networkType ?? 'public'} onchange={(networkType) => classify(known, networkType)} />
				{#if !known.managed}
					<IconButton
						icon={Settings}
						label={t('settings-network-wifi-settings')}
						onclick={() => onconfigure({ kind: 'wifi', path: known.connection, ssid: known.ssid }, known.ssid)}
					/>
					<button type="button" class="button" onclick={() => (forgetting = known)}>{t('settings-network-forget.button')}</button>
				{/if}
			</Row>
		{/each}
	</Section>
</SubPage>

{#if forgetting}
	{const known = $derived(forgetting)}
	<ConfirmDialog
		title={t('settings-network-forget-title', { network: known.ssid })}
		description={t('settings-network-forget-description')}
		action={t('settings-network-forget.button')}
		danger
		run={() => commands.networkRemove({ path: known.connection }, waitForPerson).then(() => true)}
		onclose={() => (forgetting = null)}
	/>
{/if}
