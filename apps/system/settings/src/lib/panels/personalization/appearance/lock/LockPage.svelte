<script lang="ts">
	import { t } from '@luft/i18n';
	import Bell from '@luft/symbols/icons/bell';
	import Eye from '@luft/symbols/icons/eye';
	import { Segmented } from '@luft/ui';
	import Dash from '#lib/components/cards/Dash.svelte';
	import ToggleTile from '#lib/components/cards/ToggleTile.svelte';
	import SubPage from '#lib/components/shell/SubPage.svelte';
	import { useSettings } from '#lib/state/gsettings.svelte.js';
	import Clock from './Clock.svelte';
	import { labels, lockSettings } from './lock.svelte';
	import Picture from './Picture.svelte';
	import Positions from './Positions.svelte';
	import Preview from './Preview.svelte';
	import Widgets from './Widgets.svelte';

	let { onclose }: { onclose: () => void } = $props();
	const lock = lockSettings();
	const notices = useSettings<{ 'show-in-lock-screen': boolean }>('org.gnome.desktop.notifications', ['show-in-lock-screen']);
	let enabled = $derived(notices.values['show-in-lock-screen'] ?? true);
	let tab = $state('clock');
	let signIn = $state(false);
	let tabs = $derived((['clock', 'picture', 'widgets', 'layout'] as const).map(value => ({ value, label: t(labels[value]) })));
</script>

<SubPage title={t('settings-page-lock')} {onclose}>
	<div class="flex flex-col items-center gap-4">
		<div class="aspect-video w-full max-w-[488px] overflow-hidden rounded-[20px]">
			<Preview {lock} signIn={tab === 'layout' && signIn} />
		</div>
		<Segmented label={t('settings-page-lock')} options={tabs} value={tab} onchange={(next) => tab = next} />
	</div>

	{#if tab === 'clock'}
		<Clock {lock} />
	{:else if tab === 'picture'}
		<Picture {lock} />
	{:else if tab === 'widgets'}
		<Widgets {lock} />
	{:else}
		<Positions {lock} onmove={(part) => signIn = part === 'sign-in'} />
		<Dash>
			<ToggleTile title={t('settings-lock-show-notifications')} icon={Bell} checked={enabled} onchange={(on) => notices.set('show-in-lock-screen', on)} />
			<ToggleTile title={t('settings-lock-show-content')} icon={Eye} checked={lock.value['lock-screen-content']} disabled={!enabled}
				onchange={(on) => lock.set('lock-screen-content', on)} />
		</Dash>
	{/if}
</SubPage>
