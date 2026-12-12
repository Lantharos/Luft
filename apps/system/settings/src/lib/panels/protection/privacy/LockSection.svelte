<script lang="ts">
	import Hourglass from '@luft/symbols/icons/hourglass';
	import Lock from '@luft/symbols/icons/lock';
	import Monitor from '@luft/symbols/icons/monitor';
	import { t } from '@luft/i18n';
	import { longDuration, Select } from '@luft/ui';
	import BigValue from '#lib/components/cards/BigValue.svelte';
	import Card from '#lib/components/cards/Card.svelte';
	import Dash from '#lib/components/cards/Dash.svelte';
	import Group from '#lib/components/cards/Group.svelte';
	import ToggleTile from '#lib/components/cards/ToggleTile.svelte';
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
	let delayLocked = $derived(policy.current?.['screen-lock']['lock-after'] != null);
</script>

<Group title={t('settings-privacy-screen-lock')}>
	<Dash>
		<Card title={t('settings-privacy-screen-off')} icon={Monitor} span={2} onclick={() => app.open('power')}>
			<BigValue value={idle ? longDuration(idle) : t('settings-privacy-screen-off-never')} size="medium" />
		</Card>
		<ToggleTile
			title={t('settings-privacy-lock-when-off')}
			icon={Lock}
			span={2}
			checked={locking}
			locked={policy.current?.['screen-lock'].enabled != null}
			onchange={(on) => screensaver.set('lock-enabled', on)}
		/>
		<Card title={t('settings-privacy-lock-after')} icon={Hourglass} span={2}>
			<Select
				label={t('settings-privacy-lock-after')}
				options={including(lockDelays, screensaver.values['lock-delay'], longDuration)}
				value={screensaver.values['lock-delay'] ?? 0}
				disabled={!locking || delayLocked}
				onchange={(seconds) => screensaver.set('lock-delay', seconds)}
			/>
			<span class="text-[13px] text-[var(--text-muted)]">{t('settings-privacy-lock-after-hint')}</span>
		</Card>
	</Dash>
</Group>
