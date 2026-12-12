<script lang="ts">
	import Calendar from '@luft/symbols/icons/calendar';
	import History from '@luft/symbols/icons/history';
	import Trash from '@luft/symbols/icons/trash';
	import { t } from '@luft/i18n';
	import { Dialog, Select } from '@luft/ui';
	import { commands } from '#lib/bindings.js';
	import Card from '#lib/components/cards/Card.svelte';
	import Dash from '#lib/components/cards/Dash.svelte';
	import Group from '#lib/components/cards/Group.svelte';
	import HeadButton from '#lib/components/cards/HeadButton.svelte';
	import ToggleTile from '#lib/components/cards/ToggleTile.svelte';
	import { useSettings } from '#lib/state/gsettings.svelte.js';
	import { days, including } from './format';

	type FileHistory = { 'remember-recent-files': boolean; 'recent-files-max-age': number };

	const history = useSettings<FileHistory>('org.gnome.desktop.privacy', ['remember-recent-files', 'recent-files-max-age']);

	let clearing = $state(false);

	let ages = $derived([...[1, 7, 30].map((count) => ({ value: count, label: days(count) })), { value: -1, label: t('settings-privacy-keep-forever') }]);
	let remembering = $derived(history.values['remember-recent-files'] ?? true);

	async function clear() {
		await commands.privacyClearHistory();
		clearing = false;
	}
</script>

<Group title={t('settings-privacy-file-history')}>
	{#snippet action()}
		<HeadButton label={t('settings-privacy-clear')} icon={Trash} onclick={() => (clearing = true)} />
	{/snippet}
	<Dash>
		<ToggleTile
			title={t('settings-privacy-remember-files')}
			icon={History}
			span={3}
			checked={remembering}
			onchange={(on) => history.set('remember-recent-files', on)}
		/>
		<Card title={t('settings-privacy-keep-history')} icon={Calendar} span={3}>
			<Select
				label={t('settings-privacy-keep-history')}
				options={including(ages, history.values['recent-files-max-age'], days)}
				value={history.values['recent-files-max-age'] ?? -1}
				disabled={!remembering}
				onchange={(age) => history.set('recent-files-max-age', age)}
			/>
		</Card>
	</Dash>
</Group>

{#if clearing}
	<Dialog title={t('settings-privacy-clear-title')} description={t('settings-privacy-clear-description')} onclose={() => (clearing = false)}>
		{#snippet actions()}
			<button type="button" class="button" onclick={() => (clearing = false)}>{t('settings-protection-cancel')}</button>
			<button type="button" class="button danger" onclick={clear}>{t('settings-privacy-clear-history')}</button>
		{/snippet}
	</Dialog>
{/if}
