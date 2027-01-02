/** Line icons for the "none" visual style: 24×24, stroked. Keys are the icon library's names. */
export const ICON_PATHS = {
  trip: 'M4 8h16v12H4z M9 8V5h6v3 M8 8v12 M16 8v12',
  tricky: 'M12 3a9 9 0 1 0 9 9 M12 8a4 4 0 1 0 4 4 M12 12l8-8 M17 3v4h4',
  play: 'M8 5l11 7-11 7z',
  trophy: 'M7 4h10v5a5 5 0 0 1-10 0z M7 6H4v1a3 3 0 0 0 3 3 M17 6h3v1a3 3 0 0 1-3 3 M12 14v4 M8 20h8',
  survival: 'M12 20s-8-5-8-11a4.5 4.5 0 0 1 8-2.8A4.5 4.5 0 0 1 20 9c0 6-8 11-8 11z',
  flock: 'M3 8q3-3 6 0q3-3 6 0 M9 15q3-3 6 0q3-3 6 0 M4 19q2-2 4 0q2-2 4 0',
  course: 'M2 9l10-5 10 5-10 5z M6 11.5V16c3 3 9 3 12 0v-4.5 M22 9v6',
  checklist: 'M6 4h12v17H6z M9 3h6v3H9z M9 11l1.5 1.5L13 10 M9 16l1.5 1.5L13 15',
  sound: 'M4 15v-3a8 8 0 0 1 16 0v3 M4 14h3v6H5a1 1 0 0 1-1-1z M20 14h-3v6h2a1 1 0 0 0 1-1z',
  photo: 'M3 8h4l2-3h6l2 3h4v11H3z M12 10a3.5 3.5 0 1 0 0 7a3.5 3.5 0 1 0 0-7z',
  feedback: 'M4 5h16v11H10l-5 4v-4H4z',
  binoculars: 'M7 11a4 4 0 1 0 0 8a4 4 0 1 0 0-8z M17 11a4 4 0 1 0 0 8a4 4 0 1 0 0-8z M11 14h2 M3.5 13L6 5h3l1 8 M20.5 13L18 5h-3l-1 8',
  star: 'M12 3l2.7 5.7 6.3.8-4.6 4.3 1.2 6.2L12 17l-5.6 3 1.2-6.2L3 9.5l6.3-.8z',
  video: 'M3 10h18v10H3z M3 10l-.5-4 17-3 .5 4z M8 5l2.5 3.5 M14 4l2.5 3.5',
  map: 'M3 6l6-3 6 3 6-3v15l-6 3-6-3-6 3z M9 3v15 M15 6v15',
  feather: 'M20 4c-8 0-13 5-13 13h5c5-2 8-7 8-13z M4 20L15 9',
} as const;

export type AppIconName = keyof typeof ICON_PATHS;
