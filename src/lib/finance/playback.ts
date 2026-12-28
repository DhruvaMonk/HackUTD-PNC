import type { Scrub } from "./scrub";

/** How fast the slider moves on its own after a crash, in months per second. */
const MONTHS_PER_SECOND = 1.4;

/** A meteor's flight, then the slider playing forward. One at a time, and always stoppable. */
export class Playback {
  private timer = 0;
  private raf = 0;

  stop() {
    window.clearTimeout(this.timer);
    cancelAnimationFrame(this.raf);
  }

  after(ms: number, then: () => void) {
    this.stop();
    this.timer = window.setTimeout(then, ms);
  }

  /** Move `scrub` to `end`. Lets go the moment something else moves it. */
  play(scrub: Scrub, end: number) {
    this.stop();
    let last = performance.now();
    let mine = scrub.k;
    const tick = (now: number) => {
      if (Math.abs(scrub.k - mine) > 1e-6) return;
      mine = Math.min(scrub.k + ((now - last) / 1000) * MONTHS_PER_SECOND, end);
      last = now;
      scrub.set(mine);
      if (mine < end) this.raf = requestAnimationFrame(tick);
    };
    this.raf = requestAnimationFrame(tick);
  }
}
