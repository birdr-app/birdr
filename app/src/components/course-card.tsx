import { Box, Button, Flex, Text } from '@chakra-ui/react';
import { useContext, useEffect, useState, type ReactNode } from 'react';
import { useNavigate } from 'react-router-dom';
import { getApiBaseUrl } from '../api/baseUrl';
import { COURSE_LOCALES, COURSE_SLUG, lessonsDone } from '../api/course';
import AppContext from '../core/app-context';
import { courseLanguage, pickCourse, regionName, shouldAskCountry, type CoursePickRow } from '../core/course-pick';
import { useTripText } from '../pages/trip/use-trip';
import { UseCountries } from '../user/use-countries';
import CountryCombobox from './country-combobox';
import { useCachedState } from '../core/home-cache';

type CourseRow = CoursePickRow & { title: string; href: string; lessons: number; beta: boolean };

/**
 * The course that fits this player's level and country, or else `fallback`. `beside` goes under
 * the course card; without a course the fallback has to include it.
 */
export function CourseCard({ countryCode, locale, fallback, beside }: { countryCode?: string; locale: string; fallback?: ReactNode; beside?: ReactNode }) {
  const navigate = useNavigate();
  const t = useTripText();
  const { playLevel, setCountry } = useContext(AppContext);
  const { countries } = UseCountries();
  const [rows, setRows] = useCachedState<CourseRow[] | null>('courses', null);

  useEffect(() => {
    let cancelled = false;
    fetch(`${getApiBaseUrl()}/api/courses/`)
      .then((res) => (res.ok ? res.json() : { courses: [] }))
      .then((data) => {
        if (!cancelled) setRows(data.courses ?? []);
      })
      .catch(() => {
        if (!cancelled) setRows(rows ?? []);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const row = pickCourse(rows ?? [], { playLevel, countryCode, locale });
  const course = row?.course;
  const [progress, setProgress] = useCachedState<{ course: string; done: number } | null>(`course:${course}`, null);

  useEffect(() => {
    if (!course) return undefined;
    let cancelled = false;
    lessonsDone(course, (done) => {
      if (!cancelled) setProgress({ course, done });
    });
    return () => {
      cancelled = true;
    };
  }, [course]);

  const fresh = !!row && progress?.course === row.course && progress.done === 0;
  // Nothing flashes up while it is still unknown whether there is a course.
  if (!rows) return null;
  // Without a country there is nothing to offer a course for: ask, and keep the other way in.
  if (!row && rows.length && shouldAskCountry(countryCode, locale)) {
    return (
      <>
      <Flex direction="column" gap={2} bg="white" borderWidth="2px" borderColor="secondary.300" borderRadius="xl" p={4} data-testid="home-course-ask">
        <Text fontSize="lg" fontWeight="800" color="primary.800">
          {t('home_course_ask', 'Where do you watch birds?')}
        </Text>
        <Text fontSize="sm" color="primary.700">
          {t('home_course_ask_hint', 'We show you the course for your country.')}
        </Text>
        <CountryCombobox
          countries={countries}
          value={null}
          excludeRegionCodes
          onChange={(country) => {
            if (!country) return;
            setCountry(country);
          }}
        />
      </Flex>
      {fallback}
      </>
    );
  }
  if (!row) return <>{fallback}</>;
  const done = progress && progress.course === row.course ? progress.done : 0;
  // Only the Dutch beginners course has a page in the web app; the others are read on the website.
  const open = () => {
    if (row.course === COURSE_SLUG && COURSE_LOCALES.includes(locale)) navigate(fresh ? '/course/1' : '/course');
    else window.location.assign(row.href);
  };

  return (
    <>
      <Button
        onClick={open}
        height="auto"
        w="full"
        p={4}
        bg="secondary.700"
        borderRadius="xl"
        whiteSpace="normal"
        data-testid="home-course"
      >
        <Flex align="center" gap={3} w="full" textAlign="left">
          <Box flex={1} minW={0}>
            <Text color="secondary.100" fontSize="sm" fontWeight="700">
              {row.level === 'Beginners'
                ? t('home_course_beginners', 'Beginners course')
                : t('home_course_advanced', 'Advanced course')}
              {row.language === courseLanguage(locale)
                ? ''
                : ` · ${t(`home_course_in_${row.language.toLowerCase()}`, `in ${row.language}`)}`}
            </Text>
            <Text color="white" fontSize="2xl" fontWeight="800">
              {regionName(row.region, locale)}
            </Text>
            {fresh ? (
              <Text color="white" fontSize="sm" fontWeight="700" mt={2}>
                {t('home_start_course', 'Start the {region} course', { region: regionName(row.region, locale) })}
                {row.beta ? ` · ${t('beta', 'Beta')}` : ''}
              </Text>
            ) : (
              <>
                <Box h="8px" my={2} bg="whiteAlpha.300" borderRadius="full" overflow="hidden">
                  <Box h="full" bg="white" w={`${Math.min(100, (done / row.lessons) * 100)}%`} />
                </Box>
                <Text color="secondary.100" fontSize="sm">
                  {t('home_course_progress', '{done} of {total} lessons', { done, total: row.lessons })}
                  {row.beta ? ` · ${t('beta', 'Beta')}` : ''}
                </Text>
              </>
            )}
          </Box>
          <Text color="white" fontSize="2xl">
            ›
          </Text>
        </Flex>
      </Button>
      {beside}
    </>
  );
}
