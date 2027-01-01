import React from 'react';
import { Text } from '@chakra-ui/react';
import { Link } from 'react-router-dom';
import { getFlockDetailPath } from '../../api/flocks';

/** "‹ Flock name" under a sub page's title, leading back to the flock. */
export function FlockBackLink({ slug, name }: { slug: string; name: string }) {
  if (!slug || !name) return null;
  return (
    <Text fontSize="sm" fontWeight="600" mb={4}>
      <Link to={getFlockDetailPath(slug)} data-testid="flock-back-link">
        <Text as="span" color="primary.600">‹ {name}</Text>
      </Link>
    </Text>
  );
}
