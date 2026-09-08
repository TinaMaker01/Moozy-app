import React, { useCallback, useMemo, useState } from 'react';
import {
  Alert,
  FlatList,
  Modal,
  StyleSheet,
  Text,
  TouchableOpacity,
  TouchableWithoutFeedback,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useNavigation, useRoute, RouteProp } from '@react-navigation/native';
import {
  ChevronDown,
  ChevronLeft,
  ChevronUp,
  MoreVertical,
  Pencil,
  Play,
  Shuffle,
  Trash2,
  X,
} from 'lucide-react-native';
import { borderRadius, ColorTokens, shadows, typography } from '../theme';
import { useTheme } from '../theme/ThemeContext';
import { useMusicStore } from '../store/useMusicStore';
import { useToastStore } from '../store/useToastStore';
import { RootStackParamList } from '../types/navigation';
import { Track } from '../types/music';
import { MusicListItem } from '../components/MusicListItem';
import { PlaylistFormModal } from '../components/PlaylistFormModal';
import { TrackArtwork } from '../components/TrackArtwork';
import { TrackOptionsModal } from '../components/TrackOptionsModal';
import { EmptyState } from '../components/states/EmptyState';
import { useHoldRepeat } from '../hooks/useHoldRepeat';

type PlaylistDetailRouteProp = RouteProp<RootStackParamList, 'PlaylistDetail'>;

/** Re-reads the playlist fresh from the store by id every call, rather than
 * closing over a render's `index` — needed so useHoldRepeat's repeated
 * calls (see below) each move one more step instead of repeating the same
 * stale position. */
function moveTrackByOne(playlistId: string, trackId: string, direction: 'up' | 'down') {
  const state = useMusicStore.getState();
  const playlist = state.playlists.find((p) => p.id === playlistId);
  if (!playlist) {
    return;
  }
  const idx = playlist.trackIds.indexOf(trackId);
  if (idx < 0) {
    return;
  }
  const targetIdx = direction === 'up' ? idx - 1 : idx + 1;
  if (targetIdx < 0 || targetIdx >= playlist.trackIds.length) {
    return;
  }
  state.reorderPlaylistTracks(playlistId, idx, targetIdx);
}

interface ReorderableTrackRowProps {
  playlistId: string;
  track: Track;
  isFirst: boolean;
  isLast: boolean;
  isActive: boolean;
  onPress: () => void;
  onOptionsPress: () => void;
  colors: ColorTokens;
  styles: ReturnType<typeof createStyles>;
}

/**
 * One playlist row, with press-and-hold-to-repeat reorder buttons (see
 * useHoldRepeat) — moving a track far up or down a long playlist no longer
 * takes one tap per position crossed.
 */
function ReorderableTrackRow({
  playlistId,
  track,
  isFirst,
  isLast,
  isActive,
  onPress,
  onOptionsPress,
  colors,
  styles,
}: ReorderableTrackRowProps) {
  const moveUp = useCallback(
    () => moveTrackByOne(playlistId, track.id, 'up'),
    [playlistId, track.id]
  );
  const moveDown = useCallback(
    () => moveTrackByOne(playlistId, track.id, 'down'),
    [playlistId, track.id]
  );
  const holdUp = useHoldRepeat(moveUp);
  const holdDown = useHoldRepeat(moveDown);

  return (
    <View style={styles.trackRow}>
      <View style={styles.trackRowContent}>
        <MusicListItem
          track={track}
          isActive={isActive}
          onPress={onPress}
          onOptionsPress={onOptionsPress}
        />
      </View>
      <View style={styles.reorderControls}>
        <TouchableOpacity
          style={[styles.reorderBtn, isFirst && styles.reorderBtnDisabled]}
          disabled={isFirst}
          onPress={moveUp}
          onPressIn={holdUp.onPressIn}
          onPressOut={holdUp.onPressOut}
          accessibilityRole="button"
          accessibilityLabel="Déplacer vers le haut — maintenir pour déplacer plusieurs fois"
        >
          <ChevronUp size={16} color={isFirst ? colors.border : colors.textSecondary} />
        </TouchableOpacity>
        <TouchableOpacity
          style={[styles.reorderBtn, isLast && styles.reorderBtnDisabled]}
          disabled={isLast}
          onPress={moveDown}
          onPressIn={holdDown.onPressIn}
          onPressOut={holdDown.onPressOut}
          accessibilityRole="button"
          accessibilityLabel="Déplacer vers le bas — maintenir pour déplacer plusieurs fois"
        >
          <ChevronDown size={16} color={isLast ? colors.border : colors.textSecondary} />
        </TouchableOpacity>
      </View>
    </View>
  );
}

