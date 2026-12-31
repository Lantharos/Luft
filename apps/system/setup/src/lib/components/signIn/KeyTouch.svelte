<script lang="ts">
	import SecurityKey from '@luft/symbols/icons/security-key';

	interface Props {
		label: string;
		waiting?: boolean;
	}

	let { label, waiting = true }: Props = $props();
</script>

<div class="flex items-center gap-4" role="status">
	<span class={['key', waiting && 'waiting']} aria-hidden="true">
		<span class="ring"></span>
		<span class="ring late"></span>
		<SecurityKey size={22} />
	</span>
	<span class="relative text-[13.5px] text-[var(--text)]">{label}</span>
</div>

<style>
	.key {
		position: relative;
		display: grid;
		width: 48px;
		height: 48px;
		flex: none;
		place-items: center;
		border-radius: 50%;
		background: var(--control);
		color: var(--text);
	}

	.ring {
		position: absolute;
		inset: 0;
		border-radius: 50%;
		border: 1.5px solid var(--accent);
		opacity: 0;
	}

	.waiting .ring {
		animation: ripple 1.8s var(--ease-decelerate) infinite;
	}

	.waiting .late {
		animation-delay: 0.9s;
	}

	.waiting {
		animation: breathe 1.8s var(--ease-pulse) infinite;
	}

	@keyframes ripple {
		from {
			transform: scale(1);
			opacity: 0.55;
		}
		to {
			transform: scale(1.7);
			opacity: 0;
		}
	}

	@keyframes breathe {
		50% {
			transform: scale(0.94);
		}
	}

	@media (prefers-reduced-motion: reduce) {
		.waiting,
		.waiting .ring {
			animation: none;
		}
	}
</style>
