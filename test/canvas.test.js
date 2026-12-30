import { test } from 'node:test';
import assert from 'node:assert/strict';
import { canvasSize } from '../src/canvas.js';

test('the canvas fills the window as far as its 16:9 shape allows', () => {
  assert.deepEqual(canvasSize(960, 540, 1), { cssWidth: 960, cssHeight: 540, width: 960, height: 540 });
  assert.deepEqual(canvasSize(1920, 540, 1), { cssWidth: 960, cssHeight: 540, width: 960, height: 540 });
  assert.deepEqual(canvasSize(480, 900, 2), { cssWidth: 480, cssHeight: 270, width: 960, height: 540 });
});

test('browser zoom changes the CSS size and not the pixels', () => {
  const normal = canvasSize(1280, 720, 1);
  const zoomed = canvasSize(640, 360, 2);
  assert.deepEqual([normal.width, normal.height], [zoomed.width, zoomed.height]);
  assert.deepEqual([normal.cssWidth, normal.cssHeight], [1280, 720]);
  assert.deepEqual([zoomed.cssWidth, zoomed.cssHeight], [640, 360]);
});

test('pixels are whole at fractional zoom', () => {
  const { width, height } = canvasSize(1163.6, 654.5, 1.1);
  assert.ok(Number.isInteger(width) && Number.isInteger(height));
});
