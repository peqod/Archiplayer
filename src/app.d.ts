declare global {
  namespace App {
    interface PageState {
      centerEpisodeId?: number;
      /** Opens the episode's playlist and centres this song in it. */
      centerTrackId?: number;
      /** Where the back link of the page leads; the catalog when absent. */
      from?: "profile";
    }
  }
}

export {};
