// The desktop build's bridge. electron/preload.cjs exposes window.oddDesktop in the Windows (Electron) build; the
// browser build has none, so every call goes through these guards and does nothing there.
export type DisplayMode = 'windowed' | 'borderless' | 'fullscreen';
export interface OddDesktop {
  version: string; electron: string; chrome: string; platform: string;
  modes: DisplayMode[];
  /** quit to the desktop */
  quit(): void;
  getDisplayMode(): DisplayMode;
  /** resolves with the mode now in force */
  setDisplayMode(m: DisplayMode): Promise<DisplayMode>;
  /** every change (F11, Alt+Enter, setDisplayMode); returns an unsubscribe */
  onDisplayMode(fn: (m: DisplayMode) => void): () => void;
}
/** the desktop shell, or null in a browser */
export const desktop: OddDesktop | null = (globalThis as { oddDesktop?: OddDesktop }).oddDesktop ?? null;
/** the display modes a settings row offers (value, label) */
export const DISPLAY_MODES: [DisplayMode, string][] = [['windowed', 'WINDOW'], ['borderless', 'BORDERLESS'], ['fullscreen', 'FULLSCREEN']];
/** quit to the desktop; false in a browser (a page cannot close itself) */
export function quitGame(): boolean { if (!desktop) return false; desktop.quit(); return true; }
