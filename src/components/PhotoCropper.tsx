import { useEffect, useMemo } from 'react';
import {
  View, Text, Modal, TouchableOpacity, StyleSheet, Dimensions,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import {
  Gesture, GestureDetector, GestureHandlerRootView,
} from 'react-native-gesture-handler';
import Animated, {
  useSharedValue, useAnimatedStyle,
} from 'react-native-reanimated';
import { useThemeColors } from '../lib/theme';
import type { ThemeColors } from '../lib/theme';
import { useTranslation } from '../lib/i18n';
import { coverScale, centredOffsets, cropFromFrame } from '../lib/photoCrop';
import type { PhotoCrop } from '../lib/photoCrop';

/** How far in somebody may pinch. Past this the photo is mush anyway. */
const MAX_ZOOM = 6;

/**
 * Pick which part of a photo shows.
 *
 * iOS's own cropper is square and nothing can change that --
 * expo-image-picker says so itself: `aspect` is Android-only, "on iOS the
 * crop rectangle is always a square". So a 16:9 banner picked on an iPhone
 * arrived square and got centre-cut into the slot, and the organiser had no
 * say in which band of their photo survived. This is the missing choice.
 *
 * The frame is the real shape the photo will be drawn in. Drag to move,
 * pinch to zoom; the photo can never be pulled far enough to leave a corner
 * of the frame empty, because an empty corner in a banner looks like a bug
 * and a tight crop only looks like a decision.
 *
 * Nothing is written to disk. It hands back a rectangle in fractions of the
 * source, which CroppedImage applies wherever the photo is drawn -- cropping
 * the file for real needs a native module and so a new build.
 */
export function PhotoCropper({
  visible, uri, sourceWidth, sourceHeight, aspect, title, onCancel, onDone,
}: {
  visible: boolean;
  uri: string;
  /** The picked asset's own pixel size, which ImagePicker reports. */
  sourceWidth: number;
  sourceHeight: number;
  /** The shape the photo will be shown in, e.g. 16 / 9. */
  aspect: number;
  title?: string;
  onCancel: () => void;
  onDone: (crop: PhotoCrop) => void;
}) {
  const c = useThemeColors();
  const s = makeStyles(c);
  const { t, tx } = useTranslation();

  const frame = useMemo(() => {
    const w = Math.min(Dimensions.get('window').width - 32, 520);
    return { w, h: w / (aspect > 0 ? aspect : 1) };
  }, [aspect]);

  // The zoomed-out position: the photo just covering the frame, centred.
  const base = useMemo(() => {
    const scale = coverScale(sourceWidth, sourceHeight, frame.w, frame.h);
    const { tx: x, ty: y } = centredOffsets(
      sourceWidth, sourceHeight, frame.w, frame.h, scale,
    );
    return { scale, x, y, w: sourceWidth * scale, h: sourceHeight * scale };
  }, [sourceWidth, sourceHeight, frame.w, frame.h]);

  // Live position. zoom is a multiple of the zoomed-out scale, so 1 is
  // always "just covering" whatever shape the photo is.
  const zoom = useSharedValue(1);
  const offX = useSharedValue(base.x);
  const offY = useSharedValue(base.y);
  const startZoom = useSharedValue(1);
  const startX = useSharedValue(base.x);
  const startY = useSharedValue(base.y);

  // Reset whenever a different photo comes in: a position left over from
  // the last picture would be applied to this one's pixels.
  //
  // In practice the caller mounts this fresh per photo, so the shared values
  // start right anyway. This is here so that staying mounted across photos
  // is not a silent bug waiting for the first caller who does it.
  const resetKey = uri + ':' + sourceWidth + 'x' + sourceHeight + ':' + aspect;
  useEffect(() => {
    zoom.value = 1;
    offX.value = base.x;
    offY.value = base.y;
  }, [resetKey, base.x, base.y]);

  /*
   * The clamp is spelled out here rather than called from src/lib/photoCrop.
   *
   * These run on the UI thread, where only workletised functions may be
   * called, and quietly depending on the babel plugin to reach across a
   * module boundary is not something that can be checked without a device.
   * photoCrop.clampOffset is the same four lines and is the tested one; it
   * is what computes the rectangle that is actually saved, below, on the
   * JavaScript side where there is no question.
   */
  const pan = Gesture.Pan()
    .onStart(() => {
      'worklet';
      startX.value = offX.value;
      startY.value = offY.value;
    })
    .onUpdate(e => {
      'worklet';
      const dispW = base.w * zoom.value;
      const dispH = base.h * zoom.value;
      const nx = startX.value + e.translationX;
      const ny = startY.value + e.translationY;
      offX.value = dispW <= frame.w
        ? (frame.w - dispW) / 2
        : Math.min(0, Math.max(frame.w - dispW, nx));
      offY.value = dispH <= frame.h
        ? (frame.h - dispH) / 2
        : Math.min(0, Math.max(frame.h - dispH, ny));
    });

  const pinch = Gesture.Pinch()
    .onStart(() => {
      'worklet';
      startZoom.value = zoom.value;
      startX.value = offX.value;
      startY.value = offY.value;
    })
    .onUpdate(e => {
      'worklet';
      const next = Math.min(MAX_ZOOM, Math.max(1, startZoom.value * e.scale));
      const ratio = next / startZoom.value;
      // Hold the point between the fingers still while the photo grows
      // under it, which is what makes a pinch feel like a pinch.
      const nx = e.focalX - (e.focalX - startX.value) * ratio;
      const ny = e.focalY - (e.focalY - startY.value) * ratio;
      const dispW = base.w * next;
      const dispH = base.h * next;
      zoom.value = next;
      offX.value = dispW <= frame.w
        ? (frame.w - dispW) / 2
        : Math.min(0, Math.max(frame.w - dispW, nx));
      offY.value = dispH <= frame.h
        ? (frame.h - dispH) / 2
        : Math.min(0, Math.max(frame.h - dispH, ny));
    });

  const gesture = Gesture.Simultaneous(pan, pinch);

  // transformOrigin keeps the arithmetic honest: with the corner as the
  // origin, the photo's top-left lands exactly on (offX, offY) and its size
  // is exactly base * zoom, which is what cropFromFrame is given below.
  const imgStyle = useAnimatedStyle(() => ({
    transform: [
      { translateX: offX.value },
      { translateY: offY.value },
      { scale: zoom.value },
    ],
  }));

  function save() {
    onDone(cropFromFrame({
      srcW: sourceWidth,
      srcH: sourceHeight,
      frameW: frame.w,
      frameH: frame.h,
      scale: base.scale * zoom.value,
      tx: offX.value,
      ty: offY.value,
    }));
  }

  function reset() {
    zoom.value = 1;
    offX.value = base.x;
    offY.value = base.y;
  }

  return (
    <Modal visible={visible} animationType="slide" onRequestClose={onCancel}>
      {/* Required for gestures inside a Modal on iOS: the root view outside
          it does not reach in. */}
      <GestureHandlerRootView style={s.root}>
        <View style={s.hdr}>
          <TouchableOpacity style={s.hdrBtn} onPress={onCancel}>
            <Ionicons name="close" size={22} color="#fff" />
          </TouchableOpacity>
          <Text style={s.hdrTitle} numberOfLines={1}>
            {title || tx('Position your photo')}
          </Text>
          <TouchableOpacity style={s.hdrBtn} onPress={reset}>
            <Ionicons name="refresh" size={20} color="#fff" />
          </TouchableOpacity>
        </View>

        <View style={s.stage}>
          <GestureDetector gesture={gesture}>
            <View style={[s.frame, { width: frame.w, height: frame.h }]}>
              <Animated.Image
                source={{ uri }}
                style={[
                  {
                    position: 'absolute',
                    left: 0,
                    top: 0,
                    width: base.w,
                    height: base.h,
                    transformOrigin: 'top left',
                  },
                  imgStyle,
                ]}
                resizeMode="stretch"
              />
            </View>
          </GestureDetector>
          <Text style={s.hint}>{tx('Drag to move. Pinch to zoom.')}</Text>
        </View>

        <View style={s.footer}>
          <TouchableOpacity style={s.useBtn} onPress={save}>
            <Text style={s.useTxt}>{tx('Use this photo')}</Text>
          </TouchableOpacity>
          <TouchableOpacity style={s.cancelBtn} onPress={onCancel}>
            <Text style={s.cancelTxt}>{t('cancel')}</Text>
          </TouchableOpacity>
        </View>
      </GestureHandlerRootView>
    </Modal>
  );
}

function makeStyles(c: ThemeColors) {
  return StyleSheet.create({
    // Always dark, in both themes. The photo is the subject and the frame
    // edge has to read against whatever is in the picture.
    root: { flex: 1, backgroundColor: '#0b0b0f' },
    hdr: {
      flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
      paddingHorizontal: 12, paddingTop: 52, paddingBottom: 12,
    },
    hdrBtn: {
      width: 40, height: 40, borderRadius: 20, alignItems: 'center',
      justifyContent: 'center', backgroundColor: 'rgba(255,255,255,0.14)',
    },
    hdrTitle: { flex: 1, textAlign: 'center', color: '#fff', fontSize: 16, fontWeight: '700' },
    stage: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 18 },
    frame: {
      overflow: 'hidden', borderRadius: 14,
      borderWidth: 2, borderColor: 'rgba(255,255,255,0.9)',
      backgroundColor: '#000',
    },
    hint: { color: 'rgba(255,255,255,0.65)', fontSize: 13 },
    footer: { padding: 20, paddingBottom: 36, gap: 10 },
    useBtn: {
      backgroundColor: c.gold, borderRadius: 14, paddingVertical: 15,
      alignItems: 'center',
    },
    useTxt: { color: '#1b1b1b', fontSize: 16, fontWeight: '800' },
    cancelBtn: { paddingVertical: 12, alignItems: 'center' },
    cancelTxt: { color: 'rgba(255,255,255,0.75)', fontSize: 15, fontWeight: '600' },
  });
}
