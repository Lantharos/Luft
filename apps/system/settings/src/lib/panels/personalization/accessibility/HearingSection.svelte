<script lang="ts">
	import { t } from '@luft/i18n';
	import Zap from '@luft/symbols/icons/zap';
	import { Segmented } from '@luft/ui';
	import ControlTile from '#lib/components/cards/ControlTile.svelte';
	import Dash from '#lib/components/cards/Dash.svelte';
	import Group from '#lib/components/cards/Group.svelte';
	import ToggleTile from '#lib/components/cards/ToggleTile.svelte';
	import { useSettings } from '#lib/state/gsettings.svelte.js';

	type Bell = {
		'visual-bell': boolean;
		'visual-bell-type': string;
	};

	const bell = useSettings<Bell>('org.gnome.desktop.wm.preferences', ['visual-bell', 'visual-bell-type']);

	let flashing = $derived(bell.values['visual-bell'] ?? false);
</script>

<Group title={t('settings-accessibility-hearing')}>
	<Dash>
		<ToggleTile title={t('settings-accessibility-flash')} icon={Zap} span={3} checked={flashing} onchange={(on) => bell.set('visual-bell', on)} />
		{#if flashing}
			<ControlTile title={t('settings-accessibility-flash-type')}>
				<Segmented
					label={t('settings-accessibility-flash-type')}
					options={[
						{ value: 'frame-flash', label: t('settings-accessibility-flash-window') },
						{ value: 'fullscreen-flash', label: t('settings-accessibility-flash-screen') }
					]}
					value={bell.values['visual-bell-type'] === 'fullscreen-flash' ? 'fullscreen-flash' : 'frame-flash'}
					onchange={(type) => bell.set('visual-bell-type', type)}
				/>
			</ControlTile>
		{/if}
	</Dash>
</Group>
