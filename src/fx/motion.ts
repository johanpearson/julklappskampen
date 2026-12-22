const query = window.matchMedia('(prefers-reduced-motion: reduce)');
export const reduced = () => query.matches;

/** WAAPI som respekterar inställningen för minskad rörelse. */
export function animate(el: Element, frames: Keyframe[], opts: KeyframeAnimationOptions): Animation | null {
  if (!el.animate) return null;
  if (reduced()) {
    if (opts.fill === 'forwards' || opts.fill === 'both') return el.animate([frames[frames.length - 1]], { duration: 1, fill: 'forwards', delay: opts.delay });
    return null;
  }
  return el.animate(frames, opts);
}
