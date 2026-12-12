<script lang="ts">
	import { t } from '@luft/i18n';
	import { Dialog, Segmented, Spinner, TextField } from '@luft/ui';
	import type { OpenPort, Protocol } from '@luft/network';
	import { portProblem, protocolLabel } from './ports';

	interface Props {
		onopen: (port: OpenPort) => Promise<boolean>;
		onclose: () => void;
	}

	let { onopen, onclose }: Props = $props();

	let port = $state('');
	let protocol = $state<Protocol>('tcp');
	let opening = $state(false);

	let problem = $derived(portProblem(port));
	let ready = $derived(Boolean(port.trim()) && !problem && !opening);
	let protocols = $derived<{ value: Protocol; label: string }[]>([
		{ value: 'tcp', label: protocolLabel('tcp') },
		{ value: 'udp', label: protocolLabel('udp') }
	]);

	async function open() {
		if (!ready) return;
		opening = true;
		if (await onopen({ port: Number(port), protocol, networks: 'home' })) onclose();
		opening = false;
	}
</script>

<Dialog title={t('settings-network-firewall-open-port')} description={t('settings-network-firewall-open-port.description')} {onclose}>
	<div class="flex items-start gap-2">
		<div class="flex-1">
			<TextField
				label={t('settings-network-firewall-port-number')}
				bind:value={port}
				placeholder={t('settings-network-firewall-port-number')}
				inputmode="numeric"
				error={problem}
				live
				onkeydown={(event) => event.key === 'Enter' && open()}
			/>
		</div>
		<Segmented label={t('settings-network-firewall-protocol')} options={protocols} value={protocol} onchange={(next) => (protocol = next)} />
	</div>
	{#snippet actions()}
		<button type="button" class="button" onclick={onclose}>{t('settings-network-cancel')}</button>
		<button type="button" class="button primary" disabled={!ready} onclick={open}>
			{#if opening}<Spinner />{/if}{opening ? t('settings-network-firewall-opening') : t('settings-network-firewall-open')}
		</button>
	{/snippet}
</Dialog>
