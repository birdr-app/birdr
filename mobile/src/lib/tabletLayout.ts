/** Sizing rules for quiz screens on tablets. Phones keep their own layout. */

/** Smallest window side that counts as a tablet; also excludes narrow iPad split views. */
export const TABLET_MIN_SIDE = 600;

export function isTabletWindow(width: number, height: number): boolean {
  return Math.min(width, height) >= TABLET_MIN_SIDE;
}

/** Space around a quiz screen on tablets; small so the photo gets the room. */
export const TABLET_PAGE_PADDING = 12;
export const TABLET_ANSWER_GAP = 10;
export const TABLET_ANSWER_HEIGHT = 52;
/** The photo never gets smaller than this; below it the screen scrolls instead. */
export const TABLET_MEDIA_MIN_HEIGHT = 220;
/** Smaller floor for typed answers: an iPad mini in landscape has about 230 left above the keyboard. */
export const TABLET_TYPING_MEDIA_MIN_HEIGHT = 120;
/** Width of the suggestion column for typed answers, so it does not cover the whole photo. */
export const TABLET_SUGGESTIONS_WIDTH = 360;

/** A study-card photo: as wide as the page, but leaving the name under it on screen. */
export function cardPhotoHeight(width: number, height: number, ratio: number, pagePadding: number): number {
  return Math.round(Math.min((width - 2 * pagePadding) / ratio, height * 0.62));
}

/** Fewest rows without squeezing names: more columns give the photo more height. */
export function answerColumns(windowWidth: number, answers: number): number {
  if (windowWidth < 1000) return 2;
  if (answers % 4 === 0) return 4;
  if (answers % 3 === 0) return 3;
  return 2;
}

/** Width of one answer button, from the width the grid really has (screens differ in padding). */
export function answerWidth(gridWidth: number, columns: number): number {
  return Math.floor((gridWidth - (columns - 1) * TABLET_ANSWER_GAP) / columns);
}
