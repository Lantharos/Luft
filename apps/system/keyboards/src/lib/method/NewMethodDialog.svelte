<script lang="ts">
	import { t } from '@luft/i18n';
	import { Dialog, TextField } from '@luft/ui';
	import { UNTIL_CHOSEN } from '#lib/state/chooser.js';
	import { toast } from '#lib/state/toast.svelte.js';
	import { commands } from '#lib/bindings.js';
	import type { SavedMethod } from '#lib/bindings.js';

	interface Props {
		oncreated: (method: SavedMethod) => void;
		onclose: () => void;
	}

	let { oncreated, onclose }: Props = $props();

	let name = $state('');
	let busy = $state(false);

	async function run(task: () => Promise<SavedMethod | null>) {
		if (busy) return;
		busy = true;
		try {
			const method = await task();
			if (method) oncreated(method);
		} catch (error) {
			toast.fail(error);
		} finally {
			busy = false;
		}
	}

	function keydown(event: KeyboardEvent) {
		if (event.key === 'Enter' && name.trim()) void run(() => commands.methodCreate({ name }));
	}
</script>

<Dialog title={t('keyboards-new-method')} {onclose}>
	<TextField label={t('keyboards-name')} showLabel bind:value={name} placeholder={t('keyboards-new-method-placeholder')} onkeydown={keydown} />
	{#snippet actions()}
		<button type="button" class="plain-button mr-auto" onclick={() => void run(() => commands.methodImport(UNTIL_CHOSEN))}>{t('keyboards-import-file')}</button>
		<button type="button" class="button" onclick={onclose}>{t('keyboards-cancel')}</button>
		<button type="button" class="button primary" disabled={!name.trim() || busy} onclick={() => void run(() => commands.methodCreate({ name }))}>{t('keyboards-create')}</button>
	{/snippet}
</Dialog>
