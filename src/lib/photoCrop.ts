/**
 * Choosing which part of a photo shows.
 *
 * iOS gives no choice. expo-image-picker's `aspect` option is Android-only --
 * "on iOS the crop rectangle is always a square" -- so a banner picked on an
 * iPhone arrives square and is then centre-cut into a 16:9 slot, and the
 * organiser has no say in which band of their photo survives.
 *
 * Cropping the file for real needs expo-image-manipulator, which is a native
 * module and so a new development build, which needs the Apple Developer
 * account. So nothing is re-encoded here. The framing is recorded as a
 * rectangle in fractions of the source image and applied wherever the app
 * draws the photo, which is everywhere it appears.
 *
 * All of the arithmetic lives here, with no React and no react-native, so it
 * can be run and checked without a simulator -- the gestures in
 * PhotoCropper are thin on top of it.
 */

/**
 * The chosen rectangle, in fractions of the source image: x and y are the
 * top-left corner, w and h the size, all between 0 and 1.
 *
 * srcAspect (width / height of the original) rides along so a display site
 * can size the image without having measured the file. Without it the only
 * way to draw the crop is to stretch the image to the container, which is
 * wrong the moment a container's shape differs from the crop's by a pixel.
 */
export type PhotoCrop = {
  x: number;
  y: number;
  w: number;
  h: number;
  srcAspect: number;
};

/** Everything finite, inside the image, and with some area to it. */
export function isUsableCrop(c: unknown): c is PhotoCrop {
  if (!c || typeof c !== 'object') return false;
  const v = c as Record<string, unknown>;
  for (const k of ['x', 'y', 'w', 'h', 'srcAspect']) {
    if (typeof v[k] !== 'number' || !Number.isFinite(v[k] as number)) return false;
  }
  const { x, y, w, h, srcAspect } = v as PhotoCrop;
  if (w <= 0 || h <= 0 || srcAspect <= 0) return false;
  // A hair of tolerance: the clamping below lands on the edge exactly, and
  // a crop that round-tripped through JSON can come back a float's width
  // outside it.
  const slack = 1e-6;
  return x >= -slack && y >= -slack && x + w <= 1 + slack && y + h <= 1 + slack;
}

/**
 * The smallest scale at which the image still covers the frame.
 *
 * This is the zoomed-all-the-way-out position, and the floor for pinching:
 * below it a corner of the frame would be empty, and an empty corner in a
 * banner is worse than any crop.
 */
export function coverScale(
  srcW: number, srcH: number, frameW: number, frameH: number,
): number {
  if (srcW <= 0 || srcH <= 0) return 1;
  return Math.max(frameW / srcW, frameH / srcH);
}

/**
 * Hold one axis inside the frame.
 *
 * `offset` is the image's leading edge relative to the frame's, so it runs
 * from frameSize - dispSize (trailing edges flush) up to 0 (leading edges
 * flush). An image smaller than the frame cannot cover it, and centring is
 * the least wrong thing to do with it.
 */
export function clampOffset(
  offset: number, dispSize: number, frameSize: number,
): number {
  if (dispSize <= frameSize) return (frameSize - dispSize) / 2;
  return Math.min(0, Math.max(frameSize - dispSize, offset));
}

/** Where the image sits when it is zoomed out and centred. */
export function centredOffsets(
  srcW: number, srcH: number, frameW: number, frameH: number, scale: number,
): { tx: number; ty: number } {
  return {
    tx: (frameW - srcW * scale) / 2,
    ty: (frameH - srcH * scale) / 2,
  };
}

/**
 * What the cropper hands back: the frame's window onto the source, read off
 * the scale and offset the gestures left behind.
 */
export function cropFromFrame(v: {
  srcW: number; srcH: number;
  frameW: number; frameH: number;
  scale: number; tx: number; ty: number;
}): PhotoCrop {
  const { srcW, srcH, frameW, frameH } = v;
  const floor = coverScale(srcW, srcH, frameW, frameH);
  const scale = Math.max(floor, v.scale);
  const dispW = srcW * scale;
  const dispH = srcH * scale;
  const tx = clampOffset(v.tx, dispW, frameW);
  const ty = clampOffset(v.ty, dispH, frameH);

  // The frame shows source pixels -tx/scale .. (-tx + frameW)/scale.
  const x = -tx / dispW;
  const y = -ty / dispH;
  const w = frameW / dispW;
  const h = frameH / dispH;

  // Never hand out a rectangle that leaves the image, whatever rounding did.
  const cw = Math.min(1, w);
  const ch = Math.min(1, h);
  return {
    x: Math.min(Math.max(0, x), 1 - cw),
    y: Math.min(Math.max(0, y), 1 - ch),
    w: cw,
    h: ch,
    srcAspect: srcW / srcH,
  };
}

/**
 * How to draw a cropped photo in a container of a given size: the size to
 * give the image and where to put its top-left corner, for a parent with
 * overflow hidden.
 *
 * The container's shape is not assumed to match the crop's. A card may draw
 * a banner at a different ratio than the frame it was cropped in, and a
 * stretched face is more obviously wrong than a slightly wider crop, so the
 * image keeps its own proportions, is sized to cover the container, and is
 * positioned on the centre of the chosen rectangle. Where the shapes do
 * agree -- the normal case -- this is the exact crop.
 */
export function cropLayout(
  crop: PhotoCrop, containerW: number, containerH: number,
): { width: number; height: number; left: number; top: number } {
  const srcAspect = crop.srcAspect > 0 ? crop.srcAspect : 1;
  // Big enough that the chosen rectangle covers the container on both axes.
  const widthFromX = containerW / crop.w;
  const widthFromY = (containerH / crop.h) * srcAspect;
  const width = Math.max(widthFromX, widthFromY);
  const height = width / srcAspect;

  const centreX = crop.x + crop.w / 2;
  const centreY = crop.y + crop.h / 2;
  const left = clampOffset(containerW / 2 - centreX * width, width, containerW);
  const top = clampOffset(containerH / 2 - centreY * height, height, containerH);
  return { width, height, left, top };
}
