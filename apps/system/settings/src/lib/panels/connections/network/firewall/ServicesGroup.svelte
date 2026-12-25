<script lang="ts">
	import X from '@luft/symbols/icons/x';
	import { t } from '@luft/i18n';
	import { IconButton, Spinner } from '@luft/ui';
	import type { OpenPort } from '@luft/network';
	import AddTile from '#lib/components/cards/AddTile.svelte';
	import BigValue from '#lib/components/cards/BigValue.svelte';
	import Card from '#lib/components/cards/Card.svelte';
	import Dash from '#lib/components/cards/Dash.svelte';
	import Group from '#lib/components/cards/Group.svelte';
	import { policy } from '#lib/state/policy.svelte.js';
	import OpenPortDialog from './OpenPortDialog.svelte';
	import { portDescription } from './ports';

	interface Props {
		ports: OpenPort[];
		onopen: (port: OpenPort) => Promise<boolean>;
		onclosePort: (port: OpenPort) => Promise<void>;
	}

	let { ports, onopen, onclosePort }: Props = $props();

	let closing = $state<string | null>(null);
	let adding = $state(false);

	const portKey = (port: OpenPort) => `${port.port}/${port.protocol}`;

	async function close(port: OpenPort) {
		closing = portKey(port);
		await onclosePort(port);
		closing = null;
	}
</script>

<Group title={t('settings-network-firewall-services')}>
	<Dash>
		{#each ports as port (portKey(port))}
			<Card title={portDescription(port)} span={2}>
				{#snippet action()}
					{#if closing === portKey(port)}
						<Spinner />
					{:else}
						<IconButton icon={X} label={t('settings-network-firewall-close-port')} disabled={closing !== null} onclick={() => close(port)} />
					{/if}
				{/snippet}
				<BigValue value={String(port.port)} mono />
			</Card>
		{/each}
		<AddTile title={t('settings-network-firewall-open-port-open')} disabled={policy.current?.firewall['open-ports'] === false} onclick={() => (adding = true)} />
	</Dash>
</Group>

{#if adding}
	<OpenPortDialog {onopen} onclose={() => (adding = false)} />
{/if}
