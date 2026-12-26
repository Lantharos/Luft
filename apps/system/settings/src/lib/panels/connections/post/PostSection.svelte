<script lang="ts">
	import Globe from '@luft/symbols/icons/globe';
	import MonitorSmartphone from '@luft/symbols/icons/monitor-smartphone';
	import EyeOff from '@luft/symbols/icons/eye-off';
	import Plus from '@luft/symbols/icons/plus';
	import UsersRound from '@luft/symbols/icons/users-round';
	import X from '@luft/symbols/icons/x';
	import { t } from '@luft/i18n';
	import { activationToken, IconButton, Row, Section } from '@luft/ui';
	import { commands } from '#lib/bindings.js';
	import OptionTiles from '#lib/components/tiles/OptionTiles.svelte';
	import { policy } from '#lib/state/policy.svelte.js';
	import PairDialog from './PairDialog.svelte';
	import type { Post } from './post.svelte';
	import type { Visibility } from './settings';

	let { post }: { post: Post } = $props();

	const ICONS = { 'no-one': EyeOff, 'your-devices': UsersRound, everyone: Globe };

	let pairing = $state(false);

	let choices = $derived<{ value: Visibility; label: string }[]>([
		{ value: 'no-one', label: t('settings-post-visibility-no-one') },
		{ value: 'your-devices', label: t('settings-post-visibility-your-devices') },
		{ value: 'everyone', label: t('settings-post-visibility-everyone') }
	]);
</script>

<OptionTiles
	title={t('settings-post-visibility')}
	options={choices}
	value={post.visibility}
	disabled={policy.current?.['nearby-sharing']['visible-to'] != null}
	onchange={(chosen) => post.settings.set('visibility', chosen)}
>
	{#snippet visual(option)}
		{const Icon = $derived(ICONS[option.value])}
		<Icon size={26} />
	{/snippet}
</OptionTiles>

{#if post.problem}
	<p class="-my-3 px-2 text-[13px] text-[var(--danger)]">{post.problem}</p>
{/if}

<Section title={t('settings-post-devices')}>
	{#if post.publicHere && post.network}
		<Row title={t('settings-post-public', { network: post.network.name })} description={t('settings-post-public.description')}>
			<button type="button" class="button" onclick={() => post.makeHome()}>{t('settings-post-make-home')}</button>
		</Row>
	{/if}
	{#each post.devices as [id, alias] (id)}
		<Row title={alias} icon={MonitorSmartphone}>
			<IconButton icon={X} label={t('settings-post-remove', { device: alias })} onclick={() => post.forget(id)} />
		</Row>
	{/each}
	<Row
		title={t('settings-post-add')}
		icon={Plus}
		onclick={post.visibility === 'no-one' ? undefined : () => (pairing = true)}
		disabled={post.visibility === 'no-one'}
	/>
</Section>

<p class="-mt-3 px-2 text-[13px] text-[var(--text-muted)]">
	{t('settings-post-localsend')}
	<button type="button" class="link" onclick={() => post.attempt(async () => commands.postGetLocalsend({ token: await activationToken() }))}>{t('settings-post-localsend-link')}</button>
</p>

{#if pairing}
	<PairDialog name={post.info?.alias ?? ''} devices={post.devices} onclose={() => (pairing = false)} />
{/if}

<style>
	.link {
		color: var(--accent);
		font-weight: 500;
	}

	.link:hover {
		text-decoration: underline;
	}
</style>
