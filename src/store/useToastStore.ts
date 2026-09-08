import { create } from 'zustand';

interface ToastState {
  message: string | null;
  /** A change counter so showing the *same* message twice in a row (e.g.
   * "Ajouté à la file d'attente" tapped twice) still restarts the Toast's
   * display timer instead of silently no-oping on an unchanged string. */
  token: number;
  showToast: (message: string) => void;
  hideToast: () => void;
}

/**
 * App-wide, minimal feedback mechanism for actions that otherwise have no
 * visible result — "Ajouter à la file d'attente" used to just close its
 * sheet with nothing to confirm it worked. Deliberately tiny (no queueing,
 * no variants) rather than pulling in a toast library for what's a single
 * line of text shown for a couple of seconds.
 */
export const useToastStore = create<ToastState>((set, get) => ({
  message: null,
  token: 0,
  showToast: (message) => set({ message, token: get().token + 1 }),
  hideToast: () => set({ message: null }),
}));
