<script lang="ts">
	import { untrack } from 'svelte';
	import { t } from '@luft/i18n';
	import { appearance, bytes, latinKey, MenuButton, MenuItem, MenuSeparator, rise, Spring, springTiming, tooltip, weekdayTime } from '@luft/ui';
	import Bell from '@luft/symbols/icons/bell';
	import Bold from '@luft/symbols/icons/bold';
	import ChevronDown from '@luft/symbols/icons/chevron-down';
	import Italic from '@luft/symbols/icons/italic';
	import Link from '@luft/symbols/icons/link';
	import List from '@luft/symbols/icons/list';
	import Maximize from '@luft/symbols/icons/maximize-2';
	import Minimize from '@luft/symbols/icons/minimize-2';
	import Paperclip from '@luft/symbols/icons/paperclip';
	import Quote from '@luft/symbols/icons/text-quote';
	import Trash from '@luft/symbols/icons/trash-2';
	import X from '@luft/symbols/icons/x';
	import { commands } from '#lib/bindings.js';
	import type { Template } from '#lib/bindings.js';
	import * as api from '#lib/bridge/index.js';
	import { REMINDERS, SEND_LATER } from '#lib/app/when.js';
	import { toasts } from '#lib/shell/toasts.svelte.js';
	import { composer } from './composer.svelte';
	import type { Composition } from './composition';
	import Editor from './editor/Editor.svelte';
	import QuotedMail from './editor/QuotedMail.svelte';
	import ComposeField from './fields/ComposeField.svelte';
	import RecipientField from './fields/RecipientField.svelte';
	import SenderField from './fields/SenderField.svelte';

	interface Props {
		composition: Composition;
	}

	let { composition = $bindable() }: Props = $props();

	let panel = $state<HTMLDivElement>();
	let surface = $state<HTMLDivElement>();
	let sheet = $state<HTMLDivElement>();
	let before: DOMRect | null = null;

	$effect.pre(() => {
		void composer.expanded;
		before = panel?.getBoundingClientRect() ?? null;
	});

	$effect(() => {
		void composer.expanded;
		if (!before || !panel || !surface || !sheet) return;
		const after = panel.getBoundingClientRect();
		if (after.width === before.width && after.height === before.height) return;
		const timing = springTiming(Spring.snappy);
		surface.animate({ scale: [`${before.width / after.width} ${before.height / after.height}`, '1 1'] }, timing);
		const top = Math.max(0, after.height - before.height);
		const left = Math.max(0, after.width - before.width);
		const round = appearance.corners === 'square' ? 0 : 24;
		sheet.animate({ clipPath: [`inset(${top}px 0 0 ${left}px round ${round}px)`, `inset(0 round ${round}px)`] }, timing);
	});

	let shown = 0;

	$effect(() => {
		$state.snapshot(composition);
		if (shown === composition.key) untrack(() => composer.touch());
		shown = composition.key;
	});

	let showQuote = $state(false);
	let templates = $state<Template[]>([]);

	let title = $derived(composition.subject.trim() || (composition.inReplyTo ? t('mailman-compose-reply') : t('mailman-compose-new')));
	let reminder = $derived(REMINDERS.find((option) => option.seconds === composition.remindAfter));

	async function attach() {
		const chosen = await commands.chooseFiles(api.FOREVER).catch(toasts.fail);
		if (chosen) composition.attachments = [...composition.attachments, ...chosen];
	}

	async function loadTemplates() {
		templates = await commands.templates();
	}

	async function saveTemplate() {
		const content = composer.editor!.content();
		if (content.empty) return toasts.show(t('mailman-compose-write-first'));
		const name = composition.subject.trim() || content.text.split('\n')[0].slice(0, 40);
		await commands.saveTemplate({ id: null, name, body: content.source });
		toasts.show(t('mailman-compose-template-saved', { name }));
	}

	function keydown(event: KeyboardEvent) {
		if (event.key === 'Escape') {
			event.preventDefault();
			void composer.close();
		} else if ((event.ctrlKey || event.metaKey) && event.key === 'Enter') {
			event.preventDefault();
			void composer.send();
		} else if ((event.ctrlKey || event.metaKey) && event.shiftKey && latinKey(event).toLowerCase() === 'c') {
			event.preventDefault();
			composition.showCopies = true;
		}
		event.stopPropagation();
	}
</script>

