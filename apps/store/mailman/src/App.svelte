<script lang="ts">
	import { onMount } from 'svelte';
	import { appWindow, events as sabineEvents } from '@lantharos/sabine';
	import { t } from '@luft/i18n';
	import { appearance, basename, CommandPalette, GlassShell, PaletteState, Toast, tooltip } from '@luft/ui';
	import ArrowLeft from '@luft/symbols/icons/arrow-left';
	import { commands, events } from '#lib/bindings.js';
	import type { Account } from '#lib/bindings.js';
	import * as api from '#lib/bridge/index.js';
	import { paletteSource, shellCommands, type Shell } from '#lib/app/commands.js';
	import { handleKeydown } from '#lib/app/keyboard.js';
	import { opened } from '#lib/app/launch.svelte.js';
	import { layout } from '#lib/app/layout.svelte.js';
	import { keepReading, navigate, openThread, reopen, type Reading } from '#lib/app/navigation.js';
	import Composer from '#lib/compose/Composer.svelte';
	import { composer } from '#lib/compose/composer.svelte.js';
	import ThreadList from '#lib/list/ThreadList.svelte';
	import { refreshAll } from '#lib/mail/actions.js';
	import { list } from '#lib/mail/list.svelte.js';
	import { mail } from '#lib/mail/mail.svelte.js';
	import { viewLabel } from '#lib/mail/views.js';
	import MessageFile from '#lib/reader/MessageFile.svelte';
	import Reader from '#lib/reader/Reader.svelte';
	import ReaderActions from '#lib/reader/ReaderActions.svelte';
	import ReaderEmpty from '#lib/reader/ReaderEmpty.svelte';
	import { reader } from '#lib/reader/reader.svelte.js';
	import { remoteImages } from '#lib/reader/images.svelte.js';
	import AddAccount from '#lib/settings/AddAccount.svelte';
	import SettingsDialog from '#lib/settings/SettingsDialog.svelte';
	import SignInAgain from '#lib/settings/SignInAgain.svelte';
	import Shortcuts from '#lib/shell/Shortcuts.svelte';
	import { toasts } from '#lib/shell/toasts.svelte.js';
	import CheckMail from '#lib/shell/CheckMail.svelte';
	import Header from '#lib/shell/Header.svelte';
	import Welcome from '#lib/shell/Welcome.svelte';
	import Sidebar from '#lib/sidebar/Sidebar.svelte';

	const REFRESH_DELAY = 200;
	const SEARCH_CAP = 1000;

	let sidebar = $state<Sidebar>();
	let readerActions = $state<ReaderActions>();
	const palette = new PaletteState();
	let settings = $state(false);
	let adding = $state(false);
	let signingIn = $state<Account | null>(null);
	let shortcuts = $state(false);
	let refreshing = false;
	let refreshAgain = false;

	let showList = $derived(layout.sideBySide || reader.thread === null);
	let showReader = $derived(layout.sideBySide || reader.thread !== null);
	let title = $derived(list.searching ? t('mailman-header-search') : viewLabel(list.view, mail.mailboxes));
	let subtitle = $derived.by(() => {
		if (list.chosen.size) return t('mailman-header-selected', { count: list.chosen.size });
		if (list.searching) return list.total >= SEARCH_CAP ? t('mailman-header-results-capped', { count: SEARCH_CAP }) : t('mailman-header-results', { count: list.total });
		const unread = list.rows.filter((row) => row.unread > 0).length;
		if (list.view === 'inbox' && unread) return t('mailman-header-unread', { count: unread });
		return list.total ? t('mailman-header-conversations', { count: list.total }) : null;
	});

	const shell: Shell = {
		focusSearch: () => sidebar?.focusSearch(),
		openSettings: () => (settings = true),
		addAccount: () => (adding = true),
		later: () => readerActions?.later(),
		showShortcuts: () => (shortcuts = true)
	};

	$effect(() => {
		document.documentElement.dataset.scheme = appearance.scheme;
	});


	onMount(() => {
		const stops = [
			events.mailmanChanged(scheduleRefresh),
			events.mailmanStatus(mail.receiveStatus),
			events.mailmanBody(reader.receive),
			events.mailmanImages(remoteImages.receive),
			events.mailmanIdentities(() => void mail.reloadSenders()),
			events.mailmanOpen(() => void takeOpening()),
			events.mailmanOutbox(composer.receive),
			events.mailmanCloseAsked(() => void composer.leave(appWindow.close)),
			events.mailmanReturned((message) => toasts.show(message, { failed: true })),
			sabineEvents.openUrlsAvailable(() => void api.takeLaunches().then((launches) => opened.handle(launches, false)))
		];
		void start();
		return () => stops.forEach((stop) => stop());
	});

	async function start() {
		const [state, reading] = await Promise.all([commands.appState(), appWindow.restoredState<Reading>()]);
		appearance.start(state);
		mail.start(state);
		void composer.restore();
		opened.handle(await api.takeLaunches(), true);
		await reopen(reading ?? undefined);
		keepReading();
		await takeOpening();
	}

	async function takeOpening() {
		const opening = await commands.takeOpening();
		if (!opening) return;
		opened.close();
		if (opening.thread === null) return navigate('inbox');
		await openThread(opening.thread);
	}

	function scheduleRefresh() {
		if (refreshing) {
			refreshAgain = true;
			return;
		}
		refreshing = true;
		void refreshAll().finally(() =>
			setTimeout(() => {
				refreshing = false;
				if (!refreshAgain) return;
				refreshAgain = false;
				scheduleRefresh();
			}, REFRESH_DELAY)
		);
	}

	const carriesFiles = (event: DragEvent) => event.dataTransfer?.types.includes('Files') ?? false;

	function dragOver(event: DragEvent) {
		if (carriesFiles(event)) event.preventDefault();
	}

	async function drop(event: DragEvent) {
		if (!carriesFiles(event)) return;
		event.preventDefault();
		const files = [...event.dataTransfer!.files];
		const wanted = composer.current ? files : files.filter((file) => file.name.toLowerCase().endsWith('.eml')).slice(0, 1);
		const paths = await Promise.all(wanted.map((file) => api.stashFile(file))).catch(toasts.fail);
		if (!paths?.length) return;
		if (!composer.current) return void (opened.file = paths[0]);
		const attached = await commands.describeFiles({ paths }).catch(toasts.fail);
		if (attached && composer.current) composer.current.attachments = [...composer.current.attachments, ...attached];
	}

	function showPalette() {
		palette.show(paletteSource(shell, (query) => void list.search(query)));
	}
