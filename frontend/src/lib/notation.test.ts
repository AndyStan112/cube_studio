import { expect, it } from 'vitest';
import { moveInfo, type CubeSize } from './cube';
import { readableMove } from './notation';

it('uses conventional middle-slice notation with the same axis, layer and turn', () => {
  for (const [size, depth] of [[3, 2], [5, 3]] as [CubeSize, number][]) {
    for (const face of 'LRDUFB') for (const suffix of ['', "'", '2']) {
      const original = `${depth}${face}${suffix}`;
      const display = readableMove(original, size);
      const a = moveInfo(original, size);
      const b = moveInfo(display, size);
      expect(display).toMatch(/^[MES]/);
      expect(a.axis).toBe(b.axis);
      expect(a.layers.map(Math.abs)).toEqual(b.layers.map(Math.abs));
      expect(Math.cos(a.angle)).toBeCloseTo(Math.cos(b.angle));
      expect(Math.sin(a.angle)).toBeCloseTo(Math.sin(b.angle));
    }
  }
  expect(readableMove("2L'", 3)).toBe("M'");
  expect(readableMove('2L2', 3)).toBe('M2');
  expect(readableMove('2L2', 4)).toBe('2L2');
  expect(readableMove('2L2', 5)).toBe('2L2');
  expect(readableMove('3Lw', 5)).toBe('3Lw');
});
