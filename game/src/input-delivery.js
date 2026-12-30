// Keyboard and mouse delivery controls. Actions are named, bindings are
// data: aim, weight, turn, call selection, deliver, sweep, ledger,
// ghost replay, mute. Mouse aims by pointing at the sheet; holding the
// mouse (or S) while a stone slides calls the sweepers on.

export const KEY_ACTIONS = {
  ArrowLeft: 'aim-left', KeyA: 'aim-left',
  ArrowRight: 'aim-right', KeyD: 'aim-right',
  ArrowUp: 'weight-up', KeyW: 'weight-up',
  ArrowDown: 'weight-down', KeyS: 'weight-down',
  KeyQ: 'turn-out', KeyE: 'turn-in',
  Space: 'deliver', Enter: 'confirm',
  KeyL: 'ledger', KeyG: 'ghost', KeyM: 'mute', Escape: 'back',
  KeyF: 'sweep', ShiftLeft: 'sweep', ShiftRight: 'sweep',
  Digit1: 'call-0', Digit2: 'call-1', Digit3: 'call-2',
  Digit4: 'call-3', Digit5: 'call-4', Digit6: 'call-5',
};

export function attachInput(canvas, handlers) {
  const keys = new Set();
  window.addEventListener('keydown', (e) => {
    const action = KEY_ACTIONS[e.code];
    if (!action) return;
    e.preventDefault();
    if (!keys.has(action)) handlers.onAction(action, true);
    keys.add(action);
    handlers.held = keys;
  });
  window.addEventListener('keyup', (e) => {
    const action = KEY_ACTIONS[e.code];
    if (!action) return;
    keys.delete(action);
    handlers.held = keys;
    handlers.onAction(action, false);
  });
  canvas.addEventListener('mousemove', (e) => {
    const rect = canvas.getBoundingClientRect();
    const x = (e.clientX - rect.left) * (canvas.width / rect.width);
    const y = (e.clientY - rect.top) * (canvas.height / rect.height);
    handlers.onMouseMove(x, y);
  });
  canvas.addEventListener('mousedown', () => handlers.onMouseDown(true));
  window.addEventListener('mouseup', () => handlers.onMouseDown(false));
  handlers.held = keys;
  return keys;
}

export function isSweepHeld(handlers) {
  return handlers.mouseDown
    || (handlers.held && (handlers.held.has('weight-down') || handlers.held.has('sweep')));
}
