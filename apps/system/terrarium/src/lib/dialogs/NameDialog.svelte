<script lang="ts">
	import { t } from '@luft/i18n';
	import { Dialog, errorText, TextField } from '@luft/ui';
	import { untrack } from 'svelte';

	interface Props {
		title: string;
		action: string;
		name: string;
		run: (name: string) => Promise<unknown>;
		onclose: () => void;
	}

	let { title, action, name: given, run, onclose }: Props = $props();

	let name = $state(untrack(() => given));
	let busy = $state(false);
	let error = $state('');

	let valid = $derived(name.trim().length > 0);

	async function submit() {
		if (!valid || busy) return;
		busy = true;
		error = '';
		try {
			await run(name.trim());
			onclose();
		} catch (reason) {
			error = errorText(reason);
			busy = false;
		}
	}
</script>

<Dialog {title} {onclose}>
	<TextField label={t('terrarium-name')} bind:value={name} {error} live onkeydown={(event) => event.key === 'Enter' && submit()} />
	{#snippet actions()}
		<button type="button" class="button" onclick={onclose}>{t('terrarium-cancel')}</button>
		<button type="button" class="button primary" disabled={!valid || busy} onclick={submit}>{action}</button>
	{/snippet}
</Dialog>
