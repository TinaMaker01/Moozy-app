import React, { useMemo } from 'react';
import {
  Modal,
  StyleSheet,
  Text,
  TouchableOpacity,
  TouchableWithoutFeedback,
  View,
} from 'react-native';
import {
  CornerDownRight,
  Heart,
  ListMusic,
  ListPlus,
  ListX,
  Play,
  X,
} from 'lucide-react-native';
import { borderRadius, ColorTokens, shadows, typography } from '../theme';
import { useTheme } from '../theme/ThemeContext';
import { useMusicStore } from '../store/useMusicStore';
import { useToastStore } from '../store/useToastStore';
import { Track } from '../types/music';
import { TrackArtwork } from './TrackArtwork';
import { EmptyState } from './states/EmptyState';

interface Props {
  track: Track | null;
  visible: boolean;
  onClose: () => void;
  /** Set when opened from within a specific playlist's own screen, to offer "remove from this playlist". */
  playlistContext?: { playlistId: string };
}

export const TrackOptionsModal: React.FC<Props> = ({
  track,
  visible,
  onClose,
  playlistContext,
}) => {
  const { colors } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const [choosingPlaylist, setChoosingPlaylist] = React.useState(false);
  const favorites = useMusicStore((s) => s.favorites);
  const playlists = useMusicStore((s) => s.playlists);
  const toggleFavorite = useMusicStore((s) => s.toggleFavorite);
  const playNextTrack = useMusicStore((s) => s.playNextTrack);
  const addToQueue = useMusicStore((s) => s.addToQueue);
  const addTrackToPlaylist = useMusicStore((s) => s.addTrackToPlaylist);
  const removeTrackFromPlaylist = useMusicStore((s) => s.removeTrackFromPlaylist);
  const playTrack = useMusicStore((s) => s.playTrack);
  const showToast = useToastStore((s) => s.showToast);

  // Reset the sub-view whenever a different track is opened, so the modal
  // doesn't reopen mid-way through a previous "add to playlist" pick.
  React.useEffect(() => {
    setChoosingPlaylist(false);
  }, [track?.id]);

  if (!track) {
    return null;
  }

  const isFavorite = favorites.includes(track.id);

  const handlePlayNow = () => {
    playTrack(track);
    onClose();
  };

  const handlePlayNext = () => {
    playNextTrack(track);
    showToast('Sera lu juste après');
    onClose();
  };

  const handleAddToQueue = () => {
    addToQueue(track);
    showToast('Ajouté à la file d’attente');
    onClose();
  };

  const handleToggleFav = () => {
    // isFavorite reflects the state *before* this toggle, so the message
    // below describes the action just taken, matching the row's own label
    // above ("Retirer…" is shown precisely when isFavorite is true).
    toggleFavorite(track.id);
    showToast(isFavorite ? 'Retiré des Coups de Cœur' : 'Ajouté aux Coups de Cœur');
    onClose();
  };

  const handleAddToPlaylist = (playlistId: string, playlistName: string) => {
    addTrackToPlaylist(playlistId, track.id);
    showToast(`Ajouté à « ${playlistName} »`);
    onClose();
  };

  const handleRemoveFromPlaylist = () => {
    if (playlistContext) {
      removeTrackFromPlaylist(playlistContext.playlistId, track.id);
      showToast('Retiré de la playlist');
    }
    onClose();
  };

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      onRequestClose={onClose}
      statusBarTranslucent
      navigationBarTranslucent
    >
      <TouchableWithoutFeedback onPress={onClose}>
        <View style={styles.backdrop}>
          <TouchableWithoutFeedback>
            <View style={styles.card}>
              {/* Header with track preview */}
              <View style={styles.trackHeader}>
                <TrackArtwork uri={track.artwork} style={styles.artwork} iconSize={20} />
                <View style={styles.headerInfo}>
                  <Text style={styles.title} numberOfLines={1}>
                    {track.title}
                  </Text>
                  <Text style={styles.artist} numberOfLines={1}>
                    {track.artist}
                  </Text>
                </View>
                <TouchableOpacity
                  onPress={onClose}
                  style={styles.closeBtn}
                  hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                  accessibilityRole="button"
                  accessibilityLabel="Fermer"
                >
                  <X size={20} color={colors.textSecondary} />
                </TouchableOpacity>
              </View>

              <View style={styles.divider} />

              {choosingPlaylist ? (
                /* Playlist Picker Sub-view */
                <View style={styles.actionsList}>
                  {playlists.length === 0 ? (
                    <EmptyState
                      title="Aucune playlist"
                      message="Créez-en une depuis la Bibliothèque pour pouvoir y ajouter ce morceau."
                    />
                  ) : (
                    playlists.map((pl) => (
                      <TouchableOpacity
                        key={pl.id}
                        style={styles.actionRow}
                        onPress={() => handleAddToPlaylist(pl.id, pl.name)}
                      >
                        <View style={styles.iconCircle}>
                          <ListMusic size={18} color={colors.accent} />
                        </View>
                        <Text style={styles.actionText} numberOfLines={1}>
                          {pl.name}
                        </Text>
                      </TouchableOpacity>
                    ))
                  )}
                </View>
              ) : (
                /* Action List */
                <View style={styles.actionsList}>
                  <TouchableOpacity
                    style={styles.actionRow}
                    onPress={handlePlayNow}
                  >
                    <View style={styles.iconCircle}>
                      <Play size={18} color={colors.primaryLight} />
                    </View>
                    <Text style={styles.actionText}>Écouter immédiatement</Text>
                  </TouchableOpacity>

                  <TouchableOpacity
                    style={styles.actionRow}
                    onPress={handlePlayNext}
                  >
                    <View style={styles.iconCircle}>
                      <CornerDownRight size={18} color={colors.secondary} />
                    </View>
                    <Text style={styles.actionText}>Lire juste après</Text>
                  </TouchableOpacity>

                  <TouchableOpacity
                    style={styles.actionRow}
                    onPress={handleAddToQueue}
                  >
                    <View style={styles.iconCircle}>
                      <ListPlus size={18} color={colors.primaryLight} />
                    </View>
                    <Text style={styles.actionText}>Ajouter à la file d'attente</Text>
                  </TouchableOpacity>

                  <TouchableOpacity
                    style={styles.actionRow}
                    onPress={() => setChoosingPlaylist(true)}
                  >
                    <View style={styles.iconCircle}>
                      <ListMusic size={18} color={colors.accent} />
                    </View>
                    <Text style={styles.actionText}>Ajouter à une playlist</Text>
                  </TouchableOpacity>

                  <TouchableOpacity
                    style={styles.actionRow}
                    onPress={handleToggleFav}
                  >
                    <View style={styles.iconCircle}>
                      <Heart
                        size={18}
                        color={isFavorite ? colors.accent : colors.textSecondary}
                        fill={isFavorite ? colors.accent : 'transparent'}
                      />
                    </View>
                    <Text style={styles.actionText}>
                      {isFavorite ? 'Retirer des Coups de Cœur' : 'Ajouter aux Coups de Cœur'}
                    </Text>
                  </TouchableOpacity>

                  {playlistContext && (
                    <TouchableOpacity
                      style={styles.actionRow}
                      onPress={handleRemoveFromPlaylist}
                    >
                      <View style={styles.iconCircle}>
                        <ListX size={18} color={colors.error} />
                      </View>
                      <Text style={[styles.actionText, { color: colors.error }]}>
                        Retirer de cette playlist
                      </Text>
                    </TouchableOpacity>
                  )}
                </View>
              )}
            </View>
          </TouchableWithoutFeedback>
        </View>
      </TouchableWithoutFeedback>
    </Modal>
  );
};

