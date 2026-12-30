import { answerColumns, answerWidth, cardPhotoHeight, isTabletWindow, TABLET_ANSWER_GAP } from '../lib/tabletLayout';

/** Window sizes in points: iPads and Android tablets, both orientations. */
const TABLETS: [number, number][] = [
  [744, 1133], [1133, 744], // iPad mini
  [820, 1180], [1180, 820], // iPad, iPad Air 11"
  [834, 1210], [1210, 834], // iPad Pro 11"
  [1024, 1366], [1366, 1024], // iPad Air 13"
  [1032, 1376], [1376, 1032], // iPad Pro 13"
  [600, 960], [960, 600], // small Android tablet
  [800, 1280], [1280, 800], // Android tablet
];

describe('tabletLayout', () => {
  it('treats tablets as tablets and phones as phones', () => {
    TABLETS.forEach(([w, h]) => expect(isTabletWindow(w, h)).toBe(true));
    [[390, 844], [844, 390], [440, 956], [956, 440], [320, 1024]].forEach(([w, h]) =>
      expect(isTabletWindow(w, h)).toBe(false),
    );
  });

  it('fits a full row of answers whatever padding the screen has', () => {
    TABLETS.forEach(([w]) =>
      [12, 16, 20].forEach((padding) =>
        [3, 4, 6, 8].forEach((count) => {
          const columns = answerColumns(w, count);
          const grid = w - 2 * padding;
          const row = columns * answerWidth(grid, columns) + (columns - 1) * TABLET_ANSWER_GAP;
          expect(row).toBeLessThanOrEqual(grid);
        }),
      ),
    );
  });

  it('uses more columns on wide windows', () => {
    expect(answerColumns(834, 4)).toBe(2);
    expect(answerColumns(1210, 4)).toBe(4);
    expect(answerColumns(1210, 6)).toBe(3);
  });

  it('leaves room under a study-card photo', () => {
    TABLETS.forEach(([w, h]) => expect(cardPhotoHeight(w, h, 4 / 3, 16)).toBeLessThanOrEqual(h * 0.62 + 1));
  });
});