<div bind:this={panel} class={['composer', { expanded: composer.expanded }]} role="dialog" aria-label={title} tabindex="-1" onkeydown={keydown} transition:rise>
	<div bind:this={surface} class="surface"></div>
	<div bind:this={sheet} class="sheet">
		<header class="flex h-12 flex-none items-center gap-1 pr-2 pl-5">
			<p class="min-w-0 flex-1 truncate text-[14px] font-semibold">{title}</p>
			<button type="button" class="icon-button small" aria-label={composer.expanded ? t('mailman-compose-shrink') : t('mailman-compose-enlarge')} onclick={() => (composer.expanded = !composer.expanded)} {@attach tooltip(composer.expanded ? t('mailman-compose-shrink') : t('mailman-compose-enlarge'))}>
				{#if composer.expanded}<Minimize size={15} />{:else}<Maximize size={15} />{/if}
			</button>
			<button type="button" class="icon-button small" aria-label={t('mailman-compose-close')} onclick={() => void composer.close()} {@attach tooltip(t('mailman-compose-close-tooltip'))}>
				<X size={17} />
			</button>
		</header>
		{#key composition.key}
			<div class="fields">
				<SenderField {composition} onchoose={(identity) => composer.editor?.replaceSignature(composer.signature(identity.id))} />
				<RecipientField label={t('mailman-compose-to')} bind:addresses={composition.to} autofocus={!composition.to.length}>
					{#snippet trailing()}
						{#if !composition.showCopies}
							<button type="button" class="plain-button copies" tabindex="-1" onclick={() => (composition.showCopies = true)} {@attach tooltip(t('mailman-compose-copies-tooltip'))}>{t('mailman-compose-copies')}</button>
						{/if}
					{/snippet}
				</RecipientField>
				{#if composition.showCopies}
					<RecipientField label={t('mailman-compose-cc')} bind:addresses={composition.cc} />
					<RecipientField label={t('mailman-compose-bcc')} bind:addresses={composition.bcc} />
				{/if}
				<ComposeField label={t('mailman-compose-subject')}>
					<input class="subject" bind:value={composition.subject} aria-label={t('mailman-compose-subject')} onkeydown={(event) => event.key === 'Enter' && (event.preventDefault(), composer.editor?.focus())} />
				</ComposeField>
			</div>
			<Editor bind:this={composer.editor} html={composition.body} placeholder={t('mailman-compose-placeholder')} autofocus={composition.to.length > 0} onsend={() => void composer.send()} onchange={() => composer.touch()} />
		{/key}
		{#if composition.quote}
			<div class="px-5 pb-2">
				<button type="button" class="plain-button quote-toggle" onclick={() => (showQuote = !showQuote)}>
					<Quote size={15} />{showQuote ? t('mailman-compose-hide-quoted') : t('mailman-compose-show-quoted')}
				</button>
				{#if showQuote}
					<div class="quote"><QuotedMail html={composition.quote} /></div>
				{/if}
			</div>
		{/if}
		{#if composition.attachments.length}
			<div class="flex flex-wrap gap-2 px-5 pb-3">
				{#each composition.attachments as attachment (attachment.path)}
					<span class="attachment">
						<Paperclip size={14} class="flex-none text-[var(--text-muted)]" />
						<span class="truncate">{attachment.name}</span>
						{#if attachment.size}<span class="flex-none text-[12px] text-[var(--text-muted)]">{bytes(attachment.size)}</span>{/if}
						<button type="button" aria-label={t('mailman-compose-remove', { name: attachment.name })} onclick={() => (composition.attachments = composition.attachments.filter((candidate) => candidate !== attachment))} {@attach tooltip(t('mailman-compose-remove', { name: attachment.name }))}><X size={13} /></button>
					</span>
				{/each}
			</div>
		{/if}
		<footer class="flex h-[58px] flex-none items-center gap-1 px-3">
			<div class="send">
				<button type="button" class="button primary main" disabled={composer.sending} onclick={() => void composer.send()} {@attach tooltip(t('mailman-compose-send-tooltip'))}>{t('mailman-compose-send')}</button>
				<MenuButton label={t('mailman-compose-send-later')} class="button primary chevron" align="start" {@attach tooltip(t('mailman-compose-send-later'))}>
					{#snippet trigger()}<ChevronDown size={13} />{/snippet}
					{#snippet children(closeMenu)}
						{#each SEND_LATER as moment (moment.id)}
							{const at = $derived(moment.at())}
							<MenuItem onclick={() => (closeMenu(), void composer.send(at))}>
								<span class="flex-1">{moment.label()}</span><span class="text-[12px] text-[var(--text-muted)]">{weekdayTime(at)}</span>
							</MenuItem>
						{/each}
					{/snippet}
				</MenuButton>
			</div>
			<MenuButton label={t('mailman-compose-remind')} class={['icon-button', reminder && 'on']} align="start" {@attach tooltip(t('mailman-compose-remind'))}>
				{#snippet trigger()}<Bell size={17} />{/snippet}
				{#snippet children(closeMenu)}
					<p class="px-2.5 pt-1 pb-1.5 text-[12px] text-[var(--text-muted)]">{t('mailman-compose-remind-hint')}</p>
					{#each REMINDERS as option (option.seconds)}
						<MenuItem checked={composition.remindAfter === option.seconds} onclick={() => (closeMenu(), (composition.remindAfter = composition.remindAfter === option.seconds ? null : option.seconds))}>{option.label()}</MenuItem>
					{/each}
				{/snippet}
			</MenuButton>
			<button type="button" class="icon-button" aria-label={t('mailman-compose-attach')} onclick={() => void attach()} {@attach tooltip(t('mailman-compose-attach'))}><Paperclip size={17} /></button>
			<span class="divider"></span>
			<button type="button" class="icon-button" aria-label={t('mailman-compose-bold')} onclick={() => composer.editor?.command('bold')} {@attach tooltip(t('mailman-compose-bold-tooltip'))}><Bold size={16} /></button>
			<button type="button" class="icon-button" aria-label={t('mailman-compose-italic')} onclick={() => composer.editor?.command('italic')} {@attach tooltip(t('mailman-compose-italic-tooltip'))}><Italic size={16} /></button>
			<button type="button" class="icon-button" aria-label={t('mailman-compose-list')} onclick={() => composer.editor?.command('insertUnorderedList')} {@attach tooltip(t('mailman-compose-list'))}><List size={16} /></button>
			<button type="button" class="icon-button" aria-label={t('mailman-compose-link')} onclick={() => composer.editor?.command('link')} {@attach tooltip(t('mailman-compose-link-tooltip'))}><Link size={16} /></button>
			<MenuButton label={t('mailman-compose-templates')} class="plain-button templates" align="start" onpointerdown={() => void loadTemplates()}>
				{#snippet trigger()}{t('mailman-compose-templates')}{/snippet}
				{#snippet children(closeMenu)}
					{#each templates as template (template.id)}
						<MenuItem onclick={() => (closeMenu(), composer.editor?.insert(template.body))}>{template.name}</MenuItem>
					{:else}
						<p class="px-2.5 py-2 text-[12.5px] text-[var(--text-muted)]">{t('mailman-compose-templates-empty')}</p>
					{/each}
					<MenuSeparator />
					<MenuItem onclick={() => (closeMenu(), void saveTemplate())}>{t('mailman-compose-save-template')}</MenuItem>
				{/snippet}
			</MenuButton>
			<span class="flex-1"></span>
			{#if reminder}
				<span class="mr-1 text-[12px] text-[var(--text-muted)]">{reminder.chip()}</span>
			{/if}
			<button type="button" class="icon-button" aria-label={t('mailman-compose-discard')} onclick={() => void composer.discard()} {@attach tooltip(t('mailman-compose-discard'))}><Trash size={16} /></button>
		</footer>
	</div>
</div>

<style>
	.composer {
		position: fixed;
		right: 20px;
		bottom: 20px;
		z-index: 40;
		display: flex;
		width: min(620px, calc(100vw - var(--sidebar-width) - 40px));
		height: min(600px, calc(100vh - 100px));
		outline: none;
	}

	.surface {
		position: absolute;
		inset: 0;
		border-radius: 24px;
		background: var(--popover);
		box-shadow: 0 28px 80px var(--shadow-soft), 0 0 0 1px var(--hairline);
		transform-origin: bottom right;
	}

	.sheet {
		position: relative;
		display: flex;
		min-height: 0;
		flex: 1;
		flex-direction: column;
	}

	.composer.expanded {
		width: min(980px, calc(100vw - var(--sidebar-width) - 40px));
		height: calc(100vh - 80px);
	}

	.small {
		height: 30px;
		width: 30px;
	}

	.fields {
		display: grid;
		flex: none;
		grid-template-columns: max-content minmax(0, 1fr);
		column-gap: 10px;
	}

	.subject {
		height: 42px;
		flex: 1;
		background: transparent;
		font-size: 14px;
		font-weight: 500;
		outline: none;
	}

	.copies {
		min-height: 28px;
		padding-inline: 10px;
		font-size: 12.5px;
	}

	.quote-toggle {
		min-height: 30px;
		padding-inline: 10px;
		font-size: 12.5px;
	}

	.quote {
		max-height: 180px;
		overflow-y: auto;
		margin-top: 6px;
		border-left: 2px solid var(--hairline);
		padding-left: 12px;
	}

	.attachment {
		display: inline-flex;
		max-width: 260px;
		align-items: center;
		gap: 8px;
		border-radius: 12px;
		background: var(--surface);
		padding: 6px 6px 6px 10px;
		font-size: 12.5px;
	}

	.attachment button {
		display: grid;
		height: 20px;
		width: 20px;
		flex: none;
		place-items: center;
		border-radius: 50%;
		color: var(--text-muted);
	}

	.send {
		display: flex;
		margin-right: 6px;
	}

	.send :global(.main) {
		border-radius: var(--radius-pill) 4px 4px var(--radius-pill);
		padding-inline: 18px 14px;
	}

	.send :global(.chevron) {
		margin-left: 2px;
		border-radius: 4px var(--radius-pill) var(--radius-pill) 4px;
		padding-inline: 8px 10px;
	}

	.divider {
		height: 20px;
		width: 1px;
		margin-inline: 4px;
		background: var(--hairline);
	}

	:global(.templates) {
		min-height: 32px;
		padding-inline: 10px;
		font-size: 12.5px;
	}

	:global(.icon-button.on) {
		color: var(--accent);
	}
</style>
