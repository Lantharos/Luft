<script lang="ts">
	import Globe from '@luft/symbols/icons/globe';
	import { t } from '@luft/i18n';
	import Dash from '#lib/components/cards/Dash.svelte';
	import Group from '#lib/components/cards/Group.svelte';
	import ToggleTile from '#lib/components/cards/ToggleTile.svelte';
	import { KESTREL_SCHEMA, useSettings } from '#lib/state/gsettings.svelte.js';

	const lookups = useSettings<{ 'online-lookups': boolean }>(KESTREL_SCHEMA, ['online-lookups']);
</script>

<Group title={t('settings-privacy-online')}>
	<Dash>
		<ToggleTile
			title={t('settings-privacy-lookups')}
			description={t('settings-privacy-lookups-hint')}
			icon={Globe}
			span={6}
			checked={lookups.values['online-lookups'] ?? true}
			onchange={(on) => lookups.set('online-lookups', on)}
		/>
	</Dash>
</Group>
