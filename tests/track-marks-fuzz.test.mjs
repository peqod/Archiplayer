// Random playlists, messy the way DJs leave them, against rules that must always hold.
import assert from "node:assert/strict";
import {
  applyToTracks,
  isOwnRow,
  nextMarkSec,
  prevMarkSec,
  resumePosition,
  trackIndexAt,
  trackMarkSeconds,
} from "../src/lib/track-playback.ts";
import { rng, seeds } from "./support/rng.mjs";

function playlist({ below, chance, pick }) {
  let at = 0;
  return Array.from({ length: below(12) }, (_, id) => {
    at += pick([0, 90, 180, 200]);
    const own = chance(15);
    return {
      id: id + 1,
      episode_id: 1,
      favourite: own || chance(20),
      start_sec: chance(20) ? null : chance(10) ? below(3000) : at,
      manual_start_sec: chance(15) ? below(3000) : null,
      manual_end_sec: null,
      source_id: own ? `user:moment-${id}` : null,
    };
  });
}

const round = seeds(20_000);
for (const seed of round) {
  const random = rng(seed);
  const { below, chance, pick } = random;
  const tracks = playlist(random);
  const now = below(3200) + pick([0, 0.25, 0.75]);
  const where = `seed ${seed} at ${now}`;

  const songs = tracks.filter((t) => t.start_sec !== null && !isOwnRow(t));
  const index = trackIndexAt(tracks, now);
  if (index < 0) assert.ok(songs.every((t) => t.start_sec > now), where);
  else {
    const on = tracks[index];
    assert.ok(!isOwnRow(on) && on.start_sec <= now + 0.5, where);
    assert.ok(!songs.some((t) => t.start_sec > on.start_sec && t.start_sec <= now), where);
  }

  // Next strictly advances and visits every mark; previous strictly retreats to the first.
  const marks = trackMarkSeconds(tracks, 0, 4000);
  const visited = [];
  for (let t = -1, next; (next = nextMarkSec(tracks, t)) !== null; t = next) {
    assert.ok(next > t && visited.length <= marks.length, where);
    visited.push(next);
  }
  assert.deepEqual(visited, marks, where);
  const reached = [];
  for (let t = 4000, press = 0; press <= marks.length; press++) {
    const back = prevMarkSec(tracks, t);
    assert.ok(back <= t, where);
    if (back !== t) reached.push(back);
    t = back;
  }
  // With no mark at all, back is the start of the show.
  assert.deepEqual(reached.reverse(), marks.length ? marks : [0], where);

  // A change touches its own row only, and applying it twice is applying it once.
  const id = below(14);
  const event = pick([
    { type: "favourite", kind: "track", refId: String(id), favourite: chance(50) },
    { type: "favourite", kind: "episode", refId: String(id), favourite: true },
    { type: "marks", trackId: id, startSec: pick([null, 5]) },
    { type: "marks", trackId: id, endSec: pick([null, 50]) },
    { type: "moment", track: { id, episode_id: pick([1, 2]), source_id: "user:moment-1", start_sec: 1, favourite: true } },
  ]);
  const before = structuredClone(tracks);
  const after = applyToTracks(tracks, 1, event);
  assert.deepEqual(tracks, before, `${where}: the input was changed`);
  assert.deepEqual(applyToTracks(after, 1, event), after, where);
  for (const row of tracks) {
    if (row.id === id) continue;
    assert.ok(after.includes(row), `${where}: ${event.type} touched row ${row.id}`);
  }
  if (event.type === "favourite" && event.kind === "track") {
    const row = after.find((t) => t.id === id);
    if (row) assert.equal(row.favourite, event.favourite, where);
    else assert.ok(!tracks.some((t) => t.id === id && !isOwnRow(t)), where);
  }

  const resume = resumePosition({ completed: chance(30), resume_sec: pick([null, 0, 5, 6, 900]) });
  assert.ok(resume === null || resume > 5, where);
}
process.stdout.write(`ok - ${round.length} random playlists keep marks, songs and changes consistent\n`);
