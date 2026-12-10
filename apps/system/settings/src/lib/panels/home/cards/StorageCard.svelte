<script lang="ts">
	import HardDrive from '@luft/symbols/icons/hard-drive';
	import { bytes } from '@luft/ui';
	import { t } from '@luft/i18n';
	import type { Storage } from '#lib/bindings.js';
	import HomeCard from '../HomeCard.svelte';

	let { storage }: { storage: Storage } = $props();
</script>

<HomeCard
	icon={HardDrive}
	tint="system"
	link="system"
	title={t('settings-home-free', { free: bytes(storage.free) })}
	detail={t('settings-home-total', { total: bytes(storage.total) })}
>
	{#snippet middle()}
		<span class="flex h-2.5 overflow-hidden rounded-full bg-[var(--control-hover)]" aria-hidden="true">
			<i class="h-full rounded-full bg-[var(--tint-system)]" style:width="{(1 - storage.free / storage.total) * 100}%"></i>
		</span>
	{/snippet}
</HomeCard>
