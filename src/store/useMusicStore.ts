import { create } from 'zustand';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Playlist, QuickFilter, RepeatMode, Track } from '../types/music';
import { AudioService } from '../services/audioService';
import { useSettingsStore } from './useSettingsStore';
import {
  CURRENT_TRACK_STORAGE_KEY,
  FAVORITES_STORAGE_KEY,
  HISTORY_STORAGE_KEY,
  PLAYBACK_POSITION_STORAGE_KEY,
  PLAYLISTS_STORAGE_KEY,
  QUEUE_STORAGE_KEY,
  REPEAT_MODE_STORAGE_KEY,
  SHUFFLE_STORAGE_KEY,
  TRACKS_STORAGE_KEY,
} from '../constants/storageKeys';

function persistQueue(queue: Track[]) {
  // Only the ids are written, not the full Track objects — the objects
  // themselves already live in TRACKS_STORAGE_KEY, and re-serializing all
  // of them (title/artist/album/artwork URL...) into a second key on every
  // single queue mutation would mean writing a multi-thousand-entry JSON
  // blob to disk each time a large "play all" queue is touched, rather
  // than a lightweight array of ids resolved back against tracks on restore.
  AsyncStorage.setItem(QUEUE_STORAGE_KEY, JSON.stringify(queue.map((t) => t.id))).catch(
    console.warn
  );
}

/** Fisher-Yates, on a copy. */
function shuffled<T>(items: T[]): T[] {
  const result = [...items];
  for (let i = result.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [result[i], result[j]] = [result[j], result[i]];
  }
  return result;
}

interface MusicStoreState {
  tracks: Track[];
  currentTrack: Track | null;
  queue: Track[];
  /** The queue in its pre-shuffle order, so toggling shuffle off can restore it. */
  originalQueue: Track[];
  favorites: string[];
  playlists: Playlist[];
  recentlyPlayed: Track[];
  repeatMode: RepeatMode;
  isShuffle: boolean;
  searchQuery: string;
  selectedFilter: QuickFilter;
  isLoadingMedia: boolean;

  // Actions
  initStore: () => Promise<void>;
  setTracks: (tracks: Track[]) => void;
  removeTracksInFolder: (folder: string) => void;
  clearHistory: () => void;
  recordPlayed: (track: Track) => void;
  setCurrentTrack: (track: Track | null) => void;
  playTrack: (track: Track, queueList?: Track[]) => Promise<void>;
  playNextTrack: (track: Track) => void;
  addToQueue: (track: Track) => void;
  removeFromQueue: (index: number) => void;
  moveQueueItem: (fromIndex: number, toIndex: number) => void;
  clearQueue: () => void;
  toggleFavorite: (trackId: string) => Promise<void>;
  createPlaylist: (name: string, description?: string) => Promise<Playlist>;
  deletePlaylist: (playlistId: string) => Promise<void>;
  addTrackToPlaylist: (playlistId: string, trackId: string) => Promise<void>;
  removeTrackFromPlaylist: (playlistId: string, trackId: string) => Promise<void>;
  renamePlaylist: (playlistId: string, name: string, description?: string) => Promise<void>;
  reorderPlaylistTracks: (playlistId: string, fromIndex: number, toIndex: number) => Promise<void>;
  toggleShuffle: () => Promise<void>;
  cycleRepeatMode: () => Promise<void>;
  setSearchQuery: (query: string) => void;
  setSelectedFilter: (filter: QuickFilter) => void;
  setLoadingMedia: (loading: boolean) => void;
}

