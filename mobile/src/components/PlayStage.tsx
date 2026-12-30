import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Keyboard, ScrollView, StyleSheet, useWindowDimensions, View, type LayoutChangeEvent, type StyleProp, type ViewStyle } from 'react-native';
import {
  answerColumns,
  answerWidth,
  isTabletWindow,
  TABLET_ANSWER_GAP,
  TABLET_ANSWER_HEIGHT,
  TABLET_MEDIA_MIN_HEIGHT,
  TABLET_PAGE_PADDING,
} from '../lib/tabletLayout';

/**
 * Tablet quiz layout: the "stage" is as tall as the visible screen, everything takes the height
 * it needs and the photo takes what is left. Rotation, split view and the keyboard all resize it.
 */
export function useTabletStage() {
  const { width, height } = useWindowDimensions();
  const tablet = isTabletWindow(width, height);
  const [viewport, setViewport] = useState(0);
  const onViewportLayout = useCallback((e: LayoutChangeEvent) => {
    setViewport(Math.round(e.nativeEvent.layout.height));
  }, []);
  /** Height for the stage inside a ScrollView whose content has `padding` above and below. */
  const stageHeight = (padding = TABLET_PAGE_PADDING) =>
    tablet && viewport ? Math.max(0, viewport - 2 * padding) : undefined;
  return { tablet, width, height, onViewportLayout, stageHeight };
}

/**
 * For typed answers: the stage shrinks to fit above the keyboard, so it has to stay at the top.
 * Without this iOS scrolls the photo off screen when the keyboard opens.
 */
export function useKeepStageOnKeyboard(enabled: boolean) {
  const ref = useRef<ScrollView>(null);
  useEffect(() => {
    if (!enabled) return;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const shown = Keyboard.addListener('keyboardDidShow', () => {
      timer = setTimeout(() => ref.current?.scrollTo({ y: 0, animated: true }), 80);
    });
    return () => {
      shown.remove();
      if (timer) clearTimeout(timer);
    };
  }, [enabled]);
  return ref;
}

type MediaSlotProps = {
  /** False on phones: the children keep their natural size. */
  fill: boolean;
  style?: StyleProp<ViewStyle>;
  minHeight?: number;
  children: (height: number | undefined) => React.ReactNode;
};

/** Takes the free height of the stage and tells the media how tall it can be. */
export function MediaSlot({ fill, style, minHeight = TABLET_MEDIA_MIN_HEIGHT, children }: MediaSlotProps) {
  const [height, setHeight] = useState(0);
  if (!fill) return <View style={style}>{children(undefined)}</View>;
  return (
    <View
      style={[style, styles.slot, { minHeight }]}
      onLayout={(e) => setHeight(Math.round(e.nativeEvent.layout.height))}
    >
      {/* Absolute, so the media never pushes the slot and the measured height stays stable. */}
      <View style={StyleSheet.absoluteFill}>{height > 0 ? children(height) : null}</View>
    </View>
  );
}

/** Answer buttons side by side on tablets; on phones the children are rendered as they are. */
export function AnswerGrid({ tablet, width, children }: { tablet: boolean; width: number; children: React.ReactNode }) {
  const [gridWidth, setGridWidth] = useState(0);
  if (!tablet) return <>{children}</>;
  const items = React.Children.toArray(children).filter(Boolean);
  // Until measured, guess a little narrow so the first frame does not wrap.
  const itemWidth = answerWidth(gridWidth || width - 4 * TABLET_PAGE_PADDING, answerColumns(width, items.length));
  return (
    <View style={styles.grid} onLayout={(e) => setGridWidth(Math.floor(e.nativeEvent.layout.width))}>
      {items.map((child, i) => (
        <View key={i} style={[styles.cell, { width: itemWidth }]}>
          {child}
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  slot: { flex: 1 },
  footer: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: TABLET_ANSWER_HEIGHT, marginTop: 8 },
  footerMiddle: { flex: 1, flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', alignItems: 'center', alignContent: 'center', gap: 8 },
  footerRight: { width: 320 },
  grid: { alignSelf: 'stretch', flexDirection: 'row', flexWrap: 'wrap', gap: TABLET_ANSWER_GAP },
  cell: { minHeight: TABLET_ANSWER_HEIGHT },
});

type FooterProps = { left?: React.ReactNode; children?: React.ReactNode; right?: React.ReactNode };

/**
 * One fixed row under the answers for what used to add height after answering (the comparison
 * button), so the photo does not change size between a question and its result.
 */
export function StageFooter({ left, children, right }: FooterProps) {
  return (
    <View style={styles.footer}>
      {left}
      <View style={styles.footerMiddle}>{children}</View>
      <View style={styles.footerRight}>{right}</View>
    </View>
  );
}

/** Makes an answer button fill its grid cell. */
export const tabletAnswerStyle: ViewStyle = { flexGrow: 1, justifyContent: 'center' };
