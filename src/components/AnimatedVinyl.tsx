import React, { useEffect, useMemo, useRef } from 'react';
import {
  Animated,
  Easing,
  StyleSheet,
  View,
} from 'react-native';
import { borderRadius, ColorTokens, shadows } from '../theme';
import { useTheme } from '../theme/ThemeContext';
import { useSettingsStore } from '../store/useSettingsStore';
import { TrackArtwork } from './TrackArtwork';

interface Props {
  isPlaying: boolean;
  artworkUri?: string;
  size?: number;
  mode?: 'vinyl' | 'card';
  glowColor?: string;
}

export const AnimatedVinyl: React.FC<Props> = ({
  isPlaying,
  artworkUri,
  size = 280,
  mode = 'vinyl',
  glowColor,
}) => {
  const { colors } = useTheme();
  const reduceMotion = useSettingsStore((s) => s.reduceMotion);
  const styles = useMemo(() => createStyles(colors), [colors]);
  const rotateAnim = useRef(new Animated.Value(0)).current;
  const scaleAnim = useRef(new Animated.Value(0.95)).current;
  const rotationLoop = useRef<Animated.CompositeAnimation | null>(null);

  useEffect(() => {
    if (reduceMotion) {
      // Settings > Interface > Réduire les animations: skip the decorative
      // spin/scale entirely rather than just letting it keep running.
      if (rotationLoop.current) {
        rotationLoop.current.stop();
      }
      scaleAnim.setValue(1);
      return;
    }

    if (isPlaying) {
      // Start or resume rotation
      rotationLoop.current = Animated.loop(
        Animated.timing(rotateAnim, {
          toValue: 1,
          duration: 12000,
          easing: Easing.linear,
          useNativeDriver: true,
        })
      );
      rotationLoop.current.start();

      Animated.spring(scaleAnim, {
        toValue: 1,
        friction: 5,
        tension: 40,
        useNativeDriver: true,
      }).start();
    } else {
      if (rotationLoop.current) {
        rotationLoop.current.stop();
      }
      Animated.spring(scaleAnim, {
        toValue: 0.92,
        friction: 5,
        tension: 40,
        useNativeDriver: true,
      }).start();
    }
  }, [isPlaying, reduceMotion, rotateAnim, scaleAnim]);

  const spin = rotateAnim.interpolate({
    inputRange: [0, 1],
    outputRange: ['0deg', '360deg'],
  });

  const glow = glowColor || colors.primaryGlow;

  if (mode === 'card') {
    return (
      <View style={[styles.cardContainer, { width: size, height: size }]}>
        <View style={[styles.glowOuter, { backgroundColor: glow }]} />
        <View style={[styles.glowInner, { backgroundColor: glow }]} />
        <Animated.View
          style={[
            styles.cardWrapper,
            {
              transform: [{ scale: scaleAnim }],
            },
          ]}
        >
          <TrackArtwork uri={artworkUri} style={styles.cardImage} iconSize={size * 0.3} />
        </Animated.View>
      </View>
    );
  }

  // Vinyl Mode
  return (
    <View style={[styles.vinylOuter, { width: size, height: size }]}>
      {/* Dynamic Ambient Glow Behind Vinyl — two stacked, differently-sized/
          opacity circles fake a soft radial falloff without a blur filter
          (see the styles below for why a real blur isn't used). */}
      <View style={[styles.glowOuter, { backgroundColor: glow }]} />
      <View style={[styles.glowInner, { backgroundColor: glow }]} />

      <Animated.View
        style={[
          styles.vinylDisc,
          {
            width: size,
            height: size,
            borderRadius: size / 2,
            transform: [{ rotate: spin }, { scale: scaleAnim }],
          },
        ]}
      >
        {/* Grooves */}
        <View style={[styles.groove, { width: size * 0.85, height: size * 0.85, borderRadius: (size * 0.85) / 2 }]} />
        <View style={[styles.groove, { width: size * 0.7, height: size * 0.7, borderRadius: (size * 0.7) / 2 }]} />

        {/* Center Artwork */}
        <View
          style={[
            styles.centerArtworkWrapper,
            {
              width: size * 0.5,
              height: size * 0.5,
              borderRadius: (size * 0.5) / 2,
            },
          ]}
        >
          <TrackArtwork uri={artworkUri} style={styles.centerImage} iconSize={size * 0.15} />
          {/* Vinyl center spindle hole */}
          <View style={styles.spindleHole} />
        </View>
      </Animated.View>
    </View>
  );
};

function createStyles(colors: ColorTokens) {
  return StyleSheet.create({
    cardContainer: {
      alignItems: 'center',
      justifyContent: 'center',
      alignSelf: 'center',
    },
    cardWrapper: {
      width: '100%',
      height: '100%',
      borderRadius: borderRadius.xxl,
      overflow: 'hidden',
      borderWidth: 1.5,
      borderColor: colors.borderGlass,
      ...shadows.soft,
    },
    cardImage: {
      width: '100%',
      height: '100%',
    },
    vinylOuter: {
      alignItems: 'center',
      justifyContent: 'center',
      alignSelf: 'center',
    },
    // Two concentric, semi-transparent circles instead of a CSS blur filter:
    // `filter: 'blur()'` needs React Native's New Architecture (Fabric),
    // which this app runs without (disabled — a known crash with
    // react-native-track-player, see android/gradle.properties). Without
    // it the filter silently has no effect, leaving a flat-edged disc
    // instead of a glow. Layering a larger, dimmer circle behind a smaller,
    // brighter one fakes the same soft radial falloff with plain opacity.
    glowOuter: {
      position: 'absolute',
      width: '95%',
      height: '95%',
      borderRadius: 9999,
      opacity: 0.25,
    },
    glowInner: {
      position: 'absolute',
      width: '60%',
      height: '60%',
      borderRadius: 9999,
      opacity: 0.5,
    },
    // The vinyl disc itself stays a dark physical-media black in both themes —
    // only the glow/border around it (above) follows Light/Dark/System.
    vinylDisc: {
      backgroundColor: '#0F121A',
      borderWidth: 4,
      borderColor: '#1F2636',
      alignItems: 'center',
      justifyContent: 'center',
      ...shadows.soft,
    },
    groove: {
      position: 'absolute',
      borderWidth: 1,
      borderColor: 'rgba(255, 255, 255, 0.05)',
    },
    centerArtworkWrapper: {
      overflow: 'hidden',
      borderWidth: 4,
      borderColor: '#080A0F',
      alignItems: 'center',
      justifyContent: 'center',
    },
    centerImage: {
      width: '100%',
      height: '100%',
    },
    spindleHole: {
      position: 'absolute',
      width: 18,
      height: 18,
      borderRadius: 9,
      backgroundColor: '#080A0F',
      borderWidth: 2,
      borderColor: 'rgba(255, 255, 255, 0.2)',
    },
  });
}
