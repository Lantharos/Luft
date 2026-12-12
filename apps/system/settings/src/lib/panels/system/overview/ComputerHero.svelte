<script lang="ts">
	import Laptop from '@luft/symbols/icons/laptop';
	import { t } from '@luft/i18n';
	import type { About } from '#lib/bindings.js';
	import Hero from '#lib/components/tiles/Hero.svelte';
	import IconTile from '#lib/components/tiles/IconTile.svelte';
	import { versionLabel } from '../version';
	import RenameDialog from './RenameDialog.svelte';
	import UpdateStatus from './UpdateStatus.svelte';

	let { about, onrenamed }: { about: About; onrenamed: () => void } = $props();

	let renaming = $state(false);

	let system = $derived(about.version ? t('settings-about-version', { system: about.system, version: versionLabel(about.version) }) : about.system);
</script>

<Hero class="grid grid-cols-[3fr_2fr] p-0!">
	<div class="flex min-w-0 flex-col items-start gap-1.5 p-6">
		<IconTile icon={Laptop} tint="system" size={52} />
		<span class="mt-3 max-w-full truncate text-[28px] font-semibold tracking-[-0.02em]" data-selectable>{about.deviceName}</span>
		<span class="max-w-full truncate text-[14px] text-[var(--text-muted)]" data-selectable>{system}</span>
		<button type="button" class="plain-button -ml-3.5 mt-1" onclick={() => (renaming = true)}>{t('settings-about-rename')}</button>
	</div>
	<UpdateStatus />
</Hero>

{#if renaming}
	<RenameDialog current={about.deviceName} onclose={() => (renaming = false)} onrenamed={onrenamed} />
{/if}
