<script lang="ts">
	import FileBox from '@luft/symbols/icons/file-box';
	import Hourglass from '@luft/symbols/icons/hourglass';
	import Image from '@luft/symbols/icons/image';
	import Trash from '@luft/symbols/icons/trash';
	import { t } from '@luft/i18n';
	import { Select } from '@luft/ui';
	import Card from '#lib/components/cards/Card.svelte';
	import Dash from '#lib/components/cards/Dash.svelte';
	import Group from '#lib/components/cards/Group.svelte';
	import ToggleTile from '#lib/components/cards/ToggleTile.svelte';
	import { useSettings } from '#lib/state/gsettings.svelte.js';
	import { days, including } from './format';

	type Housekeeping = { 'remove-old-screenshots': boolean };
	type Cleanup = { 'remove-old-trash-files': boolean; 'remove-old-temp-files': boolean; 'old-files-age': number };

	const housekeeping = useSettings<Housekeeping>('com.lantharos.kestrel.housekeeping', ['remove-old-screenshots']);
	const cleanup = useSettings<Cleanup>('org.gnome.desktop.privacy', ['remove-old-trash-files', 'remove-old-temp-files', 'old-files-age']);

	let ages = $derived([1, 7, 14, 30].map((count) => ({ value: count, label: days(count) })));
	let trash = $derived(cleanup.values['remove-old-trash-files'] ?? true);
	let temporary = $derived(cleanup.values['remove-old-temp-files'] ?? true);
	let screenshots = $derived(housekeeping.values['remove-old-screenshots'] ?? true);
</script>

<Group title={t('settings-privacy-cleanup')}>
	<Dash>
		<ToggleTile title={t('settings-privacy-empty-trash')} icon={Trash} span={2} checked={trash} onchange={(on) => cleanup.set('remove-old-trash-files', on)} />
		<ToggleTile
			title={t('settings-privacy-delete-temp')}
			description={t('settings-privacy-delete-temp-hint')}
			icon={FileBox}
			span={2}
			checked={temporary}
			onchange={(on) => cleanup.set('remove-old-temp-files', on)}
		/>
		<ToggleTile
			title={t('settings-privacy-delete-screenshots')}
			description={t('settings-privacy-delete-screenshots-hint')}
			icon={Image}
			span={2}
			checked={screenshots}
			onchange={(on) => housekeeping.set('remove-old-screenshots', on)}
		/>
		<Card title={t('settings-privacy-delete-after')} icon={Hourglass} span={6}>
			{#snippet action()}
				<Select
					label={t('settings-privacy-delete-after')}
					options={including(ages, cleanup.values['old-files-age'], days)}
					value={cleanup.values['old-files-age'] ?? 30}
					disabled={!(trash || temporary || screenshots)}
					onchange={(age) => cleanup.set('old-files-age', age)}
				/>
			{/snippet}
		</Card>
	</Dash>
</Group>
