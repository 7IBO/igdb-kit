/** How the page goes to what a click asked for: at once for a reader who asked for less motion. */
export const glide = (): ScrollBehavior =>
  matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth";
