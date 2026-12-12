<script lang="ts">
	import { t } from '@luft/i18n';
	import History from '@luft/symbols/icons/history';
	import ToggleTile from '#lib/components/cards/ToggleTile.svelte';
	import { KESTREL_SCHEMA, useSettings } from '#lib/state/gsettings.svelte.js';

	const session = useSettings<{ 'reopen-apps': boolean }>(KESTREL_SCHEMA, ['reopen-apps']);
</script>

<ToggleTile
	title={t('settings-apps-reopen')}
	description={t('settings-apps-reopen-description')}
	icon={History}
	span={6}
	checked={session.values['reopen-apps'] ?? false}
	onchange={(on) => session.set('reopen-apps', on)}
/>
