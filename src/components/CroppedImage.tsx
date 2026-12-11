import { useState } from 'react';
import type { ReactNode } from 'react';
import {
  View, Image, StyleSheet, LayoutChangeEvent,
} from 'react-native';
import type { StyleProp, ViewStyle } from 'react-native';
import { isUsableCrop, cropLayout } from '../lib/photoCrop';
import type { PhotoCrop } from '../lib/photoCrop';

/**
 * A photo drawn with the framing its owner chose.
 *
 * Nothing is re-encoded when somebody crops a banner -- that needs
 * expo-image-manipulator, a native module, and so a new development build.
 * The framing is stored as a rectangle in fractions of the source and
 * applied here, so this has to stand in for <Image resizeMode="cover"> and
 * for <ImageBackground> at every place a croppable photo is drawn.
 *
 * With no crop, or a crop that did not survive storage, it is exactly the
 * plain cover-fitted image those call sites had before. A banner from before
 * any of this existed looks the way it always did.
 */
export function CroppedImage({ uri, crop, style, children, accessibilityLabel }: {
  uri: string;
  crop?: PhotoCrop | null;
  style?: StyleProp<ViewStyle>;
  /** Drawn over the photo, the way ImageBackground's children are. */
  children?: ReactNode;
  accessibilityLabel?: string;
}) {
  const [box, setBox] = useState({ w: 0, h: 0 });
  const usable = isUsableCrop(crop) ? crop : null;

  if (!usable) {
    return (
      <View style={[style, s.clip]}>
        <Image
          source={{ uri }}
          style={StyleSheet.absoluteFill}
          resizeMode="cover"
          accessibilityLabel={accessibilityLabel}
        />
        {children}
      </View>
    );
  }

  const onLayout = (e: LayoutChangeEvent) => {
    const { width, height } = e.nativeEvent.layout;
    if (width !== box.w || height !== box.h) setBox({ w: width, h: height });
  };
  const at = box.w > 0 && box.h > 0 ? cropLayout(usable, box.w, box.h) : null;

  return (
    <View style={[style, s.clip]} onLayout={onLayout}>
      {/* `stretch` rather than `cover` on purpose. cropLayout already hands
          back a box with the source's own proportions, so there is nothing
          left to fit -- asking for cover here would crop the crop. */}
      {!!at && (
        <Image
          source={{ uri }}
          style={{
            position: 'absolute',
            left: at.left, top: at.top, width: at.width, height: at.height,
          }}
          resizeMode="stretch"
          accessibilityLabel={accessibilityLabel}
        />
      )}
      {children}
    </View>
  );
}

const s = StyleSheet.create({ clip: { overflow: 'hidden' } });
