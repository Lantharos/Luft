<script lang="ts">
	import Megaphone from '@luft/symbols/icons/megaphone';
	import { t } from '@luft/i18n';
	import { bytes, Row, Section, Switch } from '@luft/ui';
	import { commands } from '#lib/bindings.js';
	import type { About, OtherSystem } from '#lib/bindings.js';
	import MoreButton from '#lib/components/tiles/MoreButton.svelte';
	import { useSettings } from '#lib/state/gsettings.svelte.js';
	import EraseSection from '../erase/EraseSection.svelte';
	import JoinRow from '../organization/JoinRow.svelte';
	import { builtOn, versionLabel } from '../version';
	import { removeSystem, reportProblem } from './api';

	const MEASURING_TIMEOUT = 30 * 60_000;

	let { about }: { about: About } = $props();

	const drives = useSettings<{ 'mount-internal': boolean }>('com.lantharos.luft.drives', ['mount-internal']);

	let others = $state<OtherSystem[]>([]);

	function describe(system: OtherSystem) {
		if (system.size === null) return t('settings-about-old-system-unmeasured');
		if (system.kind === 'old-system') return t('settings-about-old-system', { size: bytes(system.size) });
		if (system.kind === 'earlier-luft') return t('settings-about-earlier-luft', { size: bytes(system.size) });
		return t('settings-about-other-system', { size: bytes(system.size) });
	}

	async function look() {
		others = await commands.aboutOtherSystems();
		if (!others.some((system) => system.size === null)) return;
		const size = await commands.aboutMeasureOldSystem({ timeoutMs: MEASURING_TIMEOUT });
		others = others.map((system) => ({ ...system, size: system.size ?? size }));
	}

	look();
</script>

<MoreButton title={t('settings-system-more')}>
	<Section>
		<Row title={t('settings-about-mount-internal')}>
			<Switch label={t('settings-about-mount-internal')} checked={drives.values['mount-internal'] ?? true} onchange={(on) => drives.set('mount-internal', on)} />
		</Row>
		{#each others as system (system.id)}
			<Row title={system.name} description={describe(system)}>
				<button type="button" class="button" onclick={() => removeSystem(system.id)}>{t('settings-about-remove')}</button>
			</Row>
		{/each}
	</Section>

	<Section title={t('settings-about-software')}>
		<Row title={t('settings-about-system')} description={about.built ? t('settings-about-built', { date: builtOn(about.built) }) : undefined}>
			<span class="value">{about.version ? t('settings-about-version', { system: about.system, version: versionLabel(about.version) }) : about.system}</span>
		</Row>
		<Row title={t('settings-about-desktop')}><span class="value">Kestrel</span></Row>
		<Row title={t('settings-about-kernel')}><span class="value">{about.kernel}</span></Row>
		<Row title={t('settings-about-hostname')}><span class="value">{about.hostname}</span></Row>
	</Section>

	<Section>
		<Row title={t('settings-about-report')} description={t('settings-about-report-description')} icon={Megaphone} onclick={reportProblem} />
	</Section>

	<JoinRow />
	<EraseSection />
</MoreButton>

<style>
	.value {
		max-width: 300px;
		overflow: hidden;
		text-align: right;
		text-overflow: ellipsis;
		white-space: nowrap;
		user-select: text;
	}
</style>
