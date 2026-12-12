<script lang="ts">
	import BrickWallShield from '@luft/symbols/icons/brick-wall-shield';
	import { t } from '@luft/i18n';
	import type { Firewall } from '@luft/network';
	import { commands } from '#lib/bindings.js';
	import { app } from '#lib/state/app.svelte.js';
	import { firewallSummary } from '#lib/panels/connections/network/firewall/summary.js';
	import StatusCard from './StatusCard.svelte';

	let firewall = $state<Firewall | null>(null);

	$effect(() => {
		void commands
			.networkFirewall()
			.then((current) => (firewall = current))
			.catch(() => {});
	});
</script>

{#if firewall}
	<StatusCard title={t('settings-page-firewall')} detail={firewallSummary(firewall)} icon={BrickWallShield} onclick={() => app.open('network/firewall')} />
{/if}
