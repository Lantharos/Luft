<script lang="ts">
	import { t } from '@luft/i18n';
	import { Dialog, TextField } from '@luft/ui';
	import { untrack } from 'svelte';

	interface Props {
		title: string;
		name: string;
		onsave: (name: string) => void;
		onclose: () => void;
	}

	let { title, name, onsave, onclose }: Props = $props();

	let draft = $state(untrack(() => name));
	let named = $derived(draft.trim().length > 0);

	function focus(field: HTMLElement) {
		requestAnimationFrame(() => field.querySelector('input')?.select());
	}

	function save() {
		if (!named) return;
		onsave(draft.trim());
		onclose();
	}
</script>

<Dialog {title} {onclose}>
	<div {@attach focus}>
		<TextField label={t('settings-themes-name')} bind:value={draft} onkeydown={(event) => event.key === 'Enter' && save()} />
	</div>
	{#snippet actions()}
		<button type="button" class="button" onclick={onclose}>{t('settings-themes-cancel')}</button>
		<button type="button" class="button primary" disabled={!named} onclick={save}>{t('settings-themes-save')}</button>
	{/snippet}
</Dialog>
