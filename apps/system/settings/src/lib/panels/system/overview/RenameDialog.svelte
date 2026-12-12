<script lang="ts">
	import { untrack } from 'svelte';
	import { t } from '@luft/i18n';
	import { Dialog, TextField } from '@luft/ui';
	import { commands } from '#lib/bindings.js';

	let { current, onclose, onrenamed }: { current: string; onclose: () => void; onrenamed: () => void } = $props();

	let draft = $state(untrack(() => current));
	let error = $state('');

	async function save() {
		try {
			await commands.aboutRename({ name: draft });
			onrenamed();
			onclose();
		} catch (reason) {
			error = String(reason);
		}
	}
</script>

<Dialog title={t('settings-about-rename-title')} description={t('settings-about-rename-description')} {onclose}>
	<TextField label={t('settings-about-device-name')} bind:value={draft} {error} live onkeydown={(event) => event.key === 'Enter' && draft.trim() && save()} />
	{#snippet actions()}
		<button type="button" class="button" onclick={onclose}>{t('settings-about-cancel')}</button>
		<button type="button" class="button primary" disabled={!draft.trim()} onclick={save}>{t('settings-about-rename')}</button>
	{/snippet}
</Dialog>
