<script lang="ts">
	import { t } from '@luft/i18n';
	import { Row, Section, Segmented, Select, Switch } from '@luft/ui';
	import SubPage from '#lib/components/shell/SubPage.svelte';
	import { KESTREL_SCHEMA, useSettings } from '#lib/state/gsettings.svelte.js';
	import { GUST_LOOKS, WEB_SEARCH, type GustLook, type WebSearch } from './options';

	type Gust = { 'gust-look': GustLook; 'gust-pin-new-apps': boolean; 'taskbar-gust-button': boolean; 'search-web-engine': WebSearch };

	let { onclose }: { onclose: () => void } = $props();

	const settings = useSettings<Gust>(KESTREL_SCHEMA, ['gust-look', 'gust-pin-new-apps', 'taskbar-gust-button', 'search-web-engine']);

	let look = $derived(settings.values['gust-look'] ?? 'panel');
	let looks = $derived(GUST_LOOKS.map((option) => ({ value: option.value, label: t(option.label) })));
</script>

<SubPage title={t('settings-page-gust')} {onclose}>
	<Section>
		<Row title={t('settings-gust-look')} description={t(look === 'palette' ? 'settings-gust-look-grid-description' : 'settings-gust-look-pinned-description')}>
			<Segmented label={t('settings-gust-look')} options={looks} value={look} onchange={(value) => settings.set('gust-look', value)} />
		</Row>
		<Row title={t('settings-gust-pin-new-apps')} description={t('settings-gust-pin-new-apps-description')}>
			<Switch label={t('settings-gust-pin-new-apps')} checked={settings.values['gust-pin-new-apps'] ?? true} onchange={(on) => settings.set('gust-pin-new-apps', on)} />
		</Row>
		<Row title={t('settings-gust-button')} description={t('settings-gust-button-description')}>
			<Switch label={t('settings-gust-button')} checked={settings.values['taskbar-gust-button'] ?? true} onchange={(on) => settings.set('taskbar-gust-button', on)} />
		</Row>
		<Row title={t('settings-gust-web')}>
			<Select label={t('settings-gust-web')} options={WEB_SEARCH} value={settings.values['search-web-engine'] ?? 'duckduckgo'} onchange={(value) => settings.set('search-web-engine', value)} />
		</Row>
	</Section>
</SubPage>
