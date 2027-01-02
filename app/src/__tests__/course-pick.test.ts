import { pickCourse, regionName, shouldAskCountry, type CoursePickRow } from '../core/course-pick';

const row = (course: string, level: CoursePickRow['level'], region: string, language: string) => ({ course, level, region, language });
const rows = [
  row('nl-beginners', 'Beginners', 'Netherlands', 'Dutch'),
  row('uk-beginners', 'Beginners', 'United Kingdom', 'English'),
  row('adv-nl', 'Advanced', 'North-West Europe', 'Dutch'),
  row('adv-en', 'Advanced', 'North-West Europe', 'English'),
];
const pick = (playLevel: string, countryCode: string | undefined, locale: string) =>
  pickCourse(rows, { playLevel, countryCode, locale })?.course ?? null;

describe('pickCourse', () => {
  it('gives beginners and novices the beginners course of their country', () => {
    expect(pick('beginner', 'NL', 'nl')).toBe('nl-beginners');
    expect(pick('novice', 'GB', 'en')).toBe('uk-beginners');
  });
  it('gives better players the advanced course in their language', () => {
    expect(pick('advanced', 'NL', 'nl')).toBe('adv-nl');
    expect(pick('expert', 'NL', 'en')).toBe('adv-en');
  });
  it('falls back on the course in the language of the country', () => {
    expect(pick('beginner', 'NL', 'en')).toBe('nl-beginners');
    expect(pick('beginner', 'NL', 'de')).toBe('nl-beginners');
    expect(pick('beginner', 'GB', 'fr')).toBe('uk-beginners');
  });
  it('offers nothing where no course fits', () => {
    expect(pick('advanced', 'US', 'en')).toBeNull();
    expect(pick('beginner', 'FR', 'en')).toBeNull();
  });
  it('guesses the country from the language only where that is clear', () => {
    expect(pick('beginner', undefined, 'nl')).toBe('nl-beginners');
    expect(pick('advanced', undefined, 'en')).toBeNull();
  });
});

describe('regionName', () => {
  it('names the region in the app language, English where there is no own name', () => {
    expect(regionName('North-West Europe', 'nl')).toBe('Noordwest-Europa');
    expect(regionName('North-West Europe', 'en')).toBe('North-West Europe');
  });
});

describe('shouldAskCountry', () => {
  it('asks only when the language has courses and does not tell the country', () => {
    expect(shouldAskCountry(undefined, 'en')).toBe(true);
    expect(shouldAskCountry('', 'fr')).toBe(true);
    expect(shouldAskCountry('GB', 'en')).toBe(false);
    expect(shouldAskCountry(undefined, 'nl')).toBe(false);
    expect(shouldAskCountry(undefined, 'de')).toBe(false);
  });
});
