<script lang="ts">
	import { t } from '@luft/i18n';
	import Keyboard from '@luft/symbols/icons/keyboard';
	import TextSelect from '@luft/symbols/icons/text-select';
	import { Dialog, Row, Switch } from '@luft/ui';
	import Card from '#lib/components/cards/Card.svelte';
	import Dash from '#lib/components/cards/Dash.svelte';
	import Group from '#lib/components/cards/Group.svelte';
	import ToggleTile from '#lib/components/cards/ToggleTile.svelte';
	import { useSettings } from '#lib/state/gsettings.svelte.js';
	import DelayRow from './DelayRow.svelte';

	type Keyboard = {
		'stickykeys-enable': boolean;
		'slowkeys-enable': boolean;
		'slowkeys-delay': number;
		'bouncekeys-enable': boolean;
		'bouncekeys-delay': number;
	};

	const applications = useSettings<{ 'screen-keyboard-enabled': boolean }>('org.gnome.desktop.a11y.applications', ['screen-keyboard-enabled']);
	const keyboard = useSettings<Keyboard>('org.gnome.desktop.a11y.keyboard', [
		'stickykeys-enable',
		'slowkeys-enable',
		'slowkeys-delay',
		'bouncekeys-enable',
		'bouncekeys-delay'
	]);

	let assisting = $state(false);

	let slow = $derived(keyboard.values['slowkeys-enable'] ?? false);
	let bounce = $derived(keyboard.values['bouncekeys-enable'] ?? false);
	let assists = $derived([keyboard.values['stickykeys-enable'], slow, bounce].filter(Boolean).length);

	const seconds = (stored: number | undefined) => (stored ?? 300) / 1000;
	const milliseconds = (seconds: number) => Math.round(seconds * 1000);
</script>

<Group title={t('settings-accessibility-typing')}>
	<Dash>
		<ToggleTile
			title={t('settings-accessibility-osk')}
			icon={Keyboard}
			span={3}
			checked={applications.values['screen-keyboard-enabled'] ?? false}
			onchange={(on) => applications.set('screen-keyboard-enabled', on)}
		/>
		<Card title={t('settings-accessibility-typing-assist')} icon={TextSelect} span={3} onclick={() => (assisting = true)}>
			<span class="truncate text-[14px]">{t('settings-accessibility-typing-assist-count', { count: assists })}</span>
		</Card>
	</Dash>
</Group>

{#if assisting}
	<Dialog title={t('settings-accessibility-typing-assist')} wide onclose={() => (assisting = false)}>
		<div class="row-group">
		<Row title={t('settings-accessibility-sticky-keys')}>
			<Switch
				label={t('settings-accessibility-sticky-keys')}
				checked={keyboard.values['stickykeys-enable'] ?? false}
				onchange={(on) => keyboard.set('stickykeys-enable', on)}
			/>
		</Row>
		<Row title={t('settings-accessibility-slow-keys')}>
			<Switch label={t('settings-accessibility-slow-keys')} checked={slow} onchange={(on) => keyboard.set('slowkeys-enable', on)} />
		</Row>
		{#if slow}
			<DelayRow
				title={t('settings-accessibility-slow-keys-delay')}
				seconds={seconds(keyboard.values['slowkeys-delay'])}
				min={0.1}
				max={2}
				onchange={(value) => keyboard.set('slowkeys-delay', milliseconds(value))}
			/>
		{/if}
		<Row title={t('settings-accessibility-bounce-keys')}>
			<Switch label={t('settings-accessibility-bounce-keys')} checked={bounce} onchange={(on) => keyboard.set('bouncekeys-enable', on)} />
		</Row>
		{#if bounce}
			<DelayRow
				title={t('settings-accessibility-bounce-keys-delay')}
				seconds={seconds(keyboard.values['bouncekeys-delay'])}
				min={0.1}
				max={2}
				onchange={(value) => keyboard.set('bouncekeys-delay', milliseconds(value))}
			/>
		{/if}
		</div>
		{#snippet actions()}
			<button type="button" class="button primary" onclick={() => (assisting = false)}>{t('settings-more-done')}</button>
		{/snippet}
	</Dialog>
{/if}
