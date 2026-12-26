<script lang="ts">
	import { t } from '@luft/i18n';
	import { appWindow } from '@lantharos/sabine';
	import { fromEvent } from './accelerator';
	import Keys from './Keys.svelte';

	interface Props {
		accelerators: string[];
		recording: boolean;
		oncapture: (accelerator: string | null) => void;
		oncancel?: () => void;
	}

	let { accelerators, recording = $bindable(), oncapture, oncancel }: Props = $props();

	let held = $state<string[]>([]);

	function modifiers(event: KeyboardEvent) {
		return [
			[event.metaKey, 'settings-keys-super'],
			[event.ctrlKey, 'settings-keys-ctrl'],
			[event.altKey, 'settings-keys-alt'],
			[event.shiftKey, 'settings-keys-shift']
		]
			.filter(([down]) => down)
			.map(([, label]) => t(label as string));
	}

	function keydown(event: KeyboardEvent) {
		event.preventDefault();
		event.stopPropagation();
		held = modifiers(event);
		const plain = held.length === 0;
		if (plain && event.key === 'Escape') {
			recording = false;
			oncancel?.();
		} else if (plain && event.code === 'Backspace') {
			recording = false;
			oncapture(null);
		} else {
			const accelerator = fromEvent(event);
			if (!accelerator) return;
			recording = false;
			oncapture(accelerator);
		}
		held = [];
	}

	function keyup(event: KeyboardEvent) {
		held = modifiers(event);
	}

	function stop() {
		recording = false;
	}

	$effect(() => {
		if (!recording) return;
		window.addEventListener('keydown', keydown, true);
		window.addEventListener('keyup', keyup, true);
		window.addEventListener('blur', stop);
		void appWindow.inhibitShortcuts(true).catch(() => {});
		return () => {
			window.removeEventListener('keydown', keydown, true);
			window.removeEventListener('keyup', keyup, true);
			window.removeEventListener('blur', stop);
			void appWindow.inhibitShortcuts(false).catch(() => {});
		};
	});
</script>

<button type="button" class={['capture', { recording }]} onclick={() => (recording = true)}>
	{#if recording}
		<span class="text-[13px] text-[var(--text-soft)]">{held.length ? `${held.join(' + ')} + …` : t('settings-shortcuts-press-keys')}</span>
	{:else}
		<Keys {accelerators} />
	{/if}
</button>

<style>
	.capture {
		display: flex;
		min-height: 64px;
		width: 100%;
		align-items: center;
		justify-content: center;
		border-radius: 16px;
		background: var(--control);
		transition: background-color var(--motion-tap) var(--ease-decelerate), box-shadow var(--motion-tap) var(--ease-decelerate);
	}

	.capture:hover {
		background: var(--control-hover);
	}

	.capture.recording {
		box-shadow: inset 0 0 0 1.5px var(--accent);
	}
</style>
