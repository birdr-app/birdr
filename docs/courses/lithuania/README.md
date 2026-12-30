# Lietuvos paukščiai: the Lithuanian beginners course

The Lithuanian twin of the Dutch beginners course (see `docs/courses/netherlands/README.md` for the
idea and the lesson format). Twenty weekly lessons, every text in Lithuanian and English.

- Lesson files: `jizz/courses/data/lt-beginners/lesson-NN-*.json`, plus `lookalikes.json`.
- API: `/api/courses/lt-beginners/` (Lithuanian, or `?lang=en`) and `/api/courses/lt-beginners-en/`.
- `lt-beginners-en` has no data folder: it is the same lesson files read in English.
- Website: `/lt/site/pauksciu-kursas/` (not indexed, as Lithuanian is not an indexed language) and
  `/site/lithuania-bird-course/`.
- Photo picker for admins: `/course-photos?course=lt-beginners`. Picks count for both editions.

## Where the photos and sounds came from

- **Shared birds:** what production showed for the Dutch (or British, or advanced) lesson on
  2026-12-25, admin picks included. `media_from` says which lesson.
- **Other birds** (White Wagtail, Goldeneye, Hooded Crow, Raven, Tree Sparrow, Little Gull,
  Long-tailed Duck, Thrush Nightingale, Cuckoo, Red-backed Shrike, Lesser Spotted Eagle, Sedge
  Warbler, Snipe, Golden Plover, Ruff, Wood Sandpiper, Crane, Black Stork) and the female Mallard and
  Sparrowhawk: picked from production's photos and looked at on contact sheets, not at full size.
- **Recordings:** the Dutch ones for shared birds, the rest from `pick_course_sounds` (Lithuania and
  neighbours first) on the local database. All ids were checked to be visible on production. Nobody
  has listened to them.

## Still to do

- **Young Mute Swan (week 5)** has only two good photos (`needs_photos`).
- **Ruff** shows females and males without the ruff; there was no good photo of a spring male.
- **Lesser Spotted Eagle** photos should be checked by someone who knows the eagles.
- **Little Gull** quiz has three photos, all adults in summer.
- A Lithuanian birder and a native speaker should read the texts. The facts (arrival months,
  breeding sites, the cuckoo and wagtail sayings) are from general knowledge, not checked against a source.
- The phone and web app screens have not been tried with a Lithuanian course.
