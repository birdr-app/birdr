import React from 'react';
import { StyleSheet, Text, TouchableOpacity } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { colors } from '../theme';

/** "‹ Flock name" under a sub page's title, leading back to the flock. */
export function FlockBackLink({ slug, name, onPress }: { slug?: string; name?: string; onPress?: () => void }) {
  const navigation = useNavigation<any>();
  if (!slug || !name) return null;
  return (
    <TouchableOpacity
      style={styles.link}
      onPress={onPress ?? (() => navigation.navigate('FlockDetail', { slug }))}
      accessibilityRole="link"
      testID="flock.back"
    >
      <Text style={styles.text}>‹ {name}</Text>
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  link: { alignSelf: 'flex-start', paddingVertical: 6, marginBottom: 12 },
  text: { fontSize: 15, fontWeight: '600', color: colors.primary[600] },
});
