<script lang="ts">
	import Lock from '@luft/symbols/icons/lock';
	import LockOpen from '@luft/symbols/icons/lock-open';
	import { t } from '@luft/i18n';
	import { commands } from '#lib/bindings.js';
	import type { Keyring } from '#lib/bindings.js';
	import StateHero from '#lib/components/cards/StateHero.svelte';
	import { unlock } from './api';
	import { protection } from './describe';
	import type { Runner } from './runner.svelte';

	let { keyring, runner }: { keyring: Keyring; runner: Runner } = $props();
</script>

<StateHero
	title={keyring.locked ? t('settings-passwords-locked') : t('settings-passwords-contents', { count: keyring.itemCount })}
	detail={protection(keyring)}
	icon={keyring.locked ? Lock : LockOpen}
	tint="protection"
>
	{#snippet trailing()}
		{#if keyring.locked}
			<button type="button" class="button primary" disabled={runner.busy} onclick={() => runner.run(unlock)}>{t('settings-passwords-unlock')}</button>
		{:else}
			<button type="button" class="button" disabled={runner.busy} onclick={() => runner.run(commands.keyringLock)}>{t('settings-passwords-lock')}</button>
		{/if}
	{/snippet}
</StateHero>
