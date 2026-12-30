const KEYS = [
  { left: 'KeyA', right: 'KeyD', use: 'KeyW' },
  { left: 'ArrowLeft', right: 'ArrowRight', use: 'ArrowUp' },
];
const GAME_KEYS = new Set(KEYS.flatMap(Object.values));

export const hasModifier = event => event.ctrlKey || event.metaKey || event.altKey;

// Tracks which game keys are down. clear() forgets them all: one still physically
// held only sends repeats, which are ignored, so it must be pressed again. onDrop is called when
// held keys are dropped for another reason than a blur.
export function createKeyboard(target, onBlur, onDrop) {
  const held = new Set();
  target.addEventListener('keydown', event => {
    if (event.key === 'Meta') { // macOS sends no keyup for a key let go while Cmd is down
      held.clear();
      onDrop();
      return;
    }
    if (!GAME_KEYS.has(event.code) || hasModifier(event)) return;
    event.preventDefault(); // arrow keys would scroll the page
    if (!event.repeat) held.add(event.code);
  });
  target.addEventListener('keyup', event => held.delete(event.code));
  target.addEventListener('blur', () => {
    held.clear();
    onBlur();
  });
  return {
    inputFor(player) {
      const { left, right, use } = KEYS[player];
      return { left: held.has(left), right: held.has(right), use: held.has(use) };
    },
    clear: () => held.clear(),
  };
}
