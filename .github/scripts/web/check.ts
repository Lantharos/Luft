import { availableParallelism } from 'node:os';

const targets: string[] = JSON.parse(process.argv[2] ?? '[]');
if (targets.length === 0) process.exit(0);

const concurrency = Math.max(1, Math.min(targets.length, availableParallelism()));
const queue = [...targets];
const failed: string[] = [];

async function runTarget(target: string) {
	const started = performance.now();
	const proc = Bun.spawn(['bun', 'run', 'check'], {
		cwd: target,
		stdout: 'pipe',
		stderr: 'pipe',
	});
	const [stdout, stderr, code] = await Promise.all([
		new Response(proc.stdout).text(),
		new Response(proc.stderr).text(),
		proc.exited,
	]);
	const seconds = ((performance.now() - started) / 1000).toFixed(1);
	if (code === 0) {
		console.log(`✓ ${target} (${seconds}s)`);
		return;
	}
	failed.push(target);
	console.error(`✗ ${target} (${seconds}s, exit ${code})`);
	if (stdout.trim()) console.error(stdout.trimEnd());
	if (stderr.trim()) console.error(stderr.trimEnd());
}

await Promise.all(
	Array.from({ length: concurrency }, async () => {
		while (queue.length > 0) {
			await runTarget(queue.shift()!);
		}
	}),
);

if (failed.length > 0) {
	console.error(`\nFailed checks (${failed.length}/${targets.length}): ${failed.join(', ')}`);
	process.exit(1);
}
