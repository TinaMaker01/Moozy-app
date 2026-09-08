import React, { useEffect, useRef } from 'react';
import { Animated, StyleSheet, Text } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { borderRadius, shadows, typography } from '../theme';
import { useTheme } from '../theme/ThemeContext';
import { useToastStore } from '../store/useToastStore';

const DISPLAY_MS = 2200;
const FADE_MS = 180;

/**
 * A single, app-wide confirmation line — "Ajouté à la file d'attente",
 * "Playlist renommée" — for actions whose sheet just closes otherwise,
 * leaving no visible sign anything happened. Rendered once near the app
 * root (see App.tsx) so any screen can trigger it via useToastStore.
 *
 * Positioned with a fixed, generous offset rather than being route-aware
 * like MiniPlayer: floating a bit higher than strictly necessary on a
 * screen without a mini-player/tab bar is harmless, while sitting behind
 * either of them would hide the message entirely.
 */
export const Toast: React.FC = () => {
  const insets = useSafeAreaInsets();
  const { colors } = useTheme();
  const message = useToastStore((s) => s.message);
  const token = useToastStore((s) => s.token);
  const hideToast = useToastStore((s) => s.hideToast);
  const opacity = useRef(new Animated.Value(0)).current;
  const translateY = useRef(new Animated.Value(12)).current;
  const hideTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    if (hideTimeoutRef.current) {
      clearTimeout(hideTimeoutRef.current);
      hideTimeoutRef.current = null;
    }
    if (!message) {
      return;
    }

    opacity.setValue(0);
    translateY.setValue(12);
    Animated.parallel([
      Animated.timing(opacity, { toValue: 1, duration: FADE_MS, useNativeDriver: true }),
      Animated.timing(translateY, { toValue: 0, duration: FADE_MS, useNativeDriver: true }),
    ]).start();

    hideTimeoutRef.current = setTimeout(() => {
      Animated.timing(opacity, { toValue: 0, duration: FADE_MS, useNativeDriver: true }).start(
        () => hideToast()
      );
    }, DISPLAY_MS);

    return () => {
      if (hideTimeoutRef.current) {
        clearTimeout(hideTimeoutRef.current);
      }
    };
    // `token` bumps on every showToast call, including a repeat of the same
    // message — that's the point: it restarts the timer each time.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [token]);

  if (!message) {
    return null;
  }

  return (
    <Animated.View
      pointerEvents="none"
      style={[
        styles.wrapper,
        {
          bottom: insets.bottom + 140,
          backgroundColor: colors.surfaceCard,
          borderColor: colors.borderGlass,
          opacity,
          transform: [{ translateY }],
        },
      ]}
    >
      <Text style={[styles.text, { color: colors.text }]} numberOfLines={2}>
        {message}
      </Text>
    </Animated.View>
  );
};

const styles = StyleSheet.create({
  wrapper: {
    position: 'absolute',
    left: 24,
    right: 24,
    borderRadius: borderRadius.lg,
    borderWidth: 1,
    paddingHorizontal: 16,
    paddingVertical: 12,
    alignItems: 'center',
    ...shadows.soft,
  },
  text: {
    ...typography.bodySmall,
    fontWeight: '600',
    textAlign: 'center',
  },
});

export default Toast;
