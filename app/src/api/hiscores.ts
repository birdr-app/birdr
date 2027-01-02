import { apiUrl } from './baseUrl';
import { authService } from './services/auth.service';
import type { PlayLevel } from '../core/play-level';

export async function hiscoresAuthHeaders(): Promise<Record<string, string>> {
  const headers: Record<string, string> = {
    Accept: 'application/json',
    'Content-Type': 'application/json',
  };
  await authService.ensureValidAccessToken();
  const jwt = authService.getAccessToken();
  if (jwt) {
    headers.Authorization = `Bearer ${jwt}`;
    return headers;
  }
  const playerToken = localStorage.getItem('player-token')?.trim();
  if (playerToken) {
    headers.Authorization = `Bearer ${playerToken}`;
  }
  return headers;
}

export async function fetchHiscores(url: string): Promise<Response> {
  return fetch(apiUrl(url), {
    cache: 'no-cache',
    method: 'GET',
    headers: await hiscoresAuthHeaders(),
  });
}

export type MyHighscore = {
  play_level: PlayLevel;
  length: number;
  media: string;
  score: number;
  rank: number;
};

/** Your highscore place in a country, for the settings you usually play; null without one. */
export async function fetchMyHighscore(country: string): Promise<MyHighscore | null> {
  const response = await fetchHiscores(`/api/scores/mine/?country=${encodeURIComponent(country)}`);
  if (!response.ok) return null;
  const data = await response.json();
  return data?.rank ? data : null;
}