export const PlaylistDetailScreen: React.FC = () => {
  const insets = useSafeAreaInsets();
  const navigation = useNavigation();
  const route = useRoute<PlaylistDetailRouteProp>();
  const { playlistId } = route.params;
  const { colors } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const [renameModalVisible, setRenameModalVisible] = useState(false);
  const [optionsSheetVisible, setOptionsSheetVisible] = useState(false);
  const [selectedOptionTrack, setSelectedOptionTrack] = useState<Track | null>(null);

  const tracks = useMusicStore((s) => s.tracks);
  const currentTrack = useMusicStore((s) => s.currentTrack);
  const playTrack = useMusicStore((s) => s.playTrack);
  const deletePlaylist = useMusicStore((s) => s.deletePlaylist);
  const renamePlaylist = useMusicStore((s) => s.renamePlaylist);
  const showToast = useToastStore((s) => s.showToast);
  // Looked up live by id (rather than passed as a route param snapshot) so
  // a rename or a track added/removed elsewhere shows up immediately here.
  const playlist = useMusicStore((s) => s.playlists.find((p) => p.id === playlistId));

  // Mapped from trackIds (preserving playlist order) rather than filtering
  // the library array — filtering would silently follow the library's own
  // order and make reordering below have no visible effect. A trackId
  // whose track was removed from the device is skipped rather than
  // crashing on a lookup miss.
  const playlistTracks = useMemo(() => {
    if (!playlist) {
      return [];
    }
    const trackMap = new Map(tracks.map((t) => [t.id, t]));
    return playlist.trackIds
      .map((id) => trackMap.get(id))
      .filter((t): t is Track => !!t);
  }, [tracks, playlist]);

  if (!playlist) {
    return (
      <View style={[styles.screen, { paddingTop: insets.top }]}>
        <View style={styles.header}>
          <TouchableOpacity
            style={styles.backBtn}
            onPress={() => navigation.goBack()}
            hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}
            accessibilityRole="button"
            accessibilityLabel="Retour"
          >
            <ChevronLeft size={24} color={colors.text} />
          </TouchableOpacity>
          <Text style={styles.headerTitle}>Playlist</Text>
          <View style={styles.placeholderBtn} />
        </View>
        <EmptyState
          title="Playlist introuvable"
          message="Elle a peut-être été supprimée."
        />
      </View>
    );
  }

  const handlePlayAll = () => {
    if (playlistTracks.length > 0) {
      playTrack(playlistTracks[0], playlistTracks);
    }
  };

  const handleShufflePlay = () => {
    if (playlistTracks.length > 0) {
      const shuffled = [...playlistTracks].sort(() => Math.random() - 0.5);
      playTrack(shuffled[0], shuffled);
    }
  };

  const handleDelete = () => {
    Alert.alert(
      'Supprimer la playlist ?',
      `« ${playlist.name} » sera définitivement supprimée. Les morceaux eux-mêmes ne sont pas affectés.`,
      [
        { text: 'Annuler', style: 'cancel' },
        {
          text: 'Supprimer',
          style: 'destructive',
          onPress: async () => {
            await deletePlaylist(playlist.id);
            showToast('Playlist supprimée');
            navigation.goBack();
          },
        },
      ]
    );
  };

  const handleRenameFromSheet = () => {
    setOptionsSheetVisible(false);
    setRenameModalVisible(true);
  };

  const handleDeleteFromSheet = () => {
    setOptionsSheetVisible(false);
    // Still confirmed via the native alert — a plain yes/no confirmation
    // before a destructive, irreversible action, same as elsewhere in the
    // app (Settings' reset/clear-cache prompts). It's the *list* of
    // options (Renommer/Supprimer) that used to be a native alert too,
    // which is what broke visual consistency with every other options
    // menu in the app (see the sheet above instead).
    handleDelete();
  };

  return (
    <View style={[styles.screen, { paddingTop: insets.top }]}>
      {/* Top Header */}
      <View style={styles.header}>
        <TouchableOpacity
          style={styles.backBtn}
          onPress={() => navigation.goBack()}
          hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}
          accessibilityRole="button"
          accessibilityLabel="Retour"
        >
          <ChevronLeft size={24} color={colors.text} />
        </TouchableOpacity>
        <Text style={styles.headerTitle} numberOfLines={1}>
          {playlist.name}
        </Text>
        <TouchableOpacity
          style={styles.backBtn}
          onPress={() => setOptionsSheetVisible(true)}
          hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}
          accessibilityRole="button"
          accessibilityLabel="Options de la playlist"
        >
          <MoreVertical size={20} color={colors.text} />
        </TouchableOpacity>
      </View>

      <FlatList
        data={playlistTracks}
        keyExtractor={(item) => item.id}
        contentContainerStyle={styles.listContent}
        ListHeaderComponent={
          <View style={styles.heroSection}>
            <TrackArtwork uri={playlist.artwork} style={styles.artwork} iconSize={48} />
            <Text style={styles.playlistTitle}>{playlist.name}</Text>
            {playlist.description && (
              <Text style={styles.playlistDesc}>{playlist.description}</Text>
            )}
            <Text style={styles.trackCount}>
              {playlistTracks.length} morceau(x)
            </Text>

            {/* Action Buttons */}
            <View style={styles.actionsRow}>
              <TouchableOpacity
                style={styles.playAllBtn}
                onPress={handlePlayAll}
              >
                <Play size={18} color="#FFF" fill="#FFF" />
                <Text style={styles.playAllText}>Tout Lire</Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={styles.shuffleBtn}
                onPress={handleShufflePlay}
              >
                <Shuffle size={18} color={colors.textSecondary} />
                <Text style={styles.shuffleText}>Aléatoire</Text>
              </TouchableOpacity>
            </View>
          </View>
        }
        ListEmptyComponent={
          <View style={styles.emptyState}>
            <Text style={styles.emptyText}>Aucun morceau dans cette playlist.</Text>
          </View>
        }
        renderItem={({ item, index }) => (
          <ReorderableTrackRow
            playlistId={playlist.id}
            track={item}
            isFirst={index === 0}
            isLast={index === playlistTracks.length - 1}
            isActive={currentTrack?.id === item.id}
            onPress={() => playTrack(item, playlistTracks)}
            onOptionsPress={() => setSelectedOptionTrack(item)}
            colors={colors}
            styles={styles}
          />
        )}
      />

      {/* Options sheet — used to be a native Alert.alert action list, which
          broke visual consistency with every other options menu in the app
          (TrackOptionsModal, QueueModal, the Library selector sheets). Same
          card convention as those: dark backdrop, rounded top corners,
          header + close, divider, one row per action. */}
      <Modal
        visible={optionsSheetVisible}
        transparent
        animationType="fade"
        onRequestClose={() => setOptionsSheetVisible(false)}
        statusBarTranslucent
        navigationBarTranslucent
      >
        <TouchableWithoutFeedback onPress={() => setOptionsSheetVisible(false)}>
          <View style={styles.sheetBackdrop}>
            <TouchableWithoutFeedback>
              <View style={styles.sheetCard}>
                <View style={styles.sheetHeader}>
                  <Text style={styles.sheetTitle} numberOfLines={1}>
                    {playlist.name}
                  </Text>
                  <TouchableOpacity
                    onPress={() => setOptionsSheetVisible(false)}
                    hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                    accessibilityRole="button"
                    accessibilityLabel="Fermer"
                  >
                    <X size={20} color={colors.textSecondary} />
                  </TouchableOpacity>
                </View>
                <View style={styles.sheetDivider} />

                <View style={styles.sheetRowsList}>
                  <TouchableOpacity style={styles.sheetRow} onPress={handleRenameFromSheet}>
                    <View style={styles.sheetIconCircle}>
                      <Pencil size={18} color={colors.primaryLight} />
                    </View>
                    <Text style={styles.sheetLabel}>Renommer</Text>
                  </TouchableOpacity>

                  <TouchableOpacity style={styles.sheetRow} onPress={handleDeleteFromSheet}>
                    <View style={styles.sheetIconCircle}>
                      <Trash2 size={18} color={colors.error} />
                    </View>
                    <Text style={[styles.sheetLabel, { color: colors.error }]}>Supprimer</Text>
                  </TouchableOpacity>
                </View>
              </View>
            </TouchableWithoutFeedback>
          </View>
        </TouchableWithoutFeedback>
      </Modal>

      <TrackOptionsModal
        track={selectedOptionTrack}
        visible={selectedOptionTrack !== null}
        onClose={() => setSelectedOptionTrack(null)}
        playlistContext={{ playlistId: playlist.id }}
      />

      <PlaylistFormModal
        visible={renameModalVisible}
        onClose={() => setRenameModalVisible(false)}
        title="Renommer la playlist"
        submitLabel="Enregistrer"
        initialName={playlist.name}
        initialDescription={playlist.description}
        onSubmit={(name, description) => {
          renamePlaylist(playlist.id, name, description);
          showToast('Playlist renommée');
        }}
      />
    </View>
  );
};