</script>

<svelte:window
	bind:innerWidth={layout.width}
	onkeydown={(event) => palette.open || handleKeydown(event, { commands: () => shellCommands(shell), palette: showPalette })}
	onfocus={() => void commands.setFocused({ focused: true })}
	onblur={() => void commands.setFocused({ focused: false })}
	ondragover={dragOver}
	ondrop={drop}
/>

<div class="h-[100dvh] w-screen overflow-hidden" style:--sidebar-width="{layout.sidebarWidth}px">
	<GlassShell class="h-full" followSidebar>
		{#if layout.sidebar !== 'none'}
			<Sidebar bind:this={sidebar} rail={layout.sidebar === 'rail'} onsettings={() => (settings = true)} onsearch={showPalette} onsignin={(account) => (signingIn = account)} />
		{/if}
		<main class="glass-content relative isolate">
			{#if opened.file}
				<Header title={t('mailman-header-message')} subtitle={basename(opened.file)}>
					{#snippet leading()}
						{#if !opened.focused}
							<button type="button" class="icon-button" aria-label={t('mailman-header-back-to-mail')} onclick={() => opened.close()} {@attach tooltip(t('mailman-header-back-to-mail'))}><ArrowLeft size={18} /></button>
						{/if}
					{/snippet}
				</Header>
				<MessageFile path={opened.file} />
			{:else}
				<Header {title} {subtitle} width={layout.sideBySide && mail.accounts.length ? layout.listWidth : null}>
					{#snippet leading()}
						{#if !layout.sideBySide && reader.thread !== null}
							<button type="button" class="icon-button" aria-label={t('mailman-header-back')} onclick={() => reader.close()} {@attach tooltip(t('mailman-header-back-tooltip'))}><ArrowLeft size={18} /></button>
						{/if}
					{/snippet}
					{#snippet tools()}
						{#if mail.accounts.length && showList}
							<CheckMail />
						{/if}
					{/snippet}
					{#snippet actions()}
						<ReaderActions bind:this={readerActions} />
					{/snippet}
				</Header>
				<div class="flex min-h-0 flex-1">
					{#if !mail.ready}
						<div class="flex-1"></div>
					{:else if !mail.accounts.length}
						<Welcome onadd={() => (adding = true)} />
					{:else}
						{#if showList}
							<div class={['flex min-h-0 flex-col', layout.sideBySide ? 'flex-none' : 'flex-1']} style:width={layout.sideBySide ? `${layout.listWidth}px` : undefined}>
								<ThreadList />
							</div>
						{/if}
						{#if showReader}
							<div class="flex min-h-0 min-w-0 flex-1 flex-col">
								{#if reader.thread !== null && reader.messages.length}
									<Reader />
								{:else}
									<ReaderEmpty />
								{/if}
							</div>
						{/if}
					{/if}
				</div>
			{/if}
		</main>
		{#if composer.current}
			<Composer bind:composition={composer.current} />
		{/if}
		<Toast
			class="bottom-6 left-[calc(var(--sidebar-width)_+_24px)] translate-x-0 [--toast-room:calc(100vw_-_var(--sidebar-width)_-_48px)]"
			toast={toasts.current}
			ondismiss={toasts.dismiss}
			onhold={toasts.hold}
			onrelease={toasts.release}
		/>
	</GlassShell>
</div>

<CommandPalette {palette} />
{#if settings}
	<SettingsDialog onclose={() => (settings = false)} onadd={() => ((settings = false), (adding = true))} />
{/if}
{#if adding}
	<AddAccount onclose={() => (adding = false)} />
{/if}
{#if signingIn}
	<SignInAgain account={signingIn} onclose={() => (signingIn = null)} />
{/if}
{#if shortcuts}
	<Shortcuts commands={shellCommands(shell)} onclose={() => (shortcuts = false)} />
{/if}
