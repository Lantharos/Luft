<script lang="ts">
	import { managed } from '@luft/organization';
	import { t } from '@luft/i18n';
	import { Dialog, Spinner, TextField } from '@luft/ui';
	import { commands, events, type Joining, type Stick } from '#lib/bindings.js';

	const WAIT_FOR_PERSON = { timeoutMs: 300_000 };

	let { onclose }: { onclose: () => void } = $props();

	let joining = $state<Joining | null>(null);
	let code = $state('');
	let busy = $state(false);
	let problem = $state('');

	let decided = $derived(joining ? managed(joining.policy) : []);

	function offer(found: Stick | null) {
		if (found?.kind === 'valid') joining ??= found;
		else if (found && !joining) problem = found.problem;
	}

	$effect(() => {
		void commands.organizationOnSticks().then(offer).catch(() => {});
		return events.organizationSticksChanged(offer);
	});

	async function attempt(action: () => Promise<void>) {
		busy = true;
		problem = '';
		try {
			await action();
		} catch (error) {
			problem = String(error);
		} finally {
			busy = false;
		}
	}

	const look = () => attempt(async () => void (joining = await commands.organizationFromCode({ code }, WAIT_FOR_PERSON)));

	const join = (text: string) =>
		attempt(async () => {
			await commands.organizationJoin({ text }, WAIT_FOR_PERSON);
			onclose();
		});
</script>

{#if joining}
	{const name = $derived(joining.name)}
	<Dialog title={t('settings-about-join-title', { organization: name })} description={t('settings-about-join-decides', { organization: name })} {onclose}>
		{#if decided.length}
			<ul class="flex flex-col gap-2.5 text-[14px] text-[var(--text-soft)]">
				{#each decided as line (line)}
					<li>{line}</li>
				{/each}
			</ul>
		{:else}
			<p class="text-[14px] text-[var(--text-soft)]">{t('settings-about-join-nothing', { organization: name })}</p>
		{/if}
		{#if problem}
			<p class="mt-4 text-[13.5px] text-[var(--danger)]">{problem}</p>
		{/if}
		{#snippet actions()}
			<button type="button" class="button" disabled={busy} onclick={onclose}>{t('settings-about-cancel')}</button>
			<button type="button" class="button primary" disabled={busy} onclick={() => join(joining!.text)}>{#if busy}<Spinner />{/if}{t('settings-about-join-confirm')}</button>
		{/snippet}
	</Dialog>
{:else}
	<Dialog title={t('settings-about-join')} description={t('settings-about-join-description')} {onclose}>
		<TextField
			bind:value={code}
			label={t('settings-about-join-code')}
			placeholder="acme.example/k7q4m2"
			inputmode="url"
			autocomplete="off"
			error={problem}
			disabled={busy}
			onkeydown={(event) => event.key === 'Enter' && code.trim() && void look()}
		/>
		{#snippet actions()}
			<button type="button" class="button" disabled={busy} onclick={onclose}>{t('settings-about-cancel')}</button>
			<button type="button" class="button primary" disabled={!code.trim() || busy} onclick={look}>{#if busy}<Spinner />{/if}{t('settings-about-join-continue')}</button>
		{/snippet}
	</Dialog>
{/if}