function createStyles(colors: ColorTokens) {
  return StyleSheet.create({
    screen: {
      flex: 1,
      backgroundColor: colors.background,
    },
    header: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      paddingHorizontal: 16,
      paddingVertical: 10,
    },
    backBtn: {
      width: 38,
      height: 38,
      borderRadius: 19,
      backgroundColor: colors.surfaceCard,
      alignItems: 'center',
      justifyContent: 'center',
      borderWidth: 1,
      borderColor: colors.borderGlass,
    },
    placeholderBtn: {
      width: 38,
    },
    sheetBackdrop: {
      flex: 1,
      backgroundColor: 'rgba(0, 0, 0, 0.75)',
      justifyContent: 'flex-end',
    },
    sheetCard: {
      backgroundColor: colors.surfaceCard,
      borderTopLeftRadius: borderRadius.xxl,
      borderTopRightRadius: borderRadius.xxl,
      padding: 20,
      borderWidth: 1,
      borderColor: colors.borderGlass,
      ...shadows.soft,
    },
    sheetHeader: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
    },
    sheetTitle: {
      ...typography.h3,
      color: colors.text,
      fontSize: 16,
      flex: 1,
      marginRight: 12,
    },
    sheetDivider: {
      height: 1,
      backgroundColor: colors.divider,
      marginVertical: 16,
    },
    sheetRowsList: {
      gap: 4,
      marginBottom: 8,
    },
    sheetRow: {
      flexDirection: 'row',
      alignItems: 'center',
      paddingVertical: 8,
    },
    sheetIconCircle: {
      width: 38,
      height: 38,
      borderRadius: 19,
      backgroundColor: colors.surface,
      alignItems: 'center',
      justifyContent: 'center',
      marginRight: 14,
      borderWidth: 1,
      borderColor: colors.border,
    },
    sheetLabel: {
      ...typography.bodyLarge,
      color: colors.text,
      fontSize: 14,
      fontWeight: '500',
    },
    headerTitle: {
      ...typography.h2,
      color: colors.text,
      fontSize: 17,
      flex: 1,
      textAlign: 'center',
      marginHorizontal: 8,
    },
    listContent: {
      paddingBottom: 120,
    },
    heroSection: {
      alignItems: 'center',
      paddingVertical: 20,
      paddingHorizontal: 24,
    },
    artwork: {
      width: 180,
      height: 180,
      borderRadius: borderRadius.xl,
      backgroundColor: colors.surfaceCard,
      marginBottom: 16,
      ...shadows.soft,
    },
    playlistTitle: {
      ...typography.hero,
      color: colors.text,
      fontSize: 22,
      textAlign: 'center',
    },
    playlistDesc: {
      ...typography.bodySmall,
      color: colors.textSecondary,
      textAlign: 'center',
      marginTop: 4,
    },
    trackCount: {
      ...typography.caption,
      color: colors.textMuted,
      marginTop: 6,
    },
    actionsRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 12,
      marginTop: 20,
    },
    playAllBtn: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
      backgroundColor: colors.primary,
      paddingHorizontal: 24,
      paddingVertical: 12,
      borderRadius: borderRadius.round,
      ...shadows.glow(colors.primaryGlow),
    },
    playAllText: {
      ...typography.bodyLarge,
      color: '#FFF',
      fontWeight: '700',
      fontSize: 14,
    },
    shuffleBtn: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
      backgroundColor: colors.surfaceCard,
      paddingHorizontal: 20,
      paddingVertical: 12,
      borderRadius: borderRadius.round,
      borderWidth: 1,
      borderColor: colors.borderGlass,
    },
    shuffleText: {
      ...typography.bodyLarge,
      color: colors.textSecondary,
      fontWeight: '600',
      fontSize: 14,
    },
    emptyState: {
      padding: 40,
      alignItems: 'center',
    },
    emptyText: {
      ...typography.bodySmall,
      color: colors.textMuted,
    },
    trackRow: {
      flexDirection: 'row',
      alignItems: 'center',
    },
    trackRowContent: {
      flex: 1,
    },
    reorderControls: {
      marginRight: 12,
    },
    reorderBtn: {
      padding: 4,
    },
    reorderBtnDisabled: {
      opacity: 0.3,
    },
  });
}

export default PlaylistDetailScreen;
