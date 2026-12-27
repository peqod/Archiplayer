import type { Track } from "./api";
import type { LibraryChange } from "./library-events";

/**
 * A row the listener added rather than WFMU: a saved moment, or a favourite whose song
 * left the playlist. It is no part of the playlist, so it never decides which song is on
 * or where a song ends.
 */
export function isOwnRow(track: { source_id?: string | null }): boolean {
  return track.source_id?.startsWith("user:") ?? false;
}

/** What to call a song. Only an unnamed moment has neither an artist nor a title. */
export function songLabel(
  song: { artist: string | null; title: string | null },
  separator: string,
): string {
  if (song.artist === null && song.title === null) return "Saved moment";
  return `${song.artist ?? "?"}${separator}${song.title ?? "?"}`;
}

/**
 * Audio position to resume an episode at, or null to start it fresh: a finished episode
 * starts over, and so does one that was barely begun.
 */
export function resumePosition(episode: {
  completed: boolean;
  resume_sec: number | null;
}): number | null {
  const at = episode.resume_sec;
  return !episode.completed && at !== null && at > 5 ? at : null;
}

/**
 * A favourite song plays when its episode has audio. Without a timecode or a start of the
 * listener's own it starts at the top of the episode (see `effectiveStart`).
 */
export function canPlayFavouriteSong(episodeHasAudio: boolean): boolean {
  return episodeHasAudio;
}

/**
 * Show-relative second a favourite song starts at: the listener's own start, else the
 * playlist timecode, else 0 (the episode start). `known` is false only for that last
 * fallback, which says nothing about where the song really is.
 */
export function effectiveStart(
  startSec: number | null | undefined,
  manualStartSec: number | null | undefined,
): { sec: number; known: boolean; manual: boolean } {
  if (manualStartSec != null && manualStartSec >= 0) {
    return { sec: manualStartSec, known: true, manual: true };
  }
  if (startSec != null) return { sec: startSec, known: true, manual: false };
  return { sec: 0, known: false, manual: false };
}

/**
 * Show-relative second at which a queued song ends: the next timecoded playlist entry
 * strictly after it. Null means "run to the end of the episode", which covers both the
 * last timecoded song and a playlist that has not loaded yet.
 *
 * Matched on `start_sec` rather than on position in the list, so a playlist whose `seq`
 * and timecodes disagree still yields a boundary ahead of the song rather than behind it.
 */
export function segmentEndSec(
  tracks: { start_sec: number | null }[],
  startSec: number,
): number | null {
  let end: number | null = null;
  for (const track of tracks) {
    const at = track.start_sec;
    if (at === null || at <= startSec) continue;
    if (end === null || at < end) end = at;
  }
  return end;
}

interface TimedRow {
  start_sec: number | null;
  manual_start_sec?: number | null;
  source_id?: string | null;
}

/** A seek can land a hair before its target; this much early still counts as there. */
const CLOCK_SLACK_SEC = 0.5;

/**
 * The song that is on at `showTime`: the latest playlist timecode reached, whatever order
 * the rows are in. DJs do enter rows out of order, and give two songs one time (the last
 * of those wins). -1 before the first timecode and in a playlist without times.
 */
export function trackIndexAt(tracks: TimedRow[], showTime: number): number {
  let found = -1;
  let foundAt = -Infinity;
  tracks.forEach((track, index) => {
    const at = track.start_sec;
    if (at === null || isOwnRow(track) || at > showTime + CLOCK_SLACK_SEC) return;
    if (at >= foundAt) {
      found = index;
      foundAt = at;
    }
  });
  return found;
}

/**
 * Where a row sits in the show, for the scrubber marks and the previous and next buttons:
 * the timecode, else the listener's own start. On the listener's own rows their start wins.
 */
function markSec(track: TimedRow): number | null {
  const manual = track.manual_start_sec ?? null;
  return isOwnRow(track) ? (manual ?? track.start_sec) : (track.start_sec ?? manual);
}

/** The next mark after `showTime`, or null when there is none. */
export function nextMarkSec(tracks: TimedRow[], showTime: number): number | null {
  let next: number | null = null;
  for (const track of tracks) {
    const at = markSec(track);
    if (at === null || at <= showTime + CLOCK_SLACK_SEC) continue;
    if (next === null || at < next) next = at;
  }
  return next;
}

/** Going back restarts a song that has played for longer than this. */
const RESTART_AFTER_SEC = 3;

/**
 * Where "previous" goes from `showTime`: the start of what is on, or the mark before it
 * when that start was only just passed. 0 when there is no mark behind.
 */
