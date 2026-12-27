// Drives the real player with random input against a fake audio element and a fake
// backend, on a virtual clock, and checks what must hold whatever the listener does.
import assert from "node:assert/strict";
import { loadPlayer } from "./support/load-player.mjs";
import { rng, seeds } from "./support/rng.mjs";

// -- Virtual browser ---------------------------------------------------------

let clock = 0;
let timers = [];
let timerId = 0;
const at = (fn, ms, every) => {
  timers.push({ id: ++timerId, due: clock + (ms ?? 0), fn, every });
  return timerId;
};
const clear = (id) => (timers = timers.filter((t) => t.id !== id));
globalThis.setTimeout = (fn, ms) => at(fn, ms);
globalThis.setInterval = (fn, ms) => at(fn, ms, ms);
globalThis.clearTimeout = globalThis.clearInterval = clear;
globalThis.requestAnimationFrame = (fn) => at(() => fn(clock), 16);
globalThis.cancelAnimationFrame = clear;
globalThis.performance.now = () => clock;
globalThis.localStorage = { getItem: () => null, setItem() {} };
globalThis.window ??= globalThis;
console.warn = () => {};

function runTimers() {
  for (const timer of timers.filter((t) => t.due <= clock)) {
    if (!timers.includes(timer)) continue;
    if (timer.every) timer.due = clock + timer.every;
    else clear(timer.id);
    timer.fn();
  }
}

