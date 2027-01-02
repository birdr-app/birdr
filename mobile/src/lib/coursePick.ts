/**
 * Which course fits a player: beginners or advanced from their play level, then the course
 * for their country in their app language. Same rules in app/src/core/course-pick.ts and
 * mobile/src/lib/coursePick.ts.
 */
export type CoursePickRow = { course: string; level: 'Beginners' | 'Advanced'; region: string; language: string };

/** Countries a course region covers, by the region name of /api/courses/. */
const REGION_COUNTRIES: Record<string, string[]> = {
  Netherlands: ['NL', 'BE'],
  'United Kingdom': ['GB', 'IE'],
  Lithuania: ['LT'],
  'North-West Europe': ['NL', 'BE', 'LU', 'FR', 'DE', 'GB', 'IE', 'DK'],
};
const LANGUAGES: Record<string, string> = { en: 'English', nl: 'Dutch', fr: 'French', lt: 'Lithuanian' };
const COUNTRY_LANGUAGE: Record<string, string> = { NL: 'Dutch', BE: 'Dutch', GB: 'English', IE: 'English', LT: 'Lithuanian' };
/** For someone who has not said where they live: the home of their language, where that is clear. */
const LANGUAGE_HOME: Record<string, string> = { nl: 'NL', lt: 'LT' };

/** The course language matching the app language, as /api/courses/ names it. */
export function courseLanguage(locale: string): string | undefined {
  return LANGUAGES[locale.split('-')[0]];
}

export function courseLevel(playLevel: string): CoursePickRow['level'] {
  return playLevel === 'beginner' || playLevel === 'novice' ? 'Beginners' : 'Advanced';
}

export function pickCourse<Row extends CoursePickRow>(
  rows: Row[],
  { playLevel, countryCode, locale }: { playLevel: string; countryCode?: string | null; locale: string },
): Row | null {
  const country = countryCode?.toUpperCase() || LANGUAGE_HOME[locale];
  if (!country) return null;
  const level = courseLevel(playLevel);
  const here = rows.filter((row) => row.level === level && REGION_COUNTRIES[row.region]?.includes(country));
  // In the app language if there is one, else in the language of the country itself.
  const inLanguage = (language?: string) => here.find((row) => row.language === language);
  return inLanguage(courseLanguage(locale)) ?? inLanguage(COUNTRY_LANGUAGE[country]) ?? null;
}

/** The region as the card's headline. Courses only come in these four languages. */
const REGION_NAMES: Record<string, Record<string, string>> = {
  Netherlands: { nl: 'Nederland', fr: 'Pays-Bas' },
  'United Kingdom': {},
  Lithuania: { nl: 'Litouwen', lt: 'Lietuva' },
  'North-West Europe': { nl: 'Noordwest-Europa', fr: 'Europe du Nord-Ouest' },
};

export function regionName(region: string, locale: string): string {
  return REGION_NAMES[region]?.[locale.split('-')[0]] ?? region;
}

/** Worth asking where someone lives: their language has courses and we cannot tell which is theirs. */
export function shouldAskCountry(countryCode: string | null | undefined, locale: string): boolean {
  return !countryCode && !LANGUAGE_HOME[locale] && !!LANGUAGES[locale.split('-')[0]];
}
