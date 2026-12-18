<script lang="ts">
	import { t } from '@luft/i18n';
	import { Row, Section, Switch } from '@luft/ui';
	import SubPage from '#lib/components/shell/SubPage.svelte';
	import { KESTREL_SCHEMA, useSettings } from '#lib/state/gsettings.svelte.js';
	import AppIconsSection from './AppIconsSection.svelte';

	let { onclose }: { onclose: () => void } = $props();

	const kestrel = useSettings<{ 'theme-apps': boolean }>(KESTREL_SCHEMA, ['theme-apps']);
</script>

<SubPage title={t('settings-appearance-icons')} {onclose}>
	<AppIconsSection />
	<Section>
		<Row title={t('settings-appearance-theme-apps')} description={t('settings-appearance-theme-apps-description')}>
			<Switch label={t('settings-appearance-theme-apps')} checked={kestrel.values['theme-apps'] ?? false} onchange={(on) => kestrel.set('theme-apps', on)} />
		</Row>
	</Section>
</SubPage>
