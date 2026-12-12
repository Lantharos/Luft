<script lang="ts">
	import Camera from '@luft/symbols/icons/camera';
	import MapPin from '@luft/symbols/icons/map-pin';
	import Mic from '@luft/symbols/icons/mic';
	import { t } from '@luft/i18n';
	import Dash from '#lib/components/cards/Dash.svelte';
	import Group from '#lib/components/cards/Group.svelte';
	import ToggleTile from '#lib/components/cards/ToggleTile.svelte';
	import { useSettings } from '#lib/state/gsettings.svelte.js';

	type Location = { enabled: boolean };
	type Devices = { 'disable-camera': boolean; 'disable-microphone': boolean };

	const location = useSettings<Location>('org.gnome.system.location', ['enabled']);
	const devices = useSettings<Devices>('org.gnome.desktop.privacy', ['disable-camera', 'disable-microphone']);
</script>

<Group title={t('settings-privacy-app-access')}>
	<Dash>
		<ToggleTile
			title={t('settings-privacy-location-services')}
			description={t('settings-privacy-location-services-hint')}
			icon={MapPin}
			span={2}
			checked={location.values.enabled ?? false}
			onchange={(on) => location.set('enabled', on)}
		/>
		<ToggleTile
			title={t('settings-privacy-camera-allow')}
			icon={Camera}
			span={2}
			checked={!(devices.values['disable-camera'] ?? false)}
			onchange={(on) => devices.set('disable-camera', !on)}
		/>
		<ToggleTile
			title={t('settings-privacy-microphone-allow')}
			icon={Mic}
			span={2}
			checked={!(devices.values['disable-microphone'] ?? false)}
			onchange={(on) => devices.set('disable-microphone', !on)}
		/>
	</Dash>
</Group>
