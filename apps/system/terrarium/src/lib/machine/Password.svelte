<script lang="ts">
	import { t } from '@luft/i18n';
	import { tooltip } from '@luft/ui';
	import Check from '@luft/symbols/icons/check';
	import KeyRound from '@luft/symbols/icons/key-round';
	import type { Account } from '#lib/bindings.js';

	interface Props {
		account: Account;
	}

	let { account }: Props = $props();

	const COPIED_MS = 1600;

	let copied = $state(false);
	let label = $derived(copied ? t('terrarium-password-copied') : t('terrarium-copy-password', { user: account.user }));

	async function copy() {
		await navigator.clipboard.writeText(account.password);
		copied = true;
		setTimeout(() => (copied = false), COPIED_MS);
	}
</script>

<button type="button" aria-label={label} {@attach tooltip(label)} onclick={copy}>
	{#if copied}<Check size={15} />{:else}<KeyRound size={15} />{/if}
	<code>{account.password}</code>
</button>

<style>
	button {
		display: flex;
		align-items: center;
		gap: 7px;
		transition: color var(--motion-tap) var(--ease-decelerate);
	}

	button:hover {
		color: var(--text);
	}

	code {
		font-family: var(--font-mono);
		font-size: 12.5px;
	}
</style>
