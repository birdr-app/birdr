import { Box } from '@chakra-ui/react';
import { useContext } from 'react';
import AppContext from '../core/app-context';
import { ICON_PATHS, type AppIconName } from '../core/icon-paths';
import { DEFAULT_VISUAL_STYLE } from '../user/visual-style';

const ICON_VERSION = '1';

/** A button icon in the user's visual style; plain line art when they chose None. */
export function AppIcon({ name, size = 56, color }: { name: AppIconName; size?: number; color?: string }) {
  const { visualStyle } = useContext(AppContext);
  const style = visualStyle ?? DEFAULT_VISUAL_STYLE;
  return (
    <Box as="span" display="inline-flex" flexShrink={0} color={color ?? 'primary.800'} aria-hidden>
      {style === 'none' ? (
        <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
          <path d={ICON_PATHS[name]} />
        </svg>
      ) : (
        <img src={`/images/icons/${style}/${name}.webp?v=${ICON_VERSION}`} width={size} height={size} alt="" />
      )}
    </Box>
  );
}
