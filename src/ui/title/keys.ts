// Key rebinding (MENU v8, SETTINGS > CONTROLS). The game's handlers listen for fixed keys ('b' opens BUILD, 'a' pans
// left and, with troops selected, attack-moves...). A rebinding moves one of those KEY SLOTS (every action the game
// hangs on that key moves with it) to the physical key the player chose. A remap layer in front of the game does it:
// at the window's capture phase a remapped physical key is swallowed and the slot's own key is sent in its place (a
// synthetic event to the same target, keyup paired with keydown); a slot's old key, now free, does nothing. Off on
// the title (its own keys) and while typing in a field. Bindings are saved in settings.keys (only changed slots).
//   KEY_SLOTS  installKeyRemap()  bindingOf(slot)  bind(slot, key) -> { swapped }  resetKeys()  keyName(k)  RESERVED
import { settings, setSettings } from '../../settings';

export interface KeySlot { key: string; group: 'CAMERA' | 'MODES' | 'TOOLS' | 'TROOPS' | 'BUILD MODE'; does: string }
export const KEY_SLOTS: KeySlot[] = [
  { key: 'w', group: 'CAMERA', does: 'Pan forward' },
  { key: 'a', group: 'CAMERA', does: 'Pan left · attack-move with troops selected' },
  { key: 's', group: 'CAMERA', does: 'Pan back · stop with troops selected' },
  { key: 'd', group: 'CAMERA', does: 'Pan right' },
  { key: 'q', group: 'CAMERA', does: 'Turn the view left' },
  { key: 'e', group: 'CAMERA', does: 'Turn the view right' },
  { key: ' ', group: 'MODES', does: 'Pause / resume' },
  { key: 'b', group: 'MODES', does: 'BUILD mode' },
  { key: 'k', group: 'MODES', does: 'RESEARCH: the skill tree' },
  { key: 't', group: 'MODES', does: 'TROOPS roster' },
  { key: 'l', group: 'MODES', does: 'LAB' },
  { key: 'u', group: 'MODES', does: 'SHIP' },
  { key: 'm', group: 'MODES', does: 'Survey map' },
  { key: 'o', group: 'MODES', does: 'Empire overview' },
  { key: 'g', group: 'TOOLS', does: 'The arsenal' },
  { key: '[', group: 'TOOLS', does: 'Previous tool' },
  { key: ']', group: 'TOOLS', does: 'Next tool' },
  { key: 'h', group: 'TROOPS', does: 'Hold position' },
  { key: 'p', group: 'TROOPS', does: 'Patrol' },
  { key: 'f', group: 'TROOPS', does: 'Next formation' },
  { key: 'r', group: 'BUILD MODE', does: 'Turn the building' },
  { key: 'x', group: 'BUILD MODE', does: 'Take-down tool' },
  { key: 'v', group: 'BUILD MODE', does: 'Normal / blueprint view' },
];
/** keys a slot may not take (menus, groups, speeds, the shell's own) */
export const RESERVED = new Set(['Escape', 'Enter', 'Tab', 'Shift', 'Control', 'Alt', 'Meta', 'CapsLock', 'F11', 'F12', 'ContextMenu', '1', '2', '3', '4', '5', '6', '7', '8', '9', '0', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Delete', 'Backspace']);
const norm = (k: string) => (k.length === 1 ? k.toLowerCase() : k);
export function keyName(k: string): string {
  if (k === ' ') return 'SPACE';
  const n: Record<string, string> = { '[': '[', ']': ']', PageUp: 'PG UP', PageDown: 'PG DN', Insert: 'INS', Home: 'HOME', End: 'END' };
  return n[k] ?? (k.length === 1 ? k.toUpperCase() : k.toUpperCase());
}
/** the physical key bound to a slot now */
export function bindingOf(slot: string): string { return settings.keys?.[slot] ?? slot; }
/** the slot a physical key belongs to now (null: none) */
export function slotOfKey(phys: string): string | null {
  const p = norm(phys);
  for (const s of KEY_SLOTS) if (bindingOf(s.key) === p) return s.key;
  return null;
}
/** bind a slot to a physical key; another slot already on that key takes this slot's old key (returned) */
export function bind(slot: string, phys: string): { swapped: string | null } {
  const p = norm(phys), keys = { ...(settings.keys ?? {}) };
  const old = bindingOf(slot), other = slotOfKey(p);
  let swapped: string | null = null;
  if (other && other !== slot) { swapped = other; if (old === other) delete keys[other]; else keys[other] = old; }
  if (p === slot) delete keys[slot]; else keys[slot] = p;
  setSettings({ keys });
  return { swapped };
}
export function resetKeys() { setSettings({ keys: {} }); }
export function anyRebound() { return Object.keys(settings.keys ?? {}).length > 0; }

// ------------------------------------------------------------------ the remap layer
const CODE: Record<string, string> = { ' ': 'Space', '[': 'BracketLeft', ']': 'BracketRight' };
const codeOf = (k: string) => CODE[k] ?? (/^[a-z]$/.test(k) ? 'Key' + k.toUpperCase() : /^[0-9]$/.test(k) ? 'Digit' + k : k);
let installed = false;
/** install once; `active()` says when the layer works (in play, not on the title, not while typing) */
export function installKeyRemap(active: () => boolean) {
  if (installed) return; installed = true;
  const held = new Map<string, string>();
  const send = (e: KeyboardEvent, type: 'keydown' | 'keyup', logical: string) => {
    const key = e.shiftKey && logical.length === 1 ? logical.toUpperCase() : logical;
    const ev = new KeyboardEvent(type, { key, code: codeOf(logical), bubbles: true, cancelable: true, composed: true, shiftKey: e.shiftKey, ctrlKey: e.ctrlKey, altKey: e.altKey, metaKey: e.metaKey, repeat: e.repeat });
    (e.target ?? window).dispatchEvent(ev);
  };
  const typing = (e: KeyboardEvent) => { const t = e.target as HTMLElement | null; return !!t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.isContentEditable); };
  addEventListener('keydown', (e) => {
    if (!e.isTrusted || !anyRebound() || e.ctrlKey || e.metaKey || e.altKey || typing(e) || !active()) return;
    const p = norm(e.key);
    const slot = slotOfKey(p);
    const isSlotDefault = KEY_SLOTS.some((s) => s.key === p);
    if (slot === p) return;                       // bound to itself: nothing to do
    if (!slot && !isSlotDefault) return;          // a key no slot uses
    e.stopImmediatePropagation(); e.preventDefault();
    if (!slot) return;                            // a slot's old key, now free: nothing
    held.set(e.code || p, slot);
    send(e, 'keydown', slot);
  }, { capture: true });
  addEventListener('keyup', (e) => {
    if (!e.isTrusted) return;
    const slot = held.get(e.code || norm(e.key));
    if (slot === undefined) { if (anyRebound() && active() && !typing(e) && KEY_SLOTS.some((s) => s.key === norm(e.key)) && slotOfKey(norm(e.key)) !== norm(e.key)) { e.stopImmediatePropagation(); } return; }
    held.delete(e.code || norm(e.key));
    e.stopImmediatePropagation(); e.preventDefault();
    send(e, 'keyup', slot);
  }, { capture: true });
  addEventListener('blur', () => held.clear());
}
