import { goto } from "$app/navigation";

/** The station behind a synthetic `live-*` show, or null for a real show. */
export function liveStationId(showId: string): string | null {
  return showId.startsWith("live-") ? showId.slice("live-".length) : null;
}

/** Page of a show. A live station has no archive page, only its live one. */
export function showHref(showId: string): string {
  const station = liveStationId(showId);
  return station === null ? `/show/${showId}` : `/live/${station}`;
}

/**
 * Open a show page on one episode. With a `trackId` its playlist opens too, on that song.
 * `from` is where the page's back link leads.
 */
export function openShow(
  showId: string,
  at: { episodeId: number; trackId?: number | null; from?: App.PageState["from"] },
): Promise<void> {
  return goto(showHref(showId), {
    state: {
      centerEpisodeId: at.episodeId,
      ...(at.trackId != null ? { centerTrackId: at.trackId } : {}),
      ...(at.from ? { from: at.from } : {}),
    },
  });
}

/** The back link of a page: the profile list the listener pressed play in, or the catalog. */
export function backLink(from: App.PageState["from"]): { href: string; label: string } {
  return from === "profile"
    ? { href: "/profile", label: "← Profile" }
    : { href: "/", label: "← All shows" };
}