function createStyles(colors: ColorTokens) {
  return StyleSheet.create({
    backdrop: {
      flex: 1,
      backgroundColor: 'rgba(0, 0, 0, 0.75)',
      justifyContent: 'flex-end',
    },
    card: {
      backgroundColor: colors.surfaceCard,
      borderTopLeftRadius: borderRadius.xxl,
      borderTopRightRadius: borderRadius.xxl,
      padding: 20,
      borderWidth: 1,
      borderColor: colors.borderGlass,
      ...shadows.soft,
    },
    trackHeader: {
      flexDirection: 'row',
      alignItems: 'center',
    },
    artwork: {
      width: 48,
      height: 48,
      borderRadius: borderRadius.md,
      backgroundColor: colors.surface,
    },
    headerInfo: {
      flex: 1,
      marginLeft: 12,
    },
    title: {
      ...typography.bodyLarge,
      color: colors.text,
      fontSize: 15,
      fontWeight: '700',
    },
    artist: {
      ...typography.bodySmall,
      color: colors.textSecondary,
      fontSize: 12,
      marginTop: 2,
    },
    closeBtn: {
      padding: 6,
    },
    divider: {
      height: 1,
      backgroundColor: colors.divider,
      marginVertical: 16,
    },
    actionsList: {
      gap: 12,
      marginBottom: 12,
    },
    actionRow: {
      flexDirection: 'row',
      alignItems: 'center',
      paddingVertical: 8,
    },
    iconCircle: {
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
    actionText: {
      ...typography.bodyLarge,
      color: colors.text,
      fontSize: 14,
      fontWeight: '500',
    },
  });
}

export default TrackOptionsModal;
