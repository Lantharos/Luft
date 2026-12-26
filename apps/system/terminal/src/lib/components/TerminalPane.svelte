<script lang="ts">
	import { untrack } from 'svelte';
	import { fileDrop } from '@luft/ui';
	import { shellWords } from '#lib/terminal/paste.js';
	import type { TerminalSession } from '#lib/terminal/session.svelte.js';
	import type { Workspace } from '#lib/workspace/workspace.svelte.js';
	import SearchBar from './SearchBar.svelte';

	interface Props {
		session: TerminalSession;
		workspace: Workspace;
		visible: boolean;
		split: boolean;
	}

	let { session, workspace, visible, split }: Props = $props();

	let container = $state<HTMLDivElement>();
	let flashing = $state(false);
	let focused = $derived(workspace.focused === session);

	const drop = fileDrop((paths) => {
		workspace.focusSession(session);
		session.paste(`${shellWords(paths)} `);
	});

	$effect(() => {
		if (!container) return;
		session.attach(container);
		const current = session;
		let frame = 0;
		const observer = new ResizeObserver(() => {
			cancelAnimationFrame(frame);
			frame = requestAnimationFrame(() => current.fit());
		});
		observer.observe(container);
		return () => {
			cancelAnimationFrame(frame);
			observer.disconnect();
			current.host.remove();
		};
	});

	$effect(() => session.setVisible(visible));

	let heardBells = untrack(() => session.bells);

	$effect(() => {
		if (session.bells === heardBells) return;
		heardBells = session.bells;
		flashing = true;
		const timer = setTimeout(() => (flashing = false), 180);
		return () => clearTimeout(timer);
	});
</script>

<div
	class={['pane', { dimmed: split && !focused }]}
	role="presentation"
	onpointerdown={() => workspace.focusSession(session)}
	ondragover={drop.ondragover}
	ondrop={drop.ondrop}
	oncontextmenu={(event) => {
		event.preventDefault();
		workspace.focusSession(session);
		workspace.menu = { session, x: event.clientX, y: event.clientY };
	}}
>
	<div class="pane-terminal" bind:this={container}></div>
	{#if workspace.searching === session}
		<SearchBar {session} onclose={() => (workspace.searching = null)} />
	{/if}
	<div class={['bell', { flashing }]}></div>
</div>
