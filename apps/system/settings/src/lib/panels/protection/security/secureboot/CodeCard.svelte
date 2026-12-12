<script lang="ts">
	import { t } from '@luft/i18n';
	import { Spinner } from '@luft/ui';
	import Card from '#lib/components/cards/Card.svelte';

	interface Props {
		code: string;
		busy: boolean;
		fetching: boolean;
		onshow: () => void;
	}

	let { code, busy, fetching, onshow }: Props = $props();
</script>

<Card span={2}>
	{#if code}
		<span class="code" data-selectable aria-label={t('settings-security-key-code', { code })}>{code.slice(0, 4)} {code.slice(4)}</span>
		<span class="text-[13px] text-[var(--text-muted)]">{t('settings-secure-boot-code-hint')}</span>
	{:else}
		<span class="text-[13.5px] text-[var(--text-soft)]">{t('settings-secure-boot-code-hidden')}</span>
		<div class="mt-auto flex">
			<button type="button" class="button primary" disabled={busy} onclick={onshow}>
				{#if fetching}<Spinner />{/if}{t('settings-secure-boot-show-code')}
			</button>
		</div>
	{/if}
</Card>

<style>
	.code {
		font-family: var(--font-mono);
		font-size: 30px;
		font-weight: 600;
		letter-spacing: 0.04em;
		line-height: 1.2;
		white-space: nowrap;
	}
</style>
