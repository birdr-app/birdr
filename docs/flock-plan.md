# Flock: plan to make it feel like your group

## Goal

A Flock should feel like *your* group: you see who is in it, what they did, and what you can do
right now. Flocks are small (often 3 to 10 people), so everything has to work with 3.

Measure: flock members who play at least once a week, and flocks with two or more of them.

## What exists today

| Piece | Used for in this plan |
|---|---|
| Weekly challenge (`FlockChallenge`, attempts and per-question answers) | Home card, player stats |
| Shared games (`SharedGame`, `FlockSharedGame`) | Duels are built on these |
| Push notifications and reminders | Dares and results |
| Logo, auto-renew, weekly progress chart | Identity, settings |
| eBird hotspot lookup (`jizz/trips/sites.py`), BirdNET GeoModel scores | Places |

The page (`FlockDetailScreen.tsx`, `app/src/pages/flocks/detail.tsx`) mixes the challenge, extra
games, invites and settings in one long column.

## Phase 1: a clear home page

Top to bottom:

1. **Who we are**: logo, name, member faces, invite button.
2. **Now**: this week's challenge, the top three, your place, one big button.
3. **Do something**: three tiles. *Dare someone*, *Play together* (phase 4), *Make a quiz*.
4. **Lately**: a short feed ("Anna scored 9/10", "Bram dared you").
5. **Members**: tap a face for their card (phase 2).

Notifications, auto-renew, logo and leave move behind a gear icon. Finished games move to a
"History" screen.

Backend: add members, top three and recent activity to the flock detail response. Build mobile and
web together. Until phase 3, *Dare someone* opens the existing share flow, and *Play together* is
hidden until phase 4.

## Phase 2: it is our flock

- **Player card**: flock points, weeks played, accuracy, best species, nemesis species (most often
  missed), and "you against them" on questions you both answered.
- **Flock stats**: the bird we all miss, who knows it best, longest group streak.
- **Feed reactions**: a few fixed emoji. No free text, so there is nothing to moderate.
- **Identity**: motto and accent colour, chosen by the owner.

Stats use only play inside the flock (challenges, duels, flock quizzes). Only members see them.
Species stats appear after enough answers (for example 5 of that species), so they are not noise.

## Phase 3: duels

- Pick a member, then "Dare". Defaults: 10 questions, the flock's country, 48 hours.
- A duel is a shared game with a named opponent. Both get the same frozen questions.
- The opponent gets a push: accept or decline. Scores stay hidden until both have played.
- Result screen with a rematch button, and a running record ("you 3, Anna 2").
- New: a `FlockDuel` model (flock, shared game, challenger, opponent, status), two push types.
- Limits: one open duel per pair, and a player can switch dares off.

## Phase 4: group effort, "Fill the list"

A cooperative game: the flock has one week to collect a list of birds together.

- The list is, for example, 40 birds of your country this month.
- Each player gets short rounds of birds still missing.
- A bird is collected when someone identifies it. Hard birds need two different members.
- A shared grid fills in, showing who got each bird. Finishing earns the flock a badge.
- The target scales with the number of active members.

Why this one: it needs no fixed playing time, a beginner can contribute, and nobody is ranked last.

Later ideas: relay (each member answers the next question, the streak is shared), flock against
flock.

## Phase 5: our patch

The flock picks up to three places it actually birds. Challenges and "Fill the list" can then use
the birds of those places.

- **Pick**: eBird hotspots near a chosen point (name, map, number of species).
- **Species**: the hotspot's eBird species list, ordered by what is recorded there this time of
  year. BirdNET GeoModel gives that ordering for any coordinate and week; it has no places of its
  own, so the places come from eBird.
- **Store**: cache per hotspot and refresh on a schedule, so page views never call eBird.
- **Rules**: public hotspots only, never personal locations; credit eBird on screen.

## Order

| Phase | Size | Depends on |
|---|---|---|
| 1. Home page | Medium | nothing |
| 2. Identity and stats | Medium | 1 |
| 3. Duels | Medium | 1 (stats record from 2 is optional) |
| 4. Fill the list | Large | 1 |
| 5. Our patch | Large | 4 is useful first, not required |

Ship each phase on its own. Server and web first, then a mobile release.

## Check before building

- **eBird API terms**: Motmot now takes donations. Read the terms again before phase 5.
- **Small flocks**: check how many members real flocks have, with a light query (not a full scan
  on production).
- **Performance**: there is no Redis, so stats need a cheap query or the shared cache.
- **Photos**: phases 4 and 5 may ask for species without an approved photo; skip those.

## To decide

1. Are player stats visible to all members by default, or opt-in?
2. Duels before "Fill the list" (as above), or the other way round?
3. Who picks the patch: only the owner, or members by vote?
