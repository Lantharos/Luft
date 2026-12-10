<script lang="ts">
	import { t } from '@luft/i18n';
	import { Row, Section, Select, Switch } from '@luft/ui';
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

<Section title={t('settings-privacy-cleanup')}>
	<Row title={t('settings-privacy-empty-trash')}>
		<Switch label={t('settings-privacy-empty-trash')} checked={trash} onchange={(on) => cleanup.set('remove-old-trash-files', on)} />
	</Row>
	<Row title={t('settings-privacy-delete-temp')} description={t('settings-privacy-delete-temp-hint')}>
		<Switch label={t('settings-privacy-delete-temp')} checked={temporary} onchange={(on) => cleanup.set('remove-old-temp-files', on)} />
	</Row>
	<Row title={t('settings-privacy-delete-screenshots')} description={t('settings-privacy-delete-screenshots-hint')}>
		<Switch label={t('settings-privacy-delete-screenshots')} checked={screenshots} onchange={(on) => housekeeping.set('remove-old-screenshots', on)} />
	</Row>
	<Row title={t('settings-privacy-delete-after')} disabled={!(trash || temporary || screenshots)}>
		<Select
			label={t('settings-privacy-delete-after')}
			options={including(ages, cleanup.values['old-files-age'], days)}
			value={cleanup.values['old-files-age'] ?? 30}
			disabled={!(trash || temporary || screenshots)}
			onchange={(age) => cleanup.set('old-files-age', age)}
		/>
	</Row>
</Section>
