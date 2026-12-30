import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createKeyboard } from '../src/input.js';

const NONE = { left: false, right: false, use: false };

function setup() {
  const target = new EventTarget();
  let blurs = 0;
  let drops = 0;
  const keyboard = createKeyboard(target, () => { blurs += 1; }, () => { drops += 1; });
  const send = (type, code, more = {}) => {
    const event = Object.assign(new Event(type, { cancelable: true }), { code, ...more });
    target.dispatchEvent(event);
    return event;
  };
  return { keyboard, send, blurs: () => blurs, drops: () => drops };
}

test('keyboard maps both players', () => {
  const { keyboard, send } = setup();
  const keys = [
    { left: 'KeyA', right: 'KeyD', use: 'KeyW' },
    { left: 'ArrowLeft', right: 'ArrowRight', use: 'ArrowUp' },
  ];
  keys.forEach((map, player) => {
    for (const [name, code] of Object.entries(map)) {
      send('keydown', code);
      assert.deepEqual(keyboard.inputFor(player), { ...NONE, [name]: true });
      assert.deepEqual(keyboard.inputFor(1 - player), NONE);
      send('keyup', code);
      assert.deepEqual(keyboard.inputFor(player), NONE);
    }
  });
});

test('blur clears held keys and calls onBlur', () => {
  const { keyboard, send, blurs } = setup();
  send('keydown', 'KeyD');
  send('keydown', 'ArrowLeft');
  send('blur');
  assert.equal(blurs(), 1);
  assert.deepEqual(keyboard.inputFor(0), NONE);
  assert.deepEqual(keyboard.inputFor(1), NONE);
});

test('a key held through clear() must be pressed again', () => {
  const { keyboard, send } = setup();
  send('keydown', 'KeyD');
  keyboard.clear();
  assert.deepEqual(keyboard.inputFor(0), NONE);
  send('keydown', 'KeyD', { repeat: true });
  assert.deepEqual(keyboard.inputFor(0), NONE);
  send('keyup', 'KeyD');
  send('keydown', 'KeyD');
  assert.deepEqual(keyboard.inputFor(0), { ...NONE, right: true });
});

test('only plain game keys lose their browser default', () => {
  const { keyboard, send } = setup();
  assert.ok(send('keydown', 'ArrowUp').defaultPrevented);
  assert.ok(send('keydown', 'ArrowRight', { repeat: true }).defaultPrevented); // or the page scrolls
  assert.ok(!send('keydown', 'KeyR').defaultPrevented);
  assert.ok(!send('keydown', 'Tab').defaultPrevented);
  keyboard.clear();
  for (const modifier of ['ctrlKey', 'metaKey', 'altKey']) {
    assert.ok(!send('keydown', 'KeyD', { [modifier]: true }).defaultPrevented);
    assert.deepEqual(keyboard.inputFor(0), NONE);
  }
});

// macOS sends no keyup for a key let go while Cmd is down.
test('Meta going down drops held keys and says so, without a blur', () => {
  const { keyboard, send, blurs, drops } = setup();
  send('keydown', 'KeyD');
  send('keydown', 'ArrowLeft');
  const meta = send('keydown', 'MetaLeft', { key: 'Meta', metaKey: true });
  assert.deepEqual(keyboard.inputFor(0), NONE);
  assert.deepEqual(keyboard.inputFor(1), NONE);
  assert.equal(drops(), 1);
  assert.equal(blurs(), 0);
  assert.ok(!meta.defaultPrevented);
  send('keyup', 'MetaLeft', { key: 'Meta' });
  send('keydown', 'KeyD', { repeat: true });
  assert.deepEqual(keyboard.inputFor(0), NONE);
  send('keydown', 'KeyD');
  assert.ok(keyboard.inputFor(0).right);
});
