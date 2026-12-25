<script lang="ts">
	import ShieldAlert from '@luft/symbols/icons/shield-alert';
	import { t } from '@luft/i18n';
	import { errorText, Spinner } from '@luft/ui';
	import Hero from '#lib/components/tiles/Hero.svelte';
	import { linkLabel } from '../../describe';
	import PresharedKeyDialog from '../../vpn/PresharedKeyDialog.svelte';
	import type { Live } from './live';
	import PathDiagram from './PathDiagram.svelte';

	interface Props {
		live: Live;
		connection: string;
	}

	let { live, connection }: Props = $props();

	let busy = $state(false);
	let addingKey = $state(false);
	let problem = $state('');

	async function run(action: () => Promise<unknown>) {
		busy = true;
		problem = '';
		try {
			await action();
		} catch (reason) {
			problem = errorText(reason);
		} finally {
			busy = false;
		}
	}
</script>

<Hero class="flex flex-col gap-5 p-[22px]!">
	<div class="flex min-h-9 items-center gap-3">
		<span class="flex-1 truncate text-[17px] font-semibold tracking-[-0.01em]">{linkLabel(live.state)}</span>
		{#if live.state === 'connecting'}<Spinner />{/if}
		{#if live.state === 'disconnected'}
			<button type="button" class="button" disabled={busy} onclick={() => run(live.connect)}>{t('settings-network-connect')}</button>
		{:else if live.state !== 'unplugged'}
			<button type="button" class="button" disabled={busy} onclick={() => run(live.disconnect)}>{t('settings-network-disconnect')}</button>
		{/if}
	</div>
	{#if problem}
		<p class="text-[13px] text-[var(--danger)]">{problem}</p>
	{/if}
	{#if live.details && live.state === 'connected'}
		<PathDiagram details={live.details} />
	{/if}
	{#if live.exposed}
		<div class="flex items-center gap-3 text-[13.5px]">
			<ShieldAlert size={18} class="flex-none text-[var(--danger)]" />
			<span class="flex min-w-0 flex-1 flex-col">
				<span class="font-medium">{t('settings-network-wireguard-no-preshared-key')}</span>
				<span class="text-[12.5px] text-[var(--text-muted)]">{t('settings-network-wireguard-no-preshared-key.description')}</span>
			</span>
			{#if live.exposed.editable}
				<button type="button" class="button" onclick={() => (addingKey = true)}>{t('settings-network-wireguard-add-preshared-key')}</button>
			{/if}
		</div>
	{/if}
</Hero>

{#if addingKey}
	<PresharedKeyDialog {connection} onclose={() => (addingKey = false)} />
{/if}
