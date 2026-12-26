import { act, renderHook, waitFor } from '@testing-library/react';
import { postQuestionPrefetchMedia } from '../api/question-prefetch-media';
import { prefetchPlayMedia } from '../core/prefetch-play-media';
import { usePrefetchNextQuestionMedia } from '../core/use-prefetch-next-question-media';

jest.mock('../api/question-prefetch-media');
jest.mock('../core/prefetch-play-media');

const requestMedia = jest.mocked(postQuestionPrefetchMedia);
const warmMedia = jest.mocked(prefetchPlayMedia);

beforeEach(() => {
  jest.clearAllMocks();
});

it('warms upcoming media while the current question is still displayed', async () => {
  requestMedia.mockResolvedValue({ url: 'https://example.com/next.mp3', kind: 'audio' });
  renderHook(() => usePrefetchNextQuestionMedia(1, 'player'));
  await waitFor(() => {
    expect(warmMedia).toHaveBeenCalledWith('https://example.com/next.mp3', 'audio');
  });
  expect(requestMedia).toHaveBeenCalledWith(1, 'player', expect.any(AbortSignal));
});

it('does not warm a stale response after moving to another question', async () => {
  let resolveFirst: (media: { url: string; kind: 'images' }) => void = () => {};
  requestMedia.mockImplementationOnce(() => new Promise((resolve) => {
    resolveFirst = resolve;
  }));
  requestMedia.mockResolvedValueOnce({ url: 'https://example.com/q3.jpg', kind: 'images' });
  const { rerender } = renderHook(
    ({ id }) => usePrefetchNextQuestionMedia(id, 'player'),
    { initialProps: { id: 1 } },
  );
  const firstSignal = requestMedia.mock.calls[0][2];
  rerender({ id: 2 });
  await waitFor(() => expect(warmMedia).toHaveBeenCalledTimes(1));
  await act(async () => resolveFirst({ url: 'https://example.com/q2.jpg', kind: 'images' }));
  expect(firstSignal.aborted).toBe(true);
  expect(warmMedia).toHaveBeenCalledTimes(1);
  expect(warmMedia).toHaveBeenCalledWith('https://example.com/q3.jpg', 'images');
});

it('skips missing players and final questions without media', async () => {
  const { unmount } = renderHook(() => usePrefetchNextQuestionMedia(1));
  expect(requestMedia).not.toHaveBeenCalled();
  unmount();
  requestMedia.mockResolvedValue(null);
  renderHook(() => usePrefetchNextQuestionMedia(1, 'player'));
  await act(async () => {});
  expect(warmMedia).not.toHaveBeenCalled();
});

it('logs prefetch failure without interrupting play', async () => {
  const warning = jest.spyOn(console, 'warn').mockImplementation(() => {});
  const error = new Error('Offline');
  requestMedia.mockRejectedValue(error);
  try {
    renderHook(() => usePrefetchNextQuestionMedia(1, 'player'));
    await waitFor(() => expect(warning).toHaveBeenCalledWith(
      'Could not prefetch next question media', error,
    ));
    expect(warmMedia).not.toHaveBeenCalled();
  } finally {
    warning.mockRestore();
  }
});