class FakeAudio extends EventTarget {
  #src = "";
  currentTime = 0;
  duration = NaN;
  paused = true;
  volume = 1;
  error = null;
  get src() {
    return this.#src;
  }
  set src(url) {
    this.#src = url;
    this.currentTime = 0;
    this.duration = NaN;
    this.paused = true;
    this.loaded = false;
  }
  removeAttribute() {
    this.#src = "";
  }
  load() {}
  emit(type) {
    this.dispatchEvent(new Event(type));
  }
  async play() {
    if (!this.#src) throw new DOMException("no source", "NotSupportedError");
    const url = this.#src;
    this.paused = false;
    this.emit("play");
    await world.delay();
    if (url !== this.#src || this.paused) throw new DOMException("interrupted", "AbortError");
    if (!this.loaded) {
      this.loaded = true;
      this.duration = url.startsWith("live") ? Infinity : world.episode(Number(url.split("/")[1])).media;
      this.emit("durationchange");
      this.emit("loadedmetadata");
    }
  }
  pause() {
    if (this.paused) return;
    this.paused = true;
    this.emit("pause");
  }
  advance(sec) {
    if (this.paused || !this.loaded) return;
    this.currentTime = Math.min(this.currentTime + sec, this.duration);
    this.emit("timeupdate");
    if (this.currentTime >= this.duration && !this.paused) {
      this.paused = true;
      this.emit("pause");
      this.emit("ended");
    }
  }
}

// -- Fake backend ------------------------------------------------------------

class World {
  constructor(random) {
    this.random = random;
    this.pending = [];
    this.listens = [];
    this.favourites = new Set();
    this.offline = false;
    this.episodes = [1, 2, 3, 4].map((id) => this.makeEpisode(id));
  }
  makeEpisode(id) {
    const { below, chance, pick } = this.random;
    const kind = pick(["timed", "timed", "untimed", "none"]);
    const media = 1200 + below(2400);
    const tracks = kind === "none" ? [] : Array.from({ length: 2 + below(6) }, (_, seq) => ({
      id: id * 100 + seq,
      episode_id: id,
      seq,
      artist: `Artist ${id}-${seq}`,
      title: `Song ${seq}`,
      start_sec: kind === "timed" ? (chance(8) ? null : seq * 150 + below(150)) : null,
      source_id: null,
      favourite: false,
      manual_start_sec: null,
      manual_end_sec: null,
      length_sec: chance(30) ? 60 + below(200) : null,
    }));
    if (kind === "timed" && chance(25)) tracks[tracks.length - 1].start_sec = tracks[0].start_sec;
    return { id, kind, media, offset: pick([0, 30, 200]), tracks, nextOwn: id * 100 + 50 };
  }
  episode(id) {
    return this.episodes.find((e) => e.id === id);
  }
  track(id) {
    return this.episodes.flatMap((e) => e.tracks).find((t) => t.id === id);
  }
  record(e) {
    return {
      id: e.id, show_id: "FZ", has_audio: true, favourite: false, completed: false,
      resume_sec: null, duration_sec: null, broadcast_duration_sec: null,
    };
  }
  delay() {
    return new Promise((resolve) => this.pending.push(resolve));
  }
  async invoke(command, args) {
    // The backend answers from the state at call time, like a locked database.
    const answer = this.answer(command, args);
    await this.delay();
    if (answer instanceof Error) throw String(answer.message);
    return answer;
  }
  answer(command, a) {
    if (this.offline && ["resolve_audio", "get_playlist", "lookup_track_length"].includes(command)) {
      return new Error("request failed: dns error");
    }
    const t = a?.trackId !== undefined ? this.track(a.trackId) : null;
    switch (command) {
      case "resolve_audio":
        return { url: `ep/${a.episodeId}`, local: false, offset_sec: this.episode(a.episodeId).offset };
      case "get_playlist":
        return { tracks: structuredClone(this.episode(a.episodeId).tracks), broadcast_duration_sec: null };
      case "lookup_track_length":
        return t && this.random.chance(50) ? (t.length_sec = 60 + this.random.below(200)) : null;
      case "toggle_favourite": {
        const id = Number(a.refId);
        const row = this.track(id);
        if (!row) return false;
        row.favourite = !row.favourite;
        if (!row.favourite && row.source_id) {
          const e = this.episode(row.episode_id);
          e.tracks = e.tracks.filter((x) => x.id !== id);
        }
        return row.favourite;
      }
      case "set_track_start":
        if (t) t.manual_start_sec = a.startSec;
        return null;
      case "set_track_end":
        if (t) t.manual_end_sec = a.endSec;
        return null;
      case "set_track_range":
        if (t) Object.assign(t, { manual_start_sec: a.startSec, manual_end_sec: a.endSec });
        return null;
      case "save_moment": {
        const e = this.episode(a.episodeId);
        const row = {
          id: e.nextOwn++, episode_id: e.id, seq: 1_000_000, artist: null, title: null,
          start_sec: a.startSec, source_id: `user:moment-${a.startSec}`, favourite: true,
          manual_start_sec: null, manual_end_sec: null, length_sec: null,
        };
        e.tracks.push(row);
        return structuredClone(row);
      }
      case "record_listen":
        this.listens.push(a);
        return null;
      case "get_live_status":
        return new Error("the station has no current status yet");
      default:
        throw new Error(`unexpected command ${command}`);
    }
  }
  /** Let every request answer, in a random order. */
  async settle() {
    for (let quiet = 0; quiet < 3; ) {
      await new Promise((resolve) => setImmediate(resolve));
      if (!this.pending.length) {
        quiet++;
        continue;
      }
      quiet = 0;
      this.pending.splice(this.random.below(this.pending.length), 1)[0]();
    }
  }
}

let world;
globalThis.__invoke = (command, args) => world.invoke(command, args);
const { player, songQueueFrom, toggleFavourite } = await loadPlayer();
const audio = new FakeAudio();
player.attach(audio);
const rejections = [];
process.on("unhandledRejection", (e) => rejections.push(e));

// -- One session -------------------------------------------------------------

const LIVE = { id: "drummer", name: "Live", tagline: "", url: "live/1", status_source: { kind: "homepage" } };

async function session(seed) {
  const random = rng(seed);
  const { below, chance, pick } = random;
  player.stop();
  timers = [];
  world = new World(random);
  player.setShuffle(false);
  player.setRepeat(false);
  const log = [];

  const songRows = () =>
    world.episodes.flatMap((e) =>
      e.tracks.filter((t) => t.favourite || chance(40)).map((t) => ({
        id: t.id, episode: world.record(e), showName: "Fuzz", artist: t.artist, title: t.title,
        startSec: t.start_sec, manualStartSec: t.manual_start_sec, manualEndSec: t.manual_end_sec,
        lengthSec: t.length_sec,
      })),
    );
  const ops = {
    playSongs() {
      const rows = songRows();
      if (rows.length) void player.playQueue(songQueueFrom(rows, pick(rows).id));
    },
    playEpisodes() {
      const items = world.episodes.map((e) => ({ episode: world.record(e), showName: "Fuzz" }));
      void player.playQueue(items, below(items.length), chance(30) ? below(900) : null);
    },
    playLive: () => void player.playLive(LIVE),
    toggle: () => player.toggle(),
    seek: () => player.seek(below(Math.max(1, Math.floor(player.duration || 1)))),
    skip: () => player.skip(pick([-15, 15])),
    nextTrack: () => player.nextTrack(),
    prevTrack: () => player.prevTrack(),
    nextEpisode: () => void player.nextEpisode(),
    prevEpisode: () => void player.prevEpisode(),
    shuffle: () => player.setShuffle(!player.shuffle),
    repeat: () => player.setRepeat(!player.repeat),
    mute: () => player.toggleMute(),
    star() {
      const track = player.tracks[player.currentTrackIndex] ?? pick(player.tracks.length ? player.tracks : [null]);
      if (track) void player.toggleSongFavourite({ ...track });
    },
    starElsewhere: () => {
      // Only what some page can show: a moment exists for the listener once it is saved.
      const rows = world.episodes
        .flatMap((e) => e.tracks)
        .filter((t) => !t.source_id || player.tracks.some((shown) => shown.id === t.id));
      if (rows.length) void toggleFavourite("track", String(pick(rows).id));
    },
    moment: () => void player.saveMoment(),
    markEnd: () => void player.markSongEnd(),
    range() {
      const song = player.current?.song;
      const start = below(600);
      if (song) void player.setSongRange(song.id, chance(30) ? null : start, chance(30) ? null : start + 10 + below(200));
    },
    network: () => (world.offline = chance(25)),
    stop: () => player.stop(),
  };
  const names = Object.keys(ops);
  const weighted = [...names, "playSongs", "playSongs", "playEpisodes", "nextTrack", "prevTrack", "seek", "star", "moment"];

  const check = async (what) => {
    // Leaving a live stream fades it out first, which takes real time.
    if (player.loading) {
      clock += 2000;
      runTimers();
      await world.settle();
    }
    // A media element reports a new position a moment after a seek.
    audio.advance(0.01);
    await world.settle();
    const fail = (message) => assert.fail(`seed ${seed} after ${log.slice(-6).join(", ")}: ${message} (${what})`);
    if (rejections.length) fail(`unhandled rejection: ${rejections[0]}`);
    const n = player.queue.length;
    if (player.queueIndex < -1 || player.queueIndex >= n) fail(`index ${player.queueIndex} of ${n}`);
    if (!(audio.volume >= 0 && audio.volume <= 1)) fail(`volume ${audio.volume}`);
    if (player.loading) fail("still loading with nothing pending");
    if (player.playing === audio.paused) fail(`playing=${player.playing} but paused=${audio.paused}`);
    const index = player.currentTrackIndex;
    if (index >= player.tracks.length) fail("current song outside the playlist");
    const song = player.current?.song;
    const episodeId = player.current?.episode.id;

    // Every copy of a star agrees with the library, or the next press does the opposite.
    for (const t of player.tracks) {
      const stored = world.track(t.id);
      if (!stored) fail(`song ${t.id} is gone from the library but still listed`);
      if (stored.favourite !== t.favourite) fail(`star of ${t.id} shows ${t.favourite}`);
      if (stored.manual_start_sec !== t.manual_start_sec || stored.manual_end_sec !== t.manual_end_sec)
        fail(`marks of ${t.id} are out of date`);
    }
    const timed = player.tracks.some((t) => t.start_sec !== null && !t.source_id);
    if (player.canSaveMoment && (player.live || song || timed)) fail("offers a moment where songs have names");
    if (song && index >= 0 && player.showTime >= song.startSec && player.tracks.some((t) => t.id === song.id)) {
      if (player.tracks[index].id !== song.id) fail(`names song ${player.tracks[index].id}, plays ${song.id}`);
    }
    if (!song && index >= 0 && !player.live) {
      const row = player.tracks[index];
      if (row.source_id) fail("names a saved moment as the song that is on");
      const later = player.tracks.find(
        (t) => !t.source_id && t.start_sec !== null && t.start_sec > row.start_sec && t.start_sec <= player.showTime,
      );
      if (later) fail(`names song ${row.id} although ${later.id} has started`);
    }
    // A finished song hands over: the playhead never sits past its end while it plays.
    const end = player.songEndInfo?.endSec;
    if (song && player.playing && end != null && player.showTime > end + 0.01) fail(`plays past the song end ${end}`);
    // One song is not progress through its episode.
    for (const l of world.listens.splice(0)) {
      if (l.completed && l.position === null) fail("a single song completed an episode");
    }
    if (episodeId && player.queue.some((q) => !!q.song !== !!song)) fail("queue mixes songs and episodes");
  };

  for (let step = 0; step < 45; step++) {
    const name = pick(weighted);
    log.push(name);
    ops[name]();
    // Sometimes the next press comes before the last one was answered.
    if (chance(70)) {
      await world.settle();
      if (chance(80)) {
        for (let i = below(6); i > 0; i--) {
          const step = pick([0.25, 0.25, 4, 30]);
          clock += step * 1000;
          runTimers();
          audio.advance(step);
          await world.settle();
        }
        await check(name);
      }
    }
  }
  await world.settle();
  clock += 2000;
  runTimers();
  await world.settle();
  await check("end");

  // Going back always gets somewhere: enough presses reach the start of the episode.
  world.offline = false;
  const timedEpisode = world.episodes.find((e) => e.tracks.some((t) => t.start_sec !== null));
  if (timedEpisode) {
    player.setShuffle(false);
    player.setRepeat(false);
    const from = Math.min(1100, timedEpisode.media - timedEpisode.offset - 5);
    void player.playEpisode(world.record(timedEpisode), "Fuzz", timedEpisode.offset + from);
    await world.settle();
    clock += 2000;
    runTimers();
    await world.settle();
    audio.advance(0.25);
    for (let press = 0; press < timedEpisode.tracks.length + 3; press++) player.prevTrack();
    const marks = player.tracks
      .map((t) => (t.source_id ? (t.manual_start_sec ?? t.start_sec) : (t.start_sec ?? t.manual_start_sec)))
      .filter((sec) => sec !== null && sec <= from);
    const first = marks.length ? Math.min(...marks) : 0;
    assert.ok(
      Math.abs(player.showTime - first) < 1,
      `seed ${seed}: previous got stuck at ${player.showTime}, the first mark is at ${first}`,
    );

    // A song chosen after the episode has ended plays, and not the episode from its start.
    player.seek(player.duration - 1);
    audio.advance(2);
    await world.settle();
    assert.equal(audio.paused, true, `seed ${seed}: the episode did not end`);
    const song = player.tracks.find(
      (t) => t.start_sec !== null && !t.source_id && t.start_sec + timedEpisode.offset < player.duration - 5,
    );
    if (!song) return;
    player.seekToTrack({ ...song, manual_start_sec: null });
    await world.settle();
    assert.equal(audio.paused, false, `seed ${seed}: the chosen song did not start`);
    assert.equal(player.showTime, song.start_sec, `seed ${seed}: the chosen song did not play`);
  }
}

const round = seeds(150);
for (const seed of round) await session(seed);
process.stdout.write(`ok - ${round.length} random listening sessions keep the player consistent\n`);
process.exit(0);
