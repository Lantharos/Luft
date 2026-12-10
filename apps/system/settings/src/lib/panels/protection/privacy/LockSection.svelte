<script lang="ts">
	import { t } from '@luft/i18n';
	import { longDuration, Row, Section, Select, Switch } from '@luft/ui';
	import { app } from '#lib/state/app.svelte.js';
	import { useSettings } from '#lib/state/gsettings.svelte.js';
	import { policy } from '#lib/state/policy.svelte.js';
	import { including } from './format';

	type Screensaver = { 'lock-enabled': boolean; 'lock-delay': number };
	type Session = { 'idle-delay': number };

	const screensaver = useSettings<Screensaver>('org.gnome.desktop.screensaver', ['lock-enabled', 'lock-delay']);
	const session = useSettings<Session>('org.gnome.desktop.session', ['idle-delay']);

	let lockDelays = $derived([
		{ value: 0, label: t('settings-privacy-lock-immediately') },
		...[30, 60, 120, 180, 300, 1800, 3600].map((seconds) => ({ value: seconds, label: longDuration(seconds) }))
	]);

	let idle = $derived(session.values['idle-delay'] ?? 0);
	let locking = $derived(screensaver.values['lock-enabled'] ?? true);
</script>

<Section title={t('settings-privacy-screen-lock')}>
	<Row title={t('settings-privacy-screen-off')} onclick={() => app.open('power')}>
		<span>{idle ? t('settings-privacy-screen-off-after', { duration: longDuration(idle) }) : t('settings-privacy-screen-off-never')}</span>
	</Row>
	<Row title={t('settings-privacy-lock-when-off')} locked={policy.current?.['screen-lock'].enabled != null}>
		<Switch label={t('settings-privacy-lock-when-off')} checked={locking} onchange={(on) => screensaver.set('lock-enabled', on)} />
	</Row>
	<Row title={t('settings-privacy-lock-after')} description={t('settings-privacy-lock-after-hint')} disabled={!locking} locked={policy.current?.['screen-lock']['lock-after'] != null}>
		<Select
			label={t('settings-privacy-lock-after')}
			options={including(lockDelays, screensaver.values['lock-delay'], longDuration)}
			value={screensaver.values['lock-delay'] ?? 0}
			disabled={!locking}
			onchange={(seconds) => screensaver.set('lock-delay', seconds)}
		/>
	</Row>
</Section>
