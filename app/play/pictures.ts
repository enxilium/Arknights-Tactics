/** Images that load on first use and may not have been downloaded. */
export type Picture = { image: HTMLImageElement; state: "loading" | "ready" | "missing" };

export class Pictures {
  private known = new Map<string, Picture>();

  get(url: string): Picture {
    let picture = this.known.get(url);
    if (!picture) {
      const made: Picture = { image: new Image(), state: "loading" };
      made.image.onload = () => (made.state = "ready");
      made.image.onerror = () => (made.state = "missing");
      made.image.src = url;
      this.known.set(url, (picture = made));
    }
    return picture;
  }
}