export function prevMarkSec(tracks: TimedRow[], showTime: number): number {
  const behind = tracks
    .map(markSec)
    .filter((at): at is number => at !== null && at <= showTime + CLOCK_SLACK_SEC);
  if (!behind.length) return 0;
  const current = Math.max(...behind);
  if (showTime - current > RESTART_AFTER_SEC) return current;
  const before = behind.filter((at) => at < current);
  return before.length ? Math.max(...before) : current;
}

/**
 * `tracks` of episode `episodeId` after a library change. Returns the same array when the
 * change is about something else, so a caller can tell whether to redraw.
 */
export function applyToTracks(
  tracks: Track[],
  episodeId: number,
  change: LibraryChange,
): Track[] {
  if (change.type === "moment") {
    if (change.track.episode_id !== episodeId) return tracks;
    // Saved now, or named just now.
    return tracks.some((t) => t.id === change.track.id)
      ? tracks.map((t) => (t.id === change.track.id ? change.track : t))
      : [...tracks, change.track];
  }
  if (change.type === "favourite" && change.kind !== "track") return tracks;
  const id = change.type === "favourite" ? Number(change.refId) : change.trackId;
  const row = tracks.find((t) => t.id === id);
  if (!row) return tracks;
  // The star is all that holds one of the listener's own rows in place.
  if (change.type === "favourite" && !change.favourite && isOwnRow(row)) {
    return tracks.filter((t) => t.id !== id);
  }
  const next: Track =
    change.type === "favourite"
      ? { ...row, favourite: change.favourite }
      : {
          ...row,
          ...(change.startSec !== undefined ? { manual_start_sec: change.startSec } : {}),
          ...(change.endSec !== undefined ? { manual_end_sec: change.endSec } : {}),
        };
  return tracks.map((t) => (t.id === id ? next : t));
}

/** Slack after a looked-up length, for a slow fade-in or a DJ's late cue. */
export const SONG_LENGTH_GRACE_SEC = 5;

/** A manual end closer than this to the start is a misclick, not a song. */
export const MIN_SONG_SEC = 10;

export type SongEndSource = "manual" | "length" | "next" | "episode";

/**
 * Show-relative second a queued song stops at, and why. Order:
 * 1. the listener's own mark, when it lies after the start;
 * 2. the earlier of the next timecode and `start + length + grace`, so a song followed by
 *    DJ talk stops when the record does;
 * 3. whichever of those two exists;
 * 4. null: the episode's own end.
 *
 * With `startKnown` false the start is only the 0:00 fallback, so neither the next
 * timecode nor the length says anything about this song: only the listener's own mark
 * or the episode end apply.
 */
export function songEnd(
  tracks: { start_sec: number | null }[],
  startSec: number,
  manualEndSec: number | null | undefined,
  lengthSec: number | null | undefined,
  startKnown = true,
): { endSec: number | null; source: SongEndSource } {
  if (manualEndSec != null && manualEndSec >= startSec + MIN_SONG_SEC) {
    return { endSec: manualEndSec, source: "manual" };
  }
  if (!startKnown) return { endSec: null, source: "episode" };
  const next = segmentEndSec(tracks, startSec);
  const byLength =
    lengthSec != null && lengthSec > 0 ? startSec + lengthSec + SONG_LENGTH_GRACE_SEC : null;
  if (next !== null && (byLength === null || next <= byLength)) {
    return { endSec: next, source: "next" };
  }
  if (byLength !== null) return { endSec: byLength, source: "length" };
  return { endSec: null, source: "episode" };
}

/**
 * "m:ss" or "h:mm:ss" (what `fmtTime` writes) to seconds. Null for anything else, so a
 * typo is reported instead of saved as a wrong end.
 */
export function parseClock(text: string): number | null {
  const parts = text.trim().split(":");
  if (parts.length < 2 || parts.length > 3) return null;
  if (!parts.every((p) => /^\d+$/.test(p))) return null;
  const nums = parts.map(Number);
  // Every field after the first is a 0-59 count.
  if (nums.slice(1).some((n) => n > 59)) return null;
  return nums.reduce((total, n) => total * 60 + n, 0);
}

/**
 * Audio-time seconds of the rows that have a place in the show, deduped, sorted, and
 * clamped to the episode. Those places are show-relative, so the audio position is
 * `start + offset`, the same translation playback seeking uses. Empty when no row has
 * one or the duration is not known yet.
 */
export function trackMarkSeconds(
  tracks: TimedRow[],
  offset: number,
  duration: number,
): number[] {
  if (!Number.isFinite(duration) || duration <= 0) return [];
  const seen = new Set<number>();
  for (const track of tracks) {
    const mark = markSec(track);
    if (mark === null) continue;
    const at = mark + offset;
    if (at < 0 || at > duration) continue;
    seen.add(at);
  }
  return [...seen].sort((a, b) => a - b);
}
