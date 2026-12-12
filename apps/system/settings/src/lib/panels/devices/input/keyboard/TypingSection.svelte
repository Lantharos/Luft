<script lang="ts">
	import Repeat from '@luft/symbols/icons/repeat';
	import LockKeyhole from '@luft/symbols/icons/lock-keyhole';
	import { t } from '@luft/i18n';
	import { Select, Slider } from '@luft/ui';
	import Card from '#lib/components/cards/Card.svelte';
	import Dash from '#lib/components/cards/Dash.svelte';
	import Group from '#lib/components/cards/Group.svelte';
	import ToggleTile from '#lib/components/cards/ToggleTile.svelte';
	import { useSettings } from '#lib/state/gsettings.svelte.js';

	type Keyboard = { repeat: boolean; delay: number; 'repeat-interval': number };

	const SLOWEST_INTERVAL = 110;
	const FASTEST_INTERVAL = 10;
	const CAPS_LOCK = [
		{ value: '', label: 'settings-keys-caps-lock' },
		{ value: 'caps:ctrl_modifier', label: 'settings-keys-ctrl' },
		{ value: 'caps:escape', label: 'settings-keyboard-caps-lock-escape' },
		{ value: 'caps:swapescape', label: 'settings-keyboard-caps-lock-swap-escape' },
		{ value: 'caps:none', label: 'settings-keyboard-caps-lock-nothing' }
	];
	const CAPS_LOCK_OPTION = /^caps:|^ctrl:(nocaps|swapcaps)$/;

	const keyboard = useSettings<Keyboard>('org.gnome.desktop.peripherals.keyboard', ['repeat', 'delay', 'repeat-interval']);
	const inputSources = useSettings<{ 'xkb-options': string[] }>('org.gnome.desktop.input-sources', ['xkb-options']);
	const notices = useSettings<{ 'lock-key-notices': boolean }>('com.lantharos.kestrel.media-keys', ['lock-key-notices']);

	let repeat = $derived(keyboard.values.repeat ?? true);
	let options = $derived(inputSources.values['xkb-options'] ?? []);
	let capsLock = $derived(options.find((option) => CAPS_LOCK_OPTION.test(option)) ?? '');

	function setCapsLock(option: string) {
		const kept = options.filter((existing) => !CAPS_LOCK_OPTION.test(existing));
		void inputSources.set('xkb-options', option ? [...kept, option] : kept);
	}
</script>

{#snippet scale(low: string, high: string, label: string, min: number, max: number, step: number, value: number, onchange: (value: number) => void)}
	<div class="flex items-center gap-3 text-[12.5px] text-[var(--text-muted)]">
		<span>{low}</span>
		<Slider {label} {min} {max} {step} disabled={!repeat} {value} {onchange} />
		<span>{high}</span>
	</div>
{/snippet}

<Group title={t('settings-keyboard-typing')}>
	<Dash>
		<ToggleTile title={t('settings-keyboard-repeat')} description={t('settings-keyboard-repeat-description')} icon={Repeat} checked={repeat} onchange={(on) => keyboard.set('repeat', on)} />
		<ToggleTile
			title={t('settings-keyboard-lock-notices')}
			description={t('settings-keyboard-lock-notices-description')}
			icon={LockKeyhole}
			checked={notices.values['lock-key-notices'] ?? true}
			onchange={(on) => notices.set('lock-key-notices', on)}
		/>
		<Card title={t('settings-keyboard-repeat-delay')}>
			{@render scale(
				t('settings-keyboard-repeat-delay-shorter'),
				t('settings-keyboard-repeat-delay-longer'),
				t('settings-keyboard-repeat-delay'),
				100,
				2000,
				50,
				keyboard.values.delay ?? 500,
				(delay) => keyboard.set('delay', delay)
			)}
		</Card>
		<Card title={t('settings-keyboard-repeat-speed')}>
			{@render scale(
				t('settings-keyboard-repeat-speed-slower'),
				t('settings-keyboard-repeat-speed-faster'),
				t('settings-keyboard-repeat-speed'),
				FASTEST_INTERVAL,
				SLOWEST_INTERVAL,
				5,
				SLOWEST_INTERVAL + FASTEST_INTERVAL - (keyboard.values['repeat-interval'] ?? 30),
				(speed) => keyboard.set('repeat-interval', SLOWEST_INTERVAL + FASTEST_INTERVAL - speed)
			)}
		</Card>
		<Card title={t('settings-keyboard-caps-lock')} span={6}>
			<Select
				label={t('settings-keyboard-caps-lock')}
				options={CAPS_LOCK.map((option) => ({ ...option, label: t(option.label) }))}
				value={capsLock}
				placeholder={t('settings-keyboard-caps-lock-custom')}
				onchange={setCapsLock}
			/>
		</Card>
	</Dash>
</Group>
