<script lang="ts">
	import { t } from '@luft/i18n';
	import { Dialog, errorText } from '@luft/ui';
	import { untrack } from 'svelte';
	import { commands, type Machine } from '#lib/bindings.js';
	import Hardware from './Hardware.svelte';

	interface Props {
		machine: Machine;
		onclose: () => void;
	}

	let { machine, onclose }: Props = $props();

	let memoryMb = $state(untrack(() => machine.memoryMb));
	let cpus = $state(untrack(() => machine.cpus));
	let fresh = $state(untrack(() => machine.fresh));
	let busy = $state(false);
	let error = $state('');

	let changed = $derived(memoryMb !== machine.memoryMb || cpus !== machine.cpus || fresh !== machine.fresh);

	async function save() {
		busy = true;
		error = '';
		try {
			await commands.change({ id: machine.id, change: { memoryMb, cpus, fresh } });
			onclose();
		} catch (reason) {
			error = errorText(reason);
			busy = false;
		}
	}
</script>

<Dialog title={t('terrarium-settings-title', { name: machine.name })} {onclose}>
	<div class="flex flex-col">
		<Hardware bind:memoryMb bind:cpus bind:fresh />
	</div>
	{#if error}
		<p class="mt-2 text-[13px] text-[var(--danger)]" data-selectable>{error}</p>
	{/if}
	{#snippet actions()}
		<button type="button" class="button" onclick={onclose}>{t('terrarium-cancel')}</button>
		<button type="button" class="button primary" disabled={!changed || busy} onclick={save}>{t('terrarium-save')}</button>
	{/snippet}
</Dialog>
