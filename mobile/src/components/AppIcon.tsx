import React from 'react';
import { Image, type ImageSourcePropType } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { ICON_PATHS, type AppIconName } from '../constants/iconPaths';
import { useVisualStyle } from '../context/VisualStyleContext';
import type { VisualStyle } from '../lib/visualStyle';
import { colors } from '../theme';

const ART: Record<Exclude<VisualStyle, 'none'>, Record<AppIconName, ImageSourcePropType>> = {
  tody: {
    trip: require('../../assets/icons/tody/trip.png'),
    tricky: require('../../assets/icons/tody/tricky.png'),
    play: require('../../assets/icons/tody/play.png'),
    trophy: require('../../assets/icons/tody/trophy.png'),
    survival: require('../../assets/icons/tody/survival.png'),
    flock: require('../../assets/icons/tody/flock.png'),
    course: require('../../assets/icons/tody/course.png'),
    checklist: require('../../assets/icons/tody/checklist.png'),
    sound: require('../../assets/icons/tody/sound.png'),
    photo: require('../../assets/icons/tody/photo.png'),
    feedback: require('../../assets/icons/tody/feedback.png'),
    binoculars: require('../../assets/icons/tody/binoculars.png'),
    star: require('../../assets/icons/tody/star.png'),
    video: require('../../assets/icons/tody/video.png'),
    map: require('../../assets/icons/tody/map.png'),
    feather: require('../../assets/icons/tody/feather.png'),
  },

  classic: {
    trip: require('../../assets/icons/classic/trip.png'),
    tricky: require('../../assets/icons/classic/tricky.png'),
    play: require('../../assets/icons/classic/play.png'),
    trophy: require('../../assets/icons/classic/trophy.png'),
    survival: require('../../assets/icons/classic/survival.png'),
    flock: require('../../assets/icons/classic/flock.png'),
    course: require('../../assets/icons/classic/course.png'),
    checklist: require('../../assets/icons/classic/checklist.png'),
    sound: require('../../assets/icons/classic/sound.png'),
    photo: require('../../assets/icons/classic/photo.png'),
    feedback: require('../../assets/icons/classic/feedback.png'),
    binoculars: require('../../assets/icons/classic/binoculars.png'),
    star: require('../../assets/icons/classic/star.png'),
    video: require('../../assets/icons/classic/video.png'),
    map: require('../../assets/icons/classic/map.png'),
    feather: require('../../assets/icons/classic/feather.png'),
  },

  stylish: {
    trip: require('../../assets/icons/stylish/trip.png'),
    tricky: require('../../assets/icons/stylish/tricky.png'),
    play: require('../../assets/icons/stylish/play.png'),
    trophy: require('../../assets/icons/stylish/trophy.png'),
    survival: require('../../assets/icons/stylish/survival.png'),
    flock: require('../../assets/icons/stylish/flock.png'),
    course: require('../../assets/icons/stylish/course.png'),
    checklist: require('../../assets/icons/stylish/checklist.png'),
    sound: require('../../assets/icons/stylish/sound.png'),
    photo: require('../../assets/icons/stylish/photo.png'),
    feedback: require('../../assets/icons/stylish/feedback.png'),
    binoculars: require('../../assets/icons/stylish/binoculars.png'),
    star: require('../../assets/icons/stylish/star.png'),
    video: require('../../assets/icons/stylish/video.png'),
    map: require('../../assets/icons/stylish/map.png'),
    feather: require('../../assets/icons/stylish/feather.png'),
  },
};

/** A button icon in the user's visual style; plain line art when they chose None. */
export function AppIcon({ name, size = 56, color = colors.primary[800] }: { name: AppIconName; size?: number; color?: string }) {
  const { visualStyle } = useVisualStyle();
  if (visualStyle === 'none') {
    return (
      <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
        <Path d={ICON_PATHS[name]} stroke={color} strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" />
      </Svg>
    );
  }
  return (
    <Image
      source={ART[visualStyle][name]}
      style={{ width: size, height: size }}
      resizeMode="contain"
      accessibilityIgnoresInvertColors
    />
  );
}
