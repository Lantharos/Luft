<script lang="ts">
	import { t } from '@luft/i18n';
	import { Row, Section, Segmented, Select, Switch } from '@luft/ui';
	import HardDrive from '@luft/symbols/icons/hard-drive';
	import House from '@luft/symbols/icons/house';
	import Network from '@luft/symbols/icons/network';
	import Trash from '@luft/symbols/icons/trash-2';
	import Dash from '#lib/components/cards/Dash.svelte';
	import Group from '#lib/components/cards/Group.svelte';
	import ToggleTile from '#lib/components/cards/ToggleTile.svelte';
	import { useSettings } from '#lib/state/gsettings.svelte.js';
	import { ARRANGEMENTS, DESKTOP_KEYS, DESKTOP_SCHEMA, SIZES, SORTS, type DesktopSettings } from './desktop';

	const desktop = useSettings<DesktopSettings>(DESKTOP_SCHEMA, DESKTOP_KEYS);

	const SHOWN = [
		{ key: 'home', icon: House, title: 'settings-desktop-home' },
		{ key: 'trash', icon: Trash, title: 'settings-desktop-trash' },
		{ key: 'drives', icon: HardDrive, title: 'settings-desktop-drives' },
		{ key: 'network', icon: Network, title: 'settings-desktop-network' }
	] as const;

	function translated<T>(options: { value: T; label: string }[]) {
		return options.map((option) => ({ value: option.value, label: t(option.label) }));
	}

	let on = $derived(desktop.values.icons ?? false);
	let arrangement = $derived(desktop.values.arrangement ?? 'grid');
</script>

<Section>
	<Row title={t('settings-desktop-icons')} description={t('settings-desktop-icons-description')}>
		<Switch label={t('settings-desktop-icons')} checked={on} onchange={(value) => desktop.set('icons', value)} />
	</Row>
</Section>

{#if on}
	<Group title={t('settings-desktop-shown')}>
		<Dash>
			{#each SHOWN as shown (shown.key)}
				<ToggleTile title={t(shown.title)} icon={shown.icon} checked={desktop.values[shown.key] ?? true} onchange={(value) => desktop.set(shown.key, value)} />
			{/each}
		</Dash>
	</Group>

	<Section>
		<Row title={t('settings-desktop-arrangement')} description={t(arrangement === 'grid' ? 'settings-desktop-arrangement-grid-description' : 'settings-desktop-arrangement-free-description')}>
			<Segmented label={t('settings-desktop-arrangement')} options={translated(ARRANGEMENTS)} value={arrangement} onchange={(value) => desktop.set('arrangement', value)} />
		</Row>
		{#if arrangement === 'grid'}
			<Row title={t('settings-desktop-sort')}>
				<Select label={t('settings-desktop-sort')} options={translated(SORTS)} value={desktop.values.sort ?? 'name'} onchange={(value) => desktop.set('sort', value)} />
			</Row>
		{/if}
		<Row title={t('settings-desktop-size')}>
			<Segmented label={t('settings-desktop-size')} options={translated(SIZES)} value={desktop.values.size ?? 'medium'} onchange={(value) => desktop.set('size', value)} />
		</Row>
	</Section>
{/if}
