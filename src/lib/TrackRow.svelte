<script lang="ts">
  import { fmtTime, type Track } from "$lib/api";
  import Icon from "$lib/Icon.svelte";
  import { playGlyph } from "$lib/play-icon";
  import { effectiveStart, isOwnRow, songLabel } from "$lib/track-playback";

  let {
    track,
    current = false,
    playing = false,
    playable = true,
    timeLabel = null,
    onplay,
    onfavourite,
    onshare,
  }: {
    track: Track;
    current?: boolean;
    playing?: boolean;
    playable?: boolean;
    timeLabel?: string | null;
    onplay?: () => void;
    onfavourite: () => void;
    onshare?: () => void;
  } = $props();

  // The listener's own start counts too, so a song starred in a playlist without times
  // plays from there.
  const start = $derived(effectiveStart(track.start_sec, track.manual_start_sec));
  const exactPlaybackAvailable = $derived(playable && start.known);
  const unnamed = $derived(isOwnRow(track) && track.artist === null && track.title === null);
</script>

<div
  class="track"
  class:now={current}
  data-track-id={track.id}
  aria-current={current ? "true" : undefined}
>
  {#if playable && onplay}
    <button
      class="tplay"
      onclick={exactPlaybackAvailable ? onplay : undefined}
      disabled={!exactPlaybackAvailable}
      title={!exactPlaybackAvailable
        ? "No timestamp available"
        : current
          ? playing ? "Pause song" : "Resume song"
          : `Play at ${fmtTime(start.sec)}`}
      aria-label={!exactPlaybackAvailable
        ? "Exact-song playback unavailable: no timestamp"
        : current
          ? playing ? "Pause song" : "Resume song"
          : `Play song at ${fmtTime(start.sec)}`}
    ><Icon name={playGlyph(exactPlaybackAvailable && current, playing)} /></button>
  {:else}
    <span class="tplay-spacer" aria-hidden="true"></span>
  {/if}
  <span
    class="ttime"
    title={timeLabel === null && !start.known ? "No timestamp available" : undefined}
  >{timeLabel ?? (start.known ? fmtTime(start.sec) : "No time")}</span>
  <span class="tartist ellipsis">{track.artist ?? ""}</span>
  <span class="ttitle ellipsis">{unnamed ? songLabel(track, "") : (track.title ?? "")}</span>
  <span class="talbum ellipsis">{track.album ?? ""}</span>
  <div class="tactions">
    <button
      class="mini"
      class:on={track.favourite}
      onclick={onfavourite}
      aria-label={track.favourite ? "Remove song from favourites" : "Add song to favourites"}
      aria-pressed={track.favourite}
      title="Star song"
    ><Icon name="star" filled={track.favourite} /></button>
    {#if onshare}
      <button class="mini" onclick={onshare} aria-label="Share song" title="Share song"><Icon name="share" /></button>
    {/if}
  </div>
</div>

<style>
  .track {
    display: grid;
    grid-template-columns: 30px 56px minmax(100px, 220px) minmax(120px, 1fr) minmax(80px, 220px) auto;
    align-items: center;
    gap: 8px;
    padding: 3px 6px;
    border-radius: 6px;
    font-size: 13px;
    width: 100%;
    min-width: 0;
  }
  /* Zebra striping: every other row 15% darker than the surface behind it.
     A black overlay darkens regardless of page/theme; hover + .now rules follow
     so they still override. */
  .track:nth-child(even) {
    background: rgba(0, 0, 0, 0.15);
  }
  .track:hover {
    background: var(--c-surface);
  }
  .track.now {
    background: var(--c-surface2);
    color: var(--c-gold);
  }
  .tplay {
    background: none;
    border: none;
    color: var(--c-dim);
    cursor: pointer;
    padding: 2px;
  }
  .tplay:hover:not(:disabled) {
    color: var(--c-accent);
  }
  .tplay:disabled {
    cursor: not-allowed;
    opacity: 0.4;
  }
  .ttime {
    color: var(--c-dim);
    font-variant-numeric: tabular-nums;
    font-size: 12px;
    min-width: 0;
  }
  .tartist {
    font-weight: 600;
  }
  .talbum {
    color: var(--c-dim);
    text-align: right;
  }
  .tactions {
    display: flex;
    align-items: center;
    gap: 2px;
    justify-self: end;
  }
  .mini {
    background: none;
    border: none;
    color: var(--c-dim);
    cursor: pointer;
    font-size: 15px;
    padding: 4px 6px;
    border-radius: 6px;
    display: inline-flex;
    align-items: center;
  }
  .mini:hover {
    color: var(--c-accent);
    background: var(--c-surface2);
  }
  .mini.on {
    color: var(--c-gold);
  }

  @media (max-width: 760px) {
    .track {
      grid-template-columns: 28px 50px minmax(0, 1fr) auto;
      grid-template-areas:
        "play time artist actions"
        "play time title actions"
        "play time album actions";
      column-gap: 6px;
      row-gap: 1px;
      padding: 5px 2px;
    }
    .tplay {
      grid-area: play;
      align-self: center;
    }
    .ttime {
      grid-area: time;
      align-self: center;
    }
    .tartist {
      grid-area: artist;
    }
    .ttitle {
      grid-area: title;
      color: var(--c-dim);
    }
    .talbum {
      grid-area: album;
      text-align: left;
      font-size: 12px;
    }
    .tactions {
      grid-area: actions;
      align-self: center;
      flex-direction: column;
      gap: 0;
    }
    .mini {
      padding: 4px;
    }
  }
</style>
