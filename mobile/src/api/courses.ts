import { apiUrl } from './config';

export type CourseOverviewRow = {
  /** The course id, for example "nl-beginners". */
  course: string;
  level: 'Beginners' | 'Advanced';
  title: string;
  /** Path of the course on the website, for example /nl/site/vogelcursus/. */
  href: string;
  region: string;
  language: string;
  lessons: number;
  beta: boolean;
};

export type CourseRequestLevel = 'beginners' | 'advanced' | 'any';

/** The courses on offer: which regions and languages have a beginners or an advanced course. */
export async function fetchCourseOverview(): Promise<CourseOverviewRow[]> {
  const response = await fetch(apiUrl('/api/courses/'), { headers: { Accept: 'application/json' } });
  if (!response.ok) throw new Error(`Courses overview failed: ${response.status}`);
  const data = await response.json();
  return data.courses as CourseOverviewRow[];
}

/** The comment a course request sends: easy to spot among other feedback, like the website form. */
export function courseRequestComment(
  country: string,
  language: string,
  level: CourseRequestLevel,
  note: string,
  lang: string
): string {
  let subject = `Course request: ${level} course for ${country.trim()}`;
  if (language.trim()) subject += ` in ${language.trim()}`;
  const lines = [subject];
  if (note.trim()) lines.push('', note.trim());
  lines.push('', `(app language: ${lang})`);
  return lines.join('\n');
}
