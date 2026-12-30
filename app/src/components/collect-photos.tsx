import { Button, Flex, Text } from '@chakra-ui/react';
import { useState } from 'react';
import { FormattedMessage } from 'react-intl';

/** Staff button that searches the photo sources for one species. `collect` returns how many were added. */
export function CollectPhotos({ collect }: { collect: () => Promise<number> }) {
  const [collecting, setCollecting] = useState(false);
  // null: not asked yet; -1: the search failed
  const [added, setAdded] = useState<number | null>(null);

  const run = async () => {
    setCollecting(true);
    setAdded(null);
    try {
      setAdded(await collect());
    } catch {
      setAdded(-1);
    } finally {
      setCollecting(false);
    }
  };

  return (
    <Flex gap={3} alignItems="center" flexWrap="wrap" mb={4}>
      <Button size="sm" variant="outline" colorPalette="primary" onClick={() => void run()} loading={collecting}>
        <FormattedMessage id="course_photos_collect" defaultMessage="Collect more photos" />
      </Button>
      {collecting || added !== null ? (
        <Text fontSize="sm" color={added === -1 ? 'error.500' : 'primary.700'}>
          {collecting ? (
            <FormattedMessage id="course_photos_collecting" defaultMessage="Searching the photo sources. This can take half a minute." />
          ) : added === -1 ? (
            <FormattedMessage id="course_photos_collect_error" defaultMessage="Collecting photos failed. Try again." />
          ) : (
            <FormattedMessage
              id="course_photos_collected"
              defaultMessage="{count, plural, =0 {No new photos found.} one {# new photo added.} other {# new photos added.}}"
              values={{ count: added }}
            />
          )}
        </Text>
      ) : null}
    </Flex>
  );
}
