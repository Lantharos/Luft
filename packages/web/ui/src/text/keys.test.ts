import { expect, test } from 'bun:test';
import { latinKey } from './keys';

const typed = (key: string, code: string, shiftKey = false) => latinKey({ key, code, shiftKey });

test('shortcuts match the same keys whichever layout is active', () => {
	expect(typed('ψ', 'KeyC')).toBe('c');
	expect(typed('Щ', 'KeyO', true)).toBe('O');
	expect(typed('б', 'Comma')).toBe(',');
	expect(typed('č', 'Digit4')).toBe('4');
	expect(typed('لا', 'KeyB')).toBe('b');
});

test('Latin layouts keep the character they type', () => {
	expect(typed('z', 'KeyY')).toBe('z');
	expect(typed('ArrowLeft', 'ArrowLeft')).toBe('ArrowLeft');
});
