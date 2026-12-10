<script lang="ts">
	import { t } from '@luft/i18n';
	import { Row, Section, Switch } from '@luft/ui';
	import { KESTREL_SCHEMA, useSettings } from '#lib/state/gsettings.svelte.js';

	const lookups = useSettings<{ 'online-lookups': boolean }>(KESTREL_SCHEMA, ['online-lookups']);
</script>

<Section title={t('settings-privacy-online')}>
	<Row title={t('settings-privacy-lookups')} description={t('settings-privacy-lookups-hint')}>
		<Switch label={t('settings-privacy-lookups')} checked={lookups.values['online-lookups'] ?? true} onchange={(on) => lookups.set('online-lookups', on)} />
	</Row>
</Section>
