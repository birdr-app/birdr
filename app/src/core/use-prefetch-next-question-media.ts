import { useEffect } from 'react';
import { postQuestionPrefetchMedia } from '../api/question-prefetch-media';
import { prefetchPlayMedia } from './prefetch-play-media';

export function usePrefetchNextQuestionMedia(
  questionId?: number,
  playerToken?: string,
): void {
  useEffect(() => {
    if (!questionId || !playerToken) return;
    const controller = new AbortController();
    postQuestionPrefetchMedia(questionId, playerToken, controller.signal)
      .then((media) => {
        if (!controller.signal.aborted && media) {
          prefetchPlayMedia(media.url, media.kind);
        }
      })
      .catch((error: unknown) => {
        if (!controller.signal.aborted) {
          console.warn('Could not prefetch next question media', error);
        }
      });
    return () => controller.abort();
  }, [questionId, playerToken]);
}
