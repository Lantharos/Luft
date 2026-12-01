<script lang="ts">
	import { t } from '@luft/i18n';
	import { Row, Section, Segmented, Select, Switch } from '@luft/ui';
	import type { SettingsGroup } from '#lib/state/gsettings.svelte.js';
	import { ARRANGEMENTS, SIZES, SORTS, type DesktopSettings } from './desktop';

	interface Props {
		desktop: SettingsGroup<DesktopSettings>;
	}

	let { desktop }: Props = $props();

	const SHOWN = [
		{ key: 'home', title: 'settings-desktop-home' },
		{ key: 'trash', title: 'settings-desktop-trash' },
		{ key: 'drives', title: 'settings-desktop-drives' },
		{ key: 'network', title: 'settings-desktop-network' }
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
	<Section title={t('settings-desktop-shown')}>
		{#each SHOWN as shown (shown.key)}
			<Row title={t(shown.title)}>
				<Switch label={t(shown.title)} checked={desktop.values[shown.key] ?? true} onchange={(value) => desktop.set(shown.key, value)} />
			</Row>
		{/each}
	</Section>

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
