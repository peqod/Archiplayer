# Changelog

Notable changes per release. The section for a tag becomes that release's notes on GitHub, so
`scripts/extract-changelog.mjs` refuses to release a version that has no section here.

Format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/); versions follow
[Semantic Versioning](https://semver.org/spec/v2.0.0.html). Releases before 0.4.0 predate this
file; their notes are on the [releases page](https://github.com/peqod/Archiplayer/releases).

## [Unreleased]

### Added

- Saved moments, for shows without a playlist and for playlists without times. While such an
  episode plays, the star in the player (or `F`) saves the current position. Moments are in
  Profile > Songs: you can play them, name them and set their start and end. The scrubber
  shows them, and the previous and next song buttons jump between them.
- When you play a favourite song or an episode from your profile, its show page opens, with
  the playlist open on the song. The link next to the search field goes back to your profile.
- The name of a song in Profile > Songs opens its show page without playing it. A song found in
  search that has no time opens its playlist, instead of a button that does nothing.
- Episodes played from the profile continue where you stopped, the same as on the show page.
- A song that you starred in a playlist without times now also plays from its saved start on
  the show page.

### Changed

- On the show page, the back link is now in the search bar at the top, which always stays
  visible. Before, a floating button covered the play button of the episode under it.

### Fixed

- A favourite stays on its song when WFMU edits the playlist. Before, a song added, moved or
  removed above it gave the star, and your start and end marks, to a different song. If the
  song leaves the playlist, your favourite stays.
- A star set in one place shows everywhere at once. Before, the player and the show page could
  disagree, and the next press then removed the favourite.
- After an episode ends, choosing a song in its playlist plays that song and not the episode
  from the start.
- During a list of favourite songs, choosing another song of the same episode on the show page
  plays that song. Before, it skipped to the next favourite.
- Listening to one favourite song no longer moves the resume position of its episode, or marks
  the episode as completed.
- Playlists with times out of order, or with two songs at one time, name the correct song, and
  the previous button no longer sticks there.
- Playing from the profile starts at once, also for a show that was not opened for a long time.
- Live stations in the profile open their live page, show their name and share a working link.
- The oldest Wake and Bake Podcast episodes play. WFMU keeps them on podcast.wfmu.org.
- A download that was cut off by a crash can be started again.
- Pages with accented characters in the wrong place no longer stop a show from loading.

## [0.6.1] - 2026-11-05

### Fixed

- Older episodes play and download again. WFMU moved its permanent archive to arch.wfmu.org,
  and the app refused that host with the message "not an approved WFMU archive backend".

## [0.6.0] - 2026-11-01

### Added

- A favourite song now stops at its own end. Before, a song with no later timecode in its
  playlist played to the end of the episode. The app gets the song length from
  MusicBrainz and stops a few seconds after it, or at the next timecode if that comes
  first.
- You can set the end of a song yourself. Press the flag button in the player (or `E`)
  at the moment the song ends, or type the end time in the Songs tab of your profile.
  Your mark always wins. Clear it to use the automatic end again.
- When you star a song from a playlist without times while its episode plays, the app saves
  that moment as the start of the song. The favourite then plays from there.
- You can set the start and the end of a favourite song: type them with the range button in
  the Songs tab of your profile, or drag the two handles on the seek bar with the range
  button in the player (or `B`).
- Songs starred from a live stream move to their archived episode when WFMU archives the
  broadcast. The app looks for them at start-up and then plays them from the archive.
- A user manual: [docs/MANUAL.md](https://github.com/peqod/Archiplayer/blob/main/docs/MANUAL.md).

### Fixed

- Favourite songs from playlists without times play again. Without a saved start they play
  from the start of the episode, as before 0.4.0.
- The Profile lists update by themselves when a live favourite moves to the archive.
- Error messages are short and plain. Playback and download problems say what to do (for
  example "Press play to start." or "Could not save the download. Check the folder.")
  instead of showing raw technical text.

## [0.5.1] - 2026-08-28

### Fixed

- WebView's disk cache grew without bound across runs; it is now purged on startup and
  capped, so long-running use no longer eats disk space.
- Episode and playlist ordering now follows the air date the backend sorts by, instead of
  drifting out of sync with what the archive actually returns.
- Connection trouble now reads as a short message ("No connection.") instead of the raw
  network error, and shows as a quiet toast rather than a banner stuck in the page flow.

## [0.5.0] - 2026-08-04

### Added

- The profile page is rebuilt around what you have actually listened to. A band of listening
  totals sits on top, with a calendar of listening intensity (one cell per day, a row per
  year) and a second view that buckets the same time by when the show originally aired, so
  it answers which era of the station you spend your time in.
- Shows, episodes, songs and downloads are now four tabs of one list, each searchable,
  sortable and countable. A show you both favourited and listened to is one row carrying
  both facts rather than the same show in two places.
- Favourite songs are playable. The queue holds either a whole episode or a single song
  inside one, so a list of favourite songs plays end to end, jumping to each song's position
  in its own archive file.
- Any row can be shared or favourited in place, without opening it first.

### Fixed

- Dave Emory episodes from 2019 onward, and every episode of Interpretations, now play and
  download. WFMU keeps those archives on other servers, and Archiplayer used to refuse any
  address outside WFMU's own archive, so those episodes failed with "could not resolve an
  audio URL for this episode".
- An episode whose archive player page is missing now falls back to the older listen link
  before giving up, and an episode that still cannot be resolved says why: which page was
  dead, or which server the audio moved to.
- Both back controls now step backwards on the first press while a queue of songs is
  playing, instead of restarting the current song. They only rewind at the head of the
  queue, where there is nothing behind to step to. Whole-episode playback keeps its restart
  behaviour, since a mis-press there costs an hour.
- The four transport buttons now grey out exactly when there is nowhere to go, rather than
  guessing from whether a playlist happens to be loaded.
- The now-playing line names a queued song from the first frame instead of waiting for its
  playlist to arrive.

## [0.4.5] - 2026-07-31

### Added

- Long show and song titles that do not fit the player scroll past at a steady reading speed
  instead of being cut off.

### Fixed

- Episodes that once played and later stopped loading now recover on their own. WFMU retires
  its 128k mp3s after a few weeks and falls back to a permanent archive file, so a remembered
  address goes dead; playback and downloads now look the address up again and resume where
  they left off.
- System-wide shortcuts no longer capture Ctrl+Alt/AltGr character input on international
  keyboard layouts. Legacy Ctrl+Alt defaults migrate to Ctrl+Shift+F6 through F11, and the
  shortcut picker says which chords cannot be taken system-wide and why.
- Precision seeking now follows how wide the seek bar actually is, so it stays available in
  window shapes where the old viewport breakpoint switched it off.
- Switching away from a live stream fades it out instead of cutting, and pressing play on the
  source already loaded stays an immediate pause/resume rather than a delayed reload.
- The episode list no longer drifts after a window resize: the corrective scroll settles in
  the same frame rather than animating.

## [0.4.1] - 2026-07-27

### Fixed

- Archived WFMU shows now stop at their scheduled broadcast boundary instead of continuing into
  the next show, while allowing a 30-second grace period for closing jingles.
- Audition playback now fades in and out over 1.5 seconds at its boundaries for smoother starts
  and finishes.

## [0.4.0] - 2026-07-27

### Added

- **Keyboard shortcuts**, in the app and system-wide, set under Profile, Keyboard shortcuts.
  Defaults are `Space` play/pause, `J`/`K` seek, `,`/`.` previous/next, `M` mute, `F` favourite,
  `S` share, `R` random show; the system-wide tier repeats seek, mute, favourite, share and
  random on `Ctrl+Alt+`. A binding records the physical key, so it is the same key on every
  layout, and one switch turns the system-wide tier off. Transport is left to the OS media keys
  through `mediaSession`, which a global grab would otherwise starve.
- **Loupe scrubbing.** Press the seek bar to jump to that point; drag and a magnifier opens,
  gearing travel down to a quarter of a bar pixel so the seek resolution matches what the lens
  is showing.
- **A floating back control.** Once the inline "All shows" link scrolls out of view on a show or
  live page, a pill takes over, positioned so its text lands exactly where the link's text was.
- **Scroll-to-top cue.** The nav brand becomes a scroll-to-top control on the same scroll travel
  that hands the back link over to its pill, so the two read as one change of state.

### Fixed

- Playlist parsing no longer leaks page chrome into the library. Script and style bodies are
  stripped before tags, so their JS and CSS cannot survive as words in a title or a track field;
  HTML entities decode `&amp;` last so correctly escaped text is not double-decoded; and a
  plausibility gate drops rows that are document fragments rather than tracks. An episode whose
  every row fails the gate now ends up with no playlist instead of a garbage one. Regression
  fixture added for the playlist that surfaced this.
- The folded volume popover in mini mode no longer disappears the moment the pointer leaves it.
- Play controls now report the player's state rather than the action a click performs, and do so
  identically in the transport, episode rows, track rows and live. Their labels stay
  action-worded, which is what assistive technology should announce.

### Changed

- **Windows is the only distributed platform.** The macOS leg is paused alongside Linux. Both
  still build from source, and CI keeps building macOS on every pull request.
- Release notes now come from this file. CI reads the section matching the tag, and the local
  release gate refuses a tag that has no section.
- The content security policy narrowed from `*.amazonaws.com` to `s3.amazonaws.com`.
- Release tooling forwards native command flags correctly.
