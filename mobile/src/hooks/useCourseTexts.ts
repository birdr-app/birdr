import { useCallback, useEffect, useState } from 'react';
import { fetchCourseTexts, fillText, type CourseTexts } from '../api/course';

const cache = new Map<string, CourseTexts>();

/**
 * The texts of a course in its own language, from the backend (the same ones the website uses).
 * `t('key', { n: 3 })` fills {n} markers; an unknown key gives an empty string.
 */
export function useCourseTexts(slug: string) {
  const [data, setData] = useState<CourseTexts | null>(cache.get(slug) ?? null);
  const [error, setError] = useState(false);

  const load = useCallback(() => {
    setError(false);
    fetchCourseTexts(slug)
      .then((loaded) => {
        cache.set(slug, loaded);
        setData(loaded);
      })
      .catch(() => setError(true));
  }, [slug]);
  useEffect(load, [load]);

  const t = useCallback((key: string, values?: Record<string, string | number>) => fillText(data?.texts[key], values), [data]);
  return { data, error, reload: load, t };
}