export const useMusicStore = create<MusicStoreState>((set, get) => ({
  // Everything below starts genuinely empty — a first launch must never show
  // fabricated tracks/favorites/playlists/history as if they belonged to the
  // user (see Phase 15's UX audit: this used to seed 5 fake streamed demo
  // tracks plus pre-made playlists/favorites/history, which made a brand new
  // install look pre-populated with someone else's library instead of
  // honestly showing an empty one with a way to scan for real music).
  tracks: [],
  // No track is "current" until the user actually plays one, or a previous
  // session is restored below in initStore.
  currentTrack: null,
  queue: [],
  originalQueue: [],
  favorites: [],
  playlists: [],
  recentlyPlayed: [],
  repeatMode: 'off',
  isShuffle: false,
  searchQuery: '',
  selectedFilter: 'all',
  isLoadingMedia: false,

  initStore: async () => {
    try {
      const [
        favsJson,
        plsJson,
        histJson,
        tracksJson,
        currentTrackJson,
        queueJson,
        repeatModeJson,
        shuffleJson,
        positionJson,
      ] = await Promise.all([
        AsyncStorage.getItem(FAVORITES_STORAGE_KEY),
        AsyncStorage.getItem(PLAYLISTS_STORAGE_KEY),
        AsyncStorage.getItem(HISTORY_STORAGE_KEY),
        AsyncStorage.getItem(TRACKS_STORAGE_KEY),
        AsyncStorage.getItem(CURRENT_TRACK_STORAGE_KEY),
        AsyncStorage.getItem(QUEUE_STORAGE_KEY),
        AsyncStorage.getItem(REPEAT_MODE_STORAGE_KEY),
        AsyncStorage.getItem(SHUFFLE_STORAGE_KEY),
        AsyncStorage.getItem(PLAYBACK_POSITION_STORAGE_KEY),
      ]);

      if (favsJson) {
        set({ favorites: JSON.parse(favsJson) });
      }
      if (plsJson) {
        set({ playlists: JSON.parse(plsJson) });
      }
      if (histJson) {
        set({ recentlyPlayed: JSON.parse(histJson) });
      }
      if (tracksJson) {
        set({ tracks: JSON.parse(tracksJson) });
      }

      // Restore the last playback session — reloads the track into the
      // native player and seeks to where the user left off, but stays
      // paused rather than auto-blasting audio the moment the app opens.
      // Skipped entirely when the user has turned off "Resume playback" in
      // Settings — App.tsx awaits useSettingsStore's own init before this
      // runs, so the persisted value (not just the in-memory default) is
      // already in place here.
      if (currentTrackJson && useSettingsStore.getState().resumeOnStartup) {
        const restoredTrack: Track = JSON.parse(currentTrackJson);
        // The queue was persisted as ids only (see persistQueue) — resolve
        // them back against the tracks just restored above. A ghost id
        // (deleted/moved file since last session) is skipped rather than
        // breaking the whole restore.
        const queueIds: string[] = queueJson ? JSON.parse(queueJson) : [];
        const trackMap = new Map(get().tracks.map((t) => [t.id, t]));
        const resolvedQueue = queueIds
          .map((id) => trackMap.get(id))
          .filter((t): t is Track => !!t);
        const restoredQueue: Track[] = resolvedQueue.length > 0 ? resolvedQueue : [restoredTrack];
        const restoredRepeat: RepeatMode = repeatModeJson ? JSON.parse(repeatModeJson) : 'off';
        const restoredShuffle: boolean = shuffleJson ? JSON.parse(shuffleJson) : false;
        const restoredPosition: number = positionJson ? JSON.parse(positionJson) : 0;

        set({
          currentTrack: restoredTrack,
          queue: restoredQueue,
          originalQueue: restoredQueue,
          repeatMode: restoredRepeat,
          isShuffle: restoredShuffle,
        });

        try {
          await AudioService.loadForRestore(restoredTrack, restoredQueue, restoredPosition);
          await AudioService.setRepeatMode(restoredRepeat);
        } catch (e) {
          console.warn('Failed to restore the previous playback session:', e);
        }
      }
    } catch (e) {
      console.warn('Failed to load persisted music data:', e);
    }
  },

  setTracks: (tracks) => {
    set({ tracks });
    // Persist so a locally-scanned library survives an app restart instead of
    // requiring the user to rescan every time.
    AsyncStorage.setItem(TRACKS_STORAGE_KEY, JSON.stringify(tracks)).catch(console.warn);
  },

  removeTracksInFolder: (folder) => {
    const updated = get().tracks.filter((t) => t.folderPath !== folder);
    set({ tracks: updated });
    AsyncStorage.setItem(TRACKS_STORAGE_KEY, JSON.stringify(updated)).catch(console.warn);
  },

  clearHistory: () => {
    set({ recentlyPlayed: [] });
    AsyncStorage.setItem(HISTORY_STORAGE_KEY, JSON.stringify([])).catch(console.warn);
  },

  recordPlayed: (track) => {
    const { recentlyPlayed } = get();
    if (recentlyPlayed[0]?.id === track.id) {
      return;
    }
    const updated = [track, ...recentlyPlayed.filter((t) => t.id !== track.id)].slice(0, 20);
    set({ recentlyPlayed: updated });
    AsyncStorage.setItem(HISTORY_STORAGE_KEY, JSON.stringify(updated)).catch(console.warn);
  },

  setCurrentTrack: (track) => set({ currentTrack: track }),

  playTrack: async (track, queueList) => {
    const requested = queueList || get().tracks;
    // Jumping to a song from the queue screen passes the live queue back:
    // keep its order, and the pre-shuffle order remembered alongside it.
    const isCurrentQueue = requested === get().queue;
    // With shuffle on, a newly requested list starts on the tapped song and
    // plays the rest in random order.
    const effectiveQueue =
      get().isShuffle && !isCurrentQueue
        ? [track, ...shuffled(requested.filter((t) => t.id !== track.id))]
        : requested;
    set({
      currentTrack: track,
      queue: effectiveQueue,
      originalQueue: isCurrentQueue ? get().originalQueue : requested,
      recentlyPlayed: [track, ...get().recentlyPlayed.filter((t) => t.id !== track.id)].slice(0, 20),
    });

    // Persist history + the session itself (so killing/reopening the app
    // resumes here instead of losing track of what was playing). The queue
    // is stored as ids only — see persistQueue's comment above.
    AsyncStorage.multiSet([
      [HISTORY_STORAGE_KEY, JSON.stringify(get().recentlyPlayed)],
      [CURRENT_TRACK_STORAGE_KEY, JSON.stringify(track)],
      [QUEUE_STORAGE_KEY, JSON.stringify(effectiveQueue.map((t) => t.id))],
      [PLAYBACK_POSITION_STORAGE_KEY, '0'],
    ]).catch(console.warn);

    await AudioService.playTrack(track, effectiveQueue);
  },

  playNextTrack: (track) => {
    const { queue, currentTrack } = get();
    const currentIdx = currentTrack ? queue.findIndex((t) => t.id === currentTrack.id) : 0;
    const insertIdx = currentIdx >= 0 ? currentIdx + 1 : 0;

    // Filter out if already immediately next
    const updated = [...queue];
    updated.splice(insertIdx, 0, track);
    set({ queue: updated });
    persistQueue(updated);
    AudioService.insertTrack(track, insertIdx).catch(console.warn);
  },

  addToQueue: (track) => {
    const { queue } = get();
    const updated = [...queue, track];
    set({ queue: updated });
    persistQueue(updated);
    AudioService.addToQueue(track).catch(console.warn);
  },

  removeFromQueue: (index) => {
    const { queue } = get();
    const updated = queue.filter((_, i) => i !== index);
    set({ queue: updated });
    persistQueue(updated);
    AudioService.removeAt(index).catch(console.warn);
  },

  moveQueueItem: (fromIndex, toIndex) => {
    const { queue } = get();
    if (fromIndex < 0 || fromIndex >= queue.length || toIndex < 0 || toIndex >= queue.length) {
      return;
    }
    const updated = [...queue];
    const [movedItem] = updated.splice(fromIndex, 1);
    updated.splice(toIndex, 0, movedItem);
    set({ queue: updated });
    persistQueue(updated);
    AudioService.moveTrack(fromIndex, toIndex).catch(console.warn);
  },

  clearQueue: () => {
    const { currentTrack } = get();
    const updated = currentTrack ? [currentTrack] : [];
    set({ queue: updated });
    persistQueue(updated);
    AudioService.setUpcomingQueue([]).catch(console.warn);
  },

  toggleFavorite: async (trackId) => {
    const { favorites } = get();
    const isFav = favorites.includes(trackId);
    const updatedFavorites = isFav
      ? favorites.filter((id) => id !== trackId)
      : [...favorites, trackId];

    set({ favorites: updatedFavorites });
    await AsyncStorage.setItem(FAVORITES_STORAGE_KEY, JSON.stringify(updatedFavorites));
  },

  createPlaylist: async (name, description) => {
    const newPlaylist: Playlist = {
      id: `pl-${Date.now()}`,
      name,
      description,
      artwork: 'https://images.unsplash.com/photo-1470225620780-dba8ba36b745?w=600&auto=format&fit=crop&q=80',
      trackIds: [],
      createdAt: Date.now(),
    };

    const updated = [newPlaylist, ...get().playlists];
    set({ playlists: updated });
    await AsyncStorage.setItem(PLAYLISTS_STORAGE_KEY, JSON.stringify(updated));
    return newPlaylist;
  },

  deletePlaylist: async (playlistId) => {
    const updated = get().playlists.filter((p) => p.id !== playlistId);
    set({ playlists: updated });
    await AsyncStorage.setItem(PLAYLISTS_STORAGE_KEY, JSON.stringify(updated));
  },

  addTrackToPlaylist: async (playlistId, trackId) => {
    const updated = get().playlists.map((pl) => {
      if (pl.id === playlistId && !pl.trackIds.includes(trackId)) {
        return { ...pl, trackIds: [...pl.trackIds, trackId] };
      }
      return pl;
    });
    set({ playlists: updated });
    await AsyncStorage.setItem(PLAYLISTS_STORAGE_KEY, JSON.stringify(updated));
  },

  removeTrackFromPlaylist: async (playlistId, trackId) => {
    const updated = get().playlists.map((pl) => {
      if (pl.id === playlistId) {
        return { ...pl, trackIds: pl.trackIds.filter((id) => id !== trackId) };
      }
      return pl;
    });
    set({ playlists: updated });
    await AsyncStorage.setItem(PLAYLISTS_STORAGE_KEY, JSON.stringify(updated));
  },

  renamePlaylist: async (playlistId, name, description) => {
    const updated = get().playlists.map((pl) =>
      pl.id === playlistId ? { ...pl, name, description } : pl
    );
    set({ playlists: updated });
    await AsyncStorage.setItem(PLAYLISTS_STORAGE_KEY, JSON.stringify(updated));
  },

  reorderPlaylistTracks: async (playlistId, fromIndex, toIndex) => {
    const updated = get().playlists.map((pl) => {
      if (pl.id !== playlistId) {
        return pl;
      }
      if (
        fromIndex < 0 ||
        fromIndex >= pl.trackIds.length ||
        toIndex < 0 ||
        toIndex >= pl.trackIds.length
      ) {
        return pl;
      }
      const trackIds = [...pl.trackIds];
      const [moved] = trackIds.splice(fromIndex, 1);
      trackIds.splice(toIndex, 0, moved);
      return { ...pl, trackIds };
    });
    set({ playlists: updated });
    await AsyncStorage.setItem(PLAYLISTS_STORAGE_KEY, JSON.stringify(updated));
  },

  toggleShuffle: async () => {
    const { isShuffle, queue, originalQueue, currentTrack } = get();
    const newShuffle = !isShuffle;
    set({ isShuffle: newShuffle });
    AsyncStorage.setItem(SHUFFLE_STORAGE_KEY, JSON.stringify(newShuffle)).catch(console.warn);

    if (!currentTrack) {
      return;
    }
    const currentIdx = queue.findIndex((t) => t.id === currentTrack.id);
    if (currentIdx < 0) {
      return;
    }

    if (newShuffle) {
      // Shuffle everything still ahead of the currently playing track,
      // leaving what's already played untouched.
      const upcoming = shuffled(queue.slice(currentIdx + 1));
      const updatedQueue = [...queue.slice(0, currentIdx + 1), ...upcoming];
      set({ queue: updatedQueue });
      persistQueue(updatedQueue);
      await AudioService.setUpcomingQueue(upcoming);
    } else {
      // Restore the pre-shuffle order for whatever's left to play.
      const remainingIds = new Set(queue.slice(currentIdx + 1).map((t) => t.id));
      const restored = originalQueue.filter(
        (t) => remainingIds.has(t.id) && t.id !== currentTrack.id
      );
      const updatedQueue = [...queue.slice(0, currentIdx + 1), ...restored];
      set({ queue: updatedQueue });
      persistQueue(updatedQueue);
      await AudioService.setUpcomingQueue(restored);
    }
  },

  cycleRepeatMode: async () => {
    const current = get().repeatMode;
    let next: RepeatMode = 'off';
    if (current === 'off') {
      next = 'queue';
    } else if (current === 'queue') {
      next = 'track';
    } else if (current === 'track') {
      next = 'off';
    }

    set({ repeatMode: next });
    AsyncStorage.setItem(REPEAT_MODE_STORAGE_KEY, JSON.stringify(next)).catch(console.warn);
    await AudioService.setRepeatMode(next);
  },

  setSearchQuery: (query) => set({ searchQuery: query }),

  setSelectedFilter: (filter) => set({ selectedFilter: filter }),

  setLoadingMedia: (loading) => set({ isLoadingMedia: loading }),
}));
