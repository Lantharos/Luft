<script lang="ts">
	import Lock from '@luft/symbols/icons/lock';
	import { t } from '@luft/i18n';
	import LockOpen from '@luft/symbols/icons/lock-open';
	import type { Component } from 'svelte';
	import type { Locked } from '#lib/bindings.js';
	import type { FileKind } from '#lib/utils/kinds.js';
	import FolderIcon from './FolderIcon.svelte';
	import { KIND_ICONS } from './kind-icons';

	interface Props {
		kind: FileKind;
		size: number;
		glyph?: string;
		tint?: string | null;
		thumbnail?: string | null;
		backdrop?: boolean;
		app?: boolean;
		fit?: 'cover' | 'contain';
		locked?: Locked | null;
		symbol?: Component<{ size?: number }>;
		tone?: string;
	}

	const FOLDER_SHARE = 0.84;
	const MARK_SHARE = 0.2;
	const SMALLEST_MARK = 10;
	const LARGEST_MARK = 14;
	const MARK_PLATE = 5;

	let { kind, size, glyph = 'folder', tint = null, thumbnail = null, backdrop = false, app = false, fit = 'cover', locked = null, symbol, tone }: Props = $props();
	let failedThumbnail = $state<string | null>(null);

	const TONES: Partial<Record<FileKind, string>> = {
		folder: 'folder',
		image: 'media',
		video: 'media',
		audio: 'media',
		archive: 'archive',
		package: 'package',
		code: 'code'
	};

	let Icon = $derived(symbol ?? KIND_ICONS[kind]);
	let showThumbnail = $derived(Boolean(thumbnail) && failedThumbnail !== thumbnail);
	let artwork = $derived(app ? 'entry-icon--app' : `entry-icon--thumbnail entry-icon--${fit}`);
	let mark = $derived(Math.round(Math.min(LARGEST_MARK, Math.max(SMALLEST_MARK, size * MARK_SHARE))));
</script>

<span
	class={['entry-icon', showThumbnail ? artwork : `entry-icon--${tone ?? TONES[kind] ?? 'file'}`]}
	style:--icon-size="{size}px"
	style:--tint={tint}
>
	{#if showThumbnail}
		<img
			class={['entry-thumbnail', backdrop && 'has-backdrop']}
			src={thumbnail}
			alt=""
			loading="lazy"
			decoding="async"
			draggable="false"
			onerror={() => (failedThumbnail = thumbnail)}
		/>
	{:else if kind === 'folder'}
		<FolderIcon {glyph} size={Math.round(size * FOLDER_SHARE)} />
	{:else}
		<Icon size={Math.round(Math.max(14, size * 0.46))} />
	{/if}
	{#if locked}
		{const Mark = $derived(locked === 'openVault' ? LockOpen : Lock)}
		<span class="lock-mark" style:--mark-size="{mark + MARK_PLATE}px" role="img" aria-label={t(locked === 'openVault' ? 'rover-lock-mark-open' : 'rover-lock-mark')}>
			<Mark size={mark} />
		</span>
	{/if}
</span>

<style>
	.entry-icon {
		position: relative;
		display: grid;
		height: var(--icon-size);
		width: var(--icon-size);
		flex: none;
		place-items: center;
		border-radius: calc(var(--icon-size) * 0.28);
		background: color-mix(in oklab, var(--ink) 4.5%, transparent);
		color: var(--file);
	}

	.lock-mark {
		position: absolute;
		right: calc(var(--mark-size) * -0.22);
		bottom: calc(var(--mark-size) * -0.18);
		display: grid;
		height: var(--mark-size);
		width: var(--mark-size);
		place-items: center;
		border-radius: 50%;
		background: var(--content);
		color: var(--text);
		box-shadow: 0 0 0 1px color-mix(in oklab, var(--ink) 14%, transparent), 0 1px 3px rgba(0, 0, 0, 0.25);
	}

	.entry-icon--folder {
		background: transparent;
		color: var(--tint, var(--folder));
	}

	.entry-icon--media {
		background: color-mix(in srgb, var(--media) 12%, transparent);
		color: var(--media);
	}

	.entry-icon--code {
		background: color-mix(in srgb, var(--code) 10%, transparent);
		color: var(--code);
	}

	.entry-icon--archive {
		background: color-mix(in srgb, var(--archive) 12%, transparent);
		color: var(--archive);
	}

	.entry-icon--package {
		background: color-mix(in srgb, var(--success) 12%, transparent);
		color: var(--success);
	}

	.entry-icon--thumbnail {
		overflow: hidden;
		background: transparent;
	}

	.entry-icon--contain {
		display: flex;
		align-items: center;
		justify-content: center;
		overflow: visible;
	}

	.entry-icon--cover .entry-thumbnail {
		height: 100%;
		width: 100%;
		object-fit: cover;
	}

	.entry-icon--contain .entry-thumbnail {
		height: auto;
		width: auto;
		max-height: 100%;
		max-width: 100%;
		border-radius: 6px;
		box-shadow: 0 2px 8px rgba(0, 0, 0, 0.28);
		outline: 1px solid color-mix(in oklab, var(--ink) 8%, transparent);
		outline-offset: -1px;
	}

	.entry-icon--app {
		background: transparent;
	}

	.entry-icon--app .entry-thumbnail {
		height: 100%;
		width: 100%;
		object-fit: contain;
		filter: drop-shadow(0 1px 2px rgba(0, 0, 0, 0.18));
	}

	.entry-thumbnail.has-backdrop {
		background: var(--thumbnail-backdrop);
	}
</style>
