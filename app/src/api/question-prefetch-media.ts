import { apiUrl } from './baseUrl';
import type { PrefetchMediaKind } from '../core/prefetch-play-media';

type UpcomingMedia = { url: string; kind: PrefetchMediaKind };

export async function postQuestionPrefetchMedia(
  questionId: number,
  playerToken: string,
  signal: AbortSignal,
): Promise<UpcomingMedia | null> {
  const response = await fetch(apiUrl(`/api/questions/${questionId}/prefetch-media/`), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
    body: JSON.stringify({ player_token: playerToken }),
    signal,
  });
  if (!response.ok) {
    throw new Error(`Upcoming media request failed (${response.status})`);
  }
  const data: { media: UpcomingMedia | null } = await response.json();
  return data.media;
}
