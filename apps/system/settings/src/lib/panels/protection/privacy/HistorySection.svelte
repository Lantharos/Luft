<script lang="ts">
	import { t } from '@luft/i18n';
	import { Dialog, Row, Section, Select, Switch } from '@luft/ui';
	import { commands } from '#lib/bindings.js';
	import { useSettings } from '#lib/state/gsettings.svelte.js';
	import { days, including } from './format';

	type History = { 'remember-recent-files': boolean; 'recent-files-max-age': number };

	const history = useSettings<History>('org.gnome.desktop.privacy', ['remember-recent-files', 'recent-files-max-age']);

	let clearing = $state(false);

	let ages = $derived([...[1, 7, 30].map((count) => ({ value: count, label: days(count) })), { value: -1, label: t('settings-privacy-keep-forever') }]);
	let remembering = $derived(history.values['remember-recent-files'] ?? true);

	async function clear() {
		await commands.privacyClearHistory();
		clearing = false;
	}
</script>

<Section title={t('settings-privacy-file-history')}>
	<Row title={t('settings-privacy-remember-files')}>
		<Switch label={t('settings-privacy-remember-files')} checked={remembering} onchange={(on) => history.set('remember-recent-files', on)} />
	</Row>
	<Row title={t('settings-privacy-keep-history')} disabled={!remembering}>
		<Select
			label={t('settings-privacy-keep-history')}
			options={including(ages, history.values['recent-files-max-age'], days)}
			value={history.values['recent-files-max-age'] ?? -1}
			disabled={!remembering}
			onchange={(age) => history.set('recent-files-max-age', age)}
		/>
	</Row>
	<Row title={t('settings-privacy-clear-history')}>
		<button type="button" class="button" onclick={() => (clearing = true)}>{t('settings-privacy-clear')}</button>
	</Row>
</Section>

{#if clearing}
	<Dialog title={t('settings-privacy-clear-title')} description={t('settings-privacy-clear-description')} onclose={() => (clearing = false)}>
		{#snippet actions()}
			<button type="button" class="button" onclick={() => (clearing = false)}>{t('settings-protection-cancel')}</button>
			<button type="button" class="button danger" onclick={clear}>{t('settings-privacy-clear-history')}</button>
		{/snippet}
	</Dialog>
{/if}
