import { plugin } from 'bun';
import { describe, expect, test } from 'bun:test';
import { compileModule } from 'svelte/compiler';
import { snapped, stepped } from './turning';

plugin({
	name: 'svelte runes',
	setup(build) {
		const transpiler = new Bun.Transpiler({ loader: 'ts' });
		build.onLoad({ filter: /\.svelte\.ts$/ }, async ({ path }) => ({
			loader: 'js',
			contents: compileModule(transpiler.transformSync(await Bun.file(path).text()), { filename: path, generate: 'client' }).js.code
		}));
	}
});

const { Viewport } = await import('./viewport.svelte');
const DEGREE = Math.PI / 180;

function view(angle: number) {
	const viewport = new Viewport();
	viewport.resize(800, 600, 1);
	viewport.scale = 1.7;
	viewport.rotateAt(angle);
	viewport.panBy(31, -12);
	return viewport;
}

describe('rotated view', () => {
	test('screen and document positions round-trip', () => {
		for (const angle of [0, 37 * DEGREE, -120 * DEGREE, Math.PI]) {
			const viewport = view(angle);
			const [x, y] = viewport.toScreen(...viewport.toDocument(123, 456));
			expect(x).toBeCloseTo(123, 9);
			expect(y).toBeCloseTo(456, 9);
		}
	});

	test('the GPU matrix places points where toScreen does', () => {
		const viewport = view(52 * DEGREE);
		viewport.ratio = 2;
		const [a, b, c, d, e, f] = viewport.matrix();
		const [x, y] = viewport.toScreen(40, 90);
		expect((a * 40 + c * 90 + e) / 2).toBeCloseTo(x, 9);
		expect((b * 40 + d * 90 + f) / 2).toBeCloseTo(y, 9);
	});

	test('zooming and turning keep the point under the fingers still', () => {
		const viewport = view(23 * DEGREE);
		const before = viewport.toDocument(250, 410);
		viewport.zoomAt(4.2, 250, 410);
		viewport.rotateAt(-71 * DEGREE, 250, 410);
		const [x, y] = viewport.toScreen(...before);
		expect(x).toBeCloseTo(250, 9);
		expect(y).toBeCloseTo(410, 9);
	});

	test('fitting a turned picture keeps all of it on screen', () => {
		const viewport = view(30 * DEGREE);
		viewport.fit(1000, 400, true);
		for (const [x, y] of [viewport.toScreen(0, 0), viewport.toScreen(1000, 0), viewport.toScreen(0, 400), viewport.toScreen(1000, 400)]) {
			expect(x).toBeGreaterThanOrEqual(0);
			expect(x).toBeLessThanOrEqual(800);
			expect(y).toBeGreaterThanOrEqual(0);
			expect(y).toBeLessThanOrEqual(600);
		}
	});
});

describe('turning', () => {
	test('angles near a quarter turn snap to it', () => {
		expect(snapped(4 * DEGREE)).toBe(0);
		expect(snapped(93 * DEGREE)).toBe(Math.PI / 2);
		expect(snapped(20 * DEGREE)).toBe(20 * DEGREE);
	});

	test('keyboard steps land on the next 15 degrees and come back upright', () => {
		expect(stepped(7 * DEGREE, 1)).toBeCloseTo(15 * DEGREE, 9);
		expect(stepped(7 * DEGREE, -1)).toBe(0);
		expect(stepped(15 * DEGREE, -1)).toBe(0);
		const viewport = view(0);
		for (let step = 0; step < 24; step++) viewport.turn(1);
		expect(viewport.rotated).toBe(false);
	});
});
