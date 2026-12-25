<script lang="ts">
	import { t } from '@luft/i18n';
	import { Dialog } from '@luft/ui';
	import Snapshots from '#lib/machine/Snapshots.svelte';
	import { machines } from '#lib/state/machines.svelte.js';

	interface Props {
		id: string;
		onclose: () => void;
	}

	let { id, onclose }: Props = $props();

	let machine = $derived(machines.list.find((known) => known.id === id));
</script>

<Dialog title={t('terrarium-snapshots-title')} wide {onclose}>
	{#if machine}
		<Snapshots {machine} all />
	{/if}
	{#snippet actions()}
		<button type="button" class="button primary" onclick={onclose}>{t('terrarium-done')}</button>
	{/snippet}
</Dialog>
