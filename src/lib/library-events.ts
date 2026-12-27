import { api, type PlaylistPayload, type Track } from "./api";
import { applyToTracks } from "./track-playback.ts";

/**
 * One change to the listener's library. The same song or episode can be on screen in the
 * player bar, on its show page and in the profile at once, each with its own copy. A star
 * is a toggle, so a copy that missed a change shows the wrong state and the next press
 * undoes what the listener wanted. Every change is announced here and every copy follows.
 */
export type LibraryChange =
  | { type: "favourite"; kind: FavouriteKind; refId: string; favourite: boolean }
  /** A side that is absent did not change; null cleared it. */
  | { type: "marks"; trackId: number; startSec?: number | null; endSec?: number | null }
  /** A saved moment is new, or has a new name. */
  | { type: "moment"; track: Track };

export type FavouriteKind = "show" | "episode" | "track";

const listeners = new Set<(change: LibraryChange) => void>();

/** Returns the unsubscribe function, so `onMount(() => onLibraryChange(...))` works. */
export function onLibraryChange(listener: (change: LibraryChange) => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

function announce(change: LibraryChange): void {
  for (const listener of [...listeners]) listener(change);
}

let lastWrite: Promise<unknown> = Promise.resolve();

/**
 * Save a change and announce it, one change at a time. Two quick presses of one star are
 * two requests, and the answer to the first must not land after the second's.
 */
export function change<T>(write: () => Promise<T>, toChange: (saved: T) => LibraryChange): Promise<T> {
  const run = lastWrite.then(async () => {
    const saved = await write();
    announce(toChange(saved));
    return saved;
  });
  lastWrite = run.catch(() => {});
  return run;
}

export function toggleFavourite(kind: FavouriteKind, refId: string): Promise<boolean> {
  return change(
    () => api.toggleFavourite(kind, refId),
    (favourite) => ({ type: "favourite", kind, refId, favourite }),
  );
}

/**
 * An episode's playlist. A first visit reads it from the network, and whatever the
 * listener changes in the meantime is applied to the answer.
 */
export async function loadPlaylist(episodeId: number, refresh = false): Promise<PlaylistPayload> {
  const missed: LibraryChange[] = [];
  const stop = onLibraryChange((event) => missed.push(event));
  try {
    const playlist = await api.getPlaylist(episodeId, refresh);
    const tracks = missed.reduce(
      (rows, event) => applyToTracks(rows, episodeId, event),
      playlist.tracks,
    );
    return { ...playlist, tracks };
  } finally {
    stop();
  }
}
