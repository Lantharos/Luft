<script lang="ts">
	import EthernetPort from '@luft/symbols/icons/ethernet-port';
	import Smartphone from '@luft/symbols/icons/smartphone';
	import { t } from '@luft/i18n';
	import { Row, Section, Switch } from '@luft/ui';
	import StateHero from '#lib/components/cards/StateHero.svelte';
	import SubPage from '#lib/components/shell/SubPage.svelte';
	import ValueChips from '#lib/components/values/ValueChips.svelte';
	import type { Wired } from '@luft/network';
	import type { Target } from '../../../../../../adler/connections/network/mac';
	import { detailRows } from '../describe';
	import type { NetworkState } from '../state.svelte';

	interface Props {
		title: string;
		connections: NetworkState;
		wired: Wired[];
		onconfigure: (target: Target, title: string) => void;
		onclose: () => void;
	}

	let { title, connections, wired, onconfigure, onclose }: Props = $props();
</script>

<SubPage {title} {onclose}>
	{#each wired as device (device.device)}
		{const name = $derived(connections.wiredTitle(device))}
		{const rows = $derived(device.details ? detailRows(device.details) : [])}
		<div class="flex flex-col gap-3">
			<StateHero title={name} icon={device.phone ? Smartphone : EthernetPort} tint="connections" detail={connections.wiredSummary(device)}>
				{#snippet trailing()}
					<Switch
						label={name}
						checked={device.state === 'connected' || device.state === 'connecting'}
						disabled={device.state === 'unplugged'}
						onchange={(on) => connections.toggleWired(device, on)}
					/>
				{/snippet}
			</StateHero>
			{#if rows.length || device.connection}
				<Section>
					{#each rows as [label, values] (label)}
						<Row title={label}>
							{#if values.length > 1}
								<ValueChips title={label} {values} shown={1} />
							{:else}
								<span class="text-[var(--text-soft)] wrap-anywhere" data-selectable>{values[0]}</span>
							{/if}
						</Row>
					{/each}
					{#if device.connection}
						{const path = $derived(device.connection)}
						<Row title={t('settings-network-connection-settings')} onclick={() => onconfigure({ kind: 'wired', path, device: device.device }, name)} />
					{/if}
				</Section>
			{/if}
		</div>
	{/each}
</SubPage>
