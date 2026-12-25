<script lang="ts">
	import { t } from '@luft/i18n';
	import Camera from '@luft/symbols/icons/camera';
	import { Avatar, tooltip } from '@luft/ui';
	import type { User } from '#lib/bindings.js';
	import Hero from '#lib/components/tiles/Hero.svelte';
	import { accountType, displayName } from './api';

	interface Props {
		me: User;
		version: number;
		alone: boolean;
		onpicture: () => void;
		onrename: () => void;
		onpassword: () => void;
	}

	let { me, version, alone, onpicture, onrename, onpassword }: Props = $props();
</script>

<Hero class={['flex items-center gap-5 p-[22px]!', alone ? '[--span:6]' : '[--span:4]']}>
	<button type="button" class="picture" aria-label={t('settings-users-picture')} {@attach tooltip(t('settings-users-picture'))} onclick={onpicture}>
		<Avatar picture={me.picture} name={displayName(me)} size={76} {version} />
		<span class="overlay">{t('settings-users-picture-edit')}</span>
		<span class="puck"><Camera size={13} /></span>
	</button>
	<div class="flex min-w-0 flex-1 flex-col items-start gap-0.5">
		<span class="max-w-full truncate text-[24px] leading-tight font-semibold tracking-[-0.02em]">{displayName(me)}</span>
		<span class="max-w-full truncate text-[13.5px] text-[var(--text-muted)]">
			<span class="select-text">{me.userName}</span> · {accountType(me)}
		</span>
		<div class="mt-3 flex flex-wrap gap-2">
			<button type="button" class="button" onclick={onrename}>{t('settings-users-name-title-open')}</button>
			<button type="button" class="button" onclick={onpassword}>
				{me.hasPassword ? t('settings-users-password-change-title-open') : t('settings-users-password-set-title-open')}
			</button>
		</div>
	</div>
</Hero>

<style>
	.picture {
		position: relative;
		flex: none;
		border-radius: var(--radius-pill);
	}

	.overlay {
		position: absolute;
		inset: 0;
		display: grid;
		place-items: center;
		border-radius: var(--radius-pill);
		background: rgba(8, 8, 7, 0.5);
		font-size: 12px;
		font-weight: 600;
		color: var(--text);
		opacity: 0;
		transition: opacity var(--motion-tap) var(--ease-decelerate);
	}

	.puck {
		position: absolute;
		right: 0;
		bottom: 0;
		display: grid;
		height: 24px;
		width: 24px;
		place-items: center;
		border: 2px solid var(--card);
		border-radius: var(--radius-pill);
		background: var(--control-hover);
		color: var(--text);
		transition:
			background-color var(--motion-tap) var(--ease-decelerate),
			color var(--motion-tap) var(--ease-decelerate);
	}

	.picture:hover .overlay,
	.picture:focus-visible .overlay {
		opacity: 1;
	}

	.picture:hover .puck,
	.picture:focus-visible .puck {
		background: var(--accent);
		color: var(--accent-text);
	}
</style>
