<script lang="ts">
	import Lock from '@luft/symbols/icons/lock';
	import LockKeyhole from '@luft/symbols/icons/lock-keyhole';
	import { t } from '@luft/i18n';
	import type { Disk } from '#lib/bindings.js';
	import StateHero from '#lib/components/cards/StateHero.svelte';
	import { policy } from '#lib/state/policy.svelte.js';
	import { encryptionSummary } from './describe';

	let { disk }: { disk: Disk } = $props();

	let required = $derived(policy.current?.encryption['recovery-key-required'] || policy.current?.encryption['trusted-startup-required']);
</script>

<StateHero title={t('settings-encryption')} detail={encryptionSummary(disk)} icon={LockKeyhole} tint="protection">
	{#snippet trailing()}
		{#if required && disk.encrypted}
			<span class="flex items-center gap-1.5 text-[12.5px] text-[var(--text-muted)]"><Lock size={12} />{disk.encryptionCompliant ? t('ui-row-managed') : t('settings-encryption-pending')}</span>
		{/if}
	{/snippet}
</StateHero>
