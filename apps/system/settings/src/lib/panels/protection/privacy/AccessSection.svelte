<script lang="ts">
	import { t } from '@luft/i18n';
	import { Row, Section, Switch } from '@luft/ui';
	import { useSettings } from '#lib/state/gsettings.svelte.js';

	type Location = { enabled: boolean };
	type Devices = { 'disable-camera': boolean; 'disable-microphone': boolean };

	const location = useSettings<Location>('org.gnome.system.location', ['enabled']);
	const devices = useSettings<Devices>('org.gnome.desktop.privacy', ['disable-camera', 'disable-microphone']);
</script>

<Section title={t('settings-privacy-app-access')}>
	<Row title={t('settings-privacy-location-services')} description={t('settings-privacy-location-services-hint')}>
		<Switch label={t('settings-privacy-location-services')} checked={location.values.enabled ?? false} onchange={(on) => location.set('enabled', on)} />
	</Row>
	<Row title={t('settings-privacy-camera-allow')}>
		<Switch label={t('settings-privacy-camera-allow')} checked={!(devices.values['disable-camera'] ?? false)} onchange={(on) => devices.set('disable-camera', !on)} />
	</Row>
	<Row title={t('settings-privacy-microphone-allow')}>
		<Switch
			label={t('settings-privacy-microphone-allow')}
			checked={!(devices.values['disable-microphone'] ?? false)}
			onchange={(on) => devices.set('disable-microphone', !on)}
		/>
	</Row>
</Section>
