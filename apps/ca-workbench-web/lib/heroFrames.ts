/** Helpers for the landing hero film (one encoded video: /media/hero-film.mp4). */

export type ConnectionHint = { saveData?: boolean; effectiveType?: string };

/** Skip heavy background media on Data Saver or slow cellular connections (slow-2g/2g/3g). */
export function shouldLoadHeroFilm(conn?: ConnectionHint | null): boolean {
  if (!conn) return true;
  if (conn.saveData) return false;
  return !["slow-2g", "2g", "3g"].includes(conn.effectiveType ?? "");
}

/** Which of the `beats` story captions belongs to this moment of the film: the film is split into equal thirds. */
export function beatAt(time: number, duration: number, beats = 3): number {
  if (!Number.isFinite(duration) || duration <= 0 || !Number.isFinite(time)) return 0;
  return Math.min(beats - 1, Math.max(0, Math.floor((time / duration) * beats)));
}
