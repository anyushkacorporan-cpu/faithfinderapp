import test from 'node:test';
import assert from 'node:assert/strict';
import {
  coverScale, clampOffset, centredOffsets, cropFromFrame, cropLayout,
  isUsableCrop,
} from './photoCrop.ts';
import type { PhotoCrop } from './photoCrop.ts';

const near = (a: number, b: number, msg?: string) =>
  assert.ok(Math.abs(a - b) < 1e-6, (msg || 'not near') + ': ' + a + ' vs ' + b);

// A 16:9 frame 360 wide, which is roughly a phone's content width.
const FRAME = { frameW: 360, frameH: 202.5 };

test('a square photo zoomed out fills a wide frame by width', () => {
  // 1000x1000 into 360x202.5: width is the binding axis, so the scale is
  // 0.36 and the photo is 360 wide and 360 tall -- taller than the frame,
  // which is exactly what covering means.
  const s = coverScale(1000, 1000, FRAME.frameW, FRAME.frameH);
  near(s, 0.36);
  near(1000 * s, 360);
  assert.ok(1000 * s > FRAME.frameH, 'the photo does not overflow the frame');
});

test('a very wide photo zoomed out fills a wide frame by height', () => {
  const s = coverScale(4000, 1000, FRAME.frameW, FRAME.frameH);
  near(s, 202.5 / 1000);
  assert.ok(4000 * s > FRAME.frameW);
});

test('the frame can never show empty space', () => {
  // Dragged far past both edges in both directions.
  for (const offset of [-10000, -1, 0, 1, 10000]) {
    const clamped = clampOffset(offset, 500, 360);
    assert.ok(clamped <= 0, 'a gap opened on the leading edge');
    assert.ok(clamped >= 360 - 500, 'a gap opened on the trailing edge');
  }
});

test('an image too small to cover is centred rather than left in a corner', () => {
  near(clampOffset(-999, 200, 360), 80);
  near(clampOffset(999, 200, 360), 80);
});

test('zoomed out and centred, a square photo gives the middle band', () => {
  const srcW = 1000, srcH = 1000;
  const scale = coverScale(srcW, srcH, FRAME.frameW, FRAME.frameH);
  const { tx, ty } = centredOffsets(srcW, srcH, FRAME.frameW, FRAME.frameH, scale);
  const crop = cropFromFrame({ srcW, srcH, ...FRAME, scale, tx, ty });
  // The full width, and a 16:9 slice out of the middle of the height.
  near(crop.x, 0);
  near(crop.w, 1);
  near(crop.h, (202.5 / 360));
  near(crop.y, (1 - 202.5 / 360) / 2);
  near(crop.srcAspect, 1);
  assert.ok(isUsableCrop(crop));
});

test('dragging down keeps the top of the photo instead of its middle', () => {
  const srcW = 1000, srcH = 1000;
  const scale = coverScale(srcW, srcH, FRAME.frameW, FRAME.frameH);
  // ty = 0 puts the top of the image at the top of the frame.
  const crop = cropFromFrame({ srcW, srcH, ...FRAME, scale, tx: 0, ty: 0 });
  near(crop.y, 0, 'the top of the photo was not kept');
  near(crop.x, 0);
});

test('dragging up keeps the bottom of the photo', () => {
  const srcW = 1000, srcH = 1000;
  const scale = coverScale(srcW, srcH, FRAME.frameW, FRAME.frameH);
  const crop = cropFromFrame({ srcW, srcH, ...FRAME, scale, tx: 0, ty: -100000 });
  near(crop.y + crop.h, 1, 'the bottom of the photo was not kept');
});

test('pinching in takes a smaller piece of the photo', () => {
  const srcW = 1000, srcH = 1000;
  const out = coverScale(srcW, srcH, FRAME.frameW, FRAME.frameH);
  const zoomedOut = cropFromFrame({ srcW, srcH, ...FRAME, scale: out, tx: 0, ty: 0 });
  const zoomedIn = cropFromFrame({ srcW, srcH, ...FRAME, scale: out * 2, tx: 0, ty: 0 });
  assert.ok(zoomedIn.w < zoomedOut.w, 'zooming in did not narrow the crop');
  near(zoomedIn.w, zoomedOut.w / 2);
  near(zoomedIn.h, zoomedOut.h / 2);
});

test('pinching out past the floor is refused, not allowed to open a gap', () => {
  const srcW = 1000, srcH = 1000;
  const floor = coverScale(srcW, srcH, FRAME.frameW, FRAME.frameH);
  const crop = cropFromFrame({ srcW, srcH, ...FRAME, scale: floor / 10, tx: 0, ty: 0 });
  // Still the full width: the scale was pulled back up to the floor.
  near(crop.w, 1);
  assert.ok(isUsableCrop(crop));
});

test('a crop never runs off the edge of the photo, however it was dragged', () => {
  const sizes: [number, number][] = [[1000, 1000], [4000, 900], [800, 2400], [1, 1]];
  for (const [srcW, srcH] of sizes) {
    const floor = coverScale(srcW, srcH, FRAME.frameW, FRAME.frameH);
    for (const mul of [1, 1.3, 4]) {
      for (const tx of [-1e6, -37, 0, 1e6]) {
        for (const ty of [-1e6, -37, 0, 1e6]) {
          const crop = cropFromFrame({
            srcW, srcH, ...FRAME, scale: floor * mul, tx, ty,
          });
          assert.ok(isUsableCrop(crop),
            'unusable crop for ' + srcW + 'x' + srcH + ' @' + mul + ' ' + tx + ',' + ty);
          assert.ok(crop.x >= 0 && crop.y >= 0);
          assert.ok(crop.x + crop.w <= 1 + 1e-9);
          assert.ok(crop.y + crop.h <= 1 + 1e-9);
        }
      }
    }
  }
});

test('drawing a crop at the shape it was cropped in reproduces it exactly', () => {
  const srcW = 1000, srcH = 1000;
  const scale = coverScale(srcW, srcH, FRAME.frameW, FRAME.frameH);
  const crop = cropFromFrame({ srcW, srcH, ...FRAME, scale, tx: 0, ty: 0 });
  const out = cropLayout(crop, FRAME.frameW, FRAME.frameH);
  // The same displayed size and the same offsets the cropper had.
  near(out.width, srcW * scale);
  near(out.height, srcH * scale);
  near(out.left, 0);
  near(out.top, 0);
});

test('drawing a crop smaller than the frame it was cropped in still covers', () => {
  // A card draws the same banner at 160 wide.
  const crop: PhotoCrop = { x: 0, y: 0.2, w: 1, h: 0.5625, srcAspect: 1 };
  const out = cropLayout(crop, 160, 90);
  assert.ok(out.width >= 160 - 1e-9, 'a gap on the width');
  assert.ok(out.height >= 90 - 1e-9, 'a gap on the height');
  assert.ok(out.left <= 0 && out.top <= 0);
  assert.ok(out.left + out.width >= 160 - 1e-9);
  assert.ok(out.top + out.height >= 90 - 1e-9);
  // Proportions kept: no stretched faces.
  near(out.width / out.height, crop.srcAspect);
});

test('a container shaped unlike the crop covers without stretching', () => {
  // Cropped 16:9, drawn in a square.
  const crop: PhotoCrop = { x: 0.1, y: 0.1, w: 0.8, h: 0.45, srcAspect: 16 / 9 };
  const out = cropLayout(crop, 300, 300);
  near(out.width / out.height, 16 / 9, 'the image was stretched');
  assert.ok(out.width >= 300 - 1e-9 && out.height >= 300 - 1e-9, 'a gap');
  assert.ok(out.left <= 0 && out.left + out.width >= 300 - 1e-9);
  assert.ok(out.top <= 0 && out.top + out.height >= 300 - 1e-9);
});

test('nonsense never passes for a crop', () => {
  assert.ok(!isUsableCrop(null));
  assert.ok(!isUsableCrop(undefined));
  assert.ok(!isUsableCrop('0,0,1,1'));
  assert.ok(!isUsableCrop({}));
  assert.ok(!isUsableCrop({ x: 0, y: 0, w: 1, h: 1 }), 'srcAspect is required');
  assert.ok(!isUsableCrop({ x: 0, y: 0, w: 0, h: 1, srcAspect: 1 }), 'no area');
  assert.ok(!isUsableCrop({ x: 0.5, y: 0, w: 0.8, h: 1, srcAspect: 1 }), 'runs off the right');
  assert.ok(!isUsableCrop({ x: -0.1, y: 0, w: 0.5, h: 1, srcAspect: 1 }), 'starts off the left');
  assert.ok(!isUsableCrop({ x: 0, y: 0, w: NaN, h: 1, srcAspect: 1 }));
  assert.ok(!isUsableCrop({ x: 0, y: 0, w: 1, h: 1, srcAspect: 0 }));
  // The real thing does.
  assert.ok(isUsableCrop({ x: 0, y: 0, w: 1, h: 1, srcAspect: 1.5 }));
});

test('a crop survives a trip through JSON, which is how it is stored', () => {
  const srcW = 3024, srcH = 4032; // a portrait iPhone photo
  const floor = coverScale(srcW, srcH, FRAME.frameW, FRAME.frameH);
  const crop = cropFromFrame({
    srcW, srcH, ...FRAME, scale: floor * 1.7, tx: -120, ty: -400,
  });
  const back = JSON.parse(JSON.stringify(crop));
  assert.ok(isUsableCrop(back), 'a stored crop came back unusable');
  assert.deepEqual(back, crop);
});

test('a photo with no size recorded does not produce a crash or a gap', () => {
  // srcW/srcH of 0 is what a picker that reported nothing would give.
  near(coverScale(0, 0, 360, 202.5), 1);
  const crop = cropFromFrame({ srcW: 0, srcH: 0, ...FRAME, scale: 1, tx: 0, ty: 0 });
  // Degenerate, and caught by the guard rather than drawn.
  assert.ok(!isUsableCrop(crop), 'a sizeless photo produced a usable crop');
});

// ---- the wiring -------------------------------------------------------
// The arithmetic above is the part that can be run here. These pin the
// places it has to be plugged into, which cannot be.

import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
const here = dirname(fileURLToPath(import.meta.url));
const app = (...p: string[]) => readFileSync(join(here, '..', '..', 'app', ...p), 'utf8');

test('the banner picker no longer lets iOS pre-crop the photo to a square', () => {
  // iOS only ever offers a square box, so allowsEditing meant the photo
  // arrived already trimmed and was then centre-cut again into the 16:9
  // slot, with the organiser asked about neither.
  const src = app('create-event.tsx');
  const pick = src.slice(src.indexOf('async function handlePickBanner'));
  const body = pick.slice(0, pick.indexOf('\n  }'));
  // The option itself, not the word -- the comment above it in the source
  // explains why allowsEditing is off, and must not fail its own test.
  assert.doesNotMatch(body, /allowsEditing\s*:/,
    "the banner picker is letting iOS square-crop the photo again");
  assert.match(body, /setFraming\(/, 'the banner picker does not open the cropper');
  // The picker's own reported pixel size is what the crop maths needs.
  assert.match(body, /w:a\.width, h:a\.height/,
    'the source size is not being carried to the cropper');
});

test('the cropper frame is the shape the banner is actually drawn in', () => {
  assert.match(app('create-event.tsx'), /aspect=\{16 \/ 9\}/,
    'the crop frame is not 16:9, so what is framed is not what appears');
});

test('every place a banner is drawn honours the chosen framing', () => {
  for (const file of ['event-detail.tsx', 'my-events.tsx',
                      join('(tabs)', 'events.tsx')]) {
    const src = app(file);
    assert.match(src, /<CroppedImage/, file + ' does not draw through CroppedImage');
    assert.match(src, /crop=\{(fullEvent|event)\.bannerCrop\}/,
      file + ' draws the banner without its framing');
    // A plain cover-fitted banner here would ignore the crop entirely.
    assert.doesNotMatch(src, /bannerImage\}\} style=\{s?\.?\w*[Bb]anner[^}]*\} resizeMode="cover"/,
      file + ' still has a cover-fitted banner');
  }
});

test('the framing is saved with the event and read back', () => {
  assert.match(app('create-event.tsx'), /^\s+bannerCrop,$/m,
    'the crop is not saved with the event');
  const api = readFileSync(join(here, 'eventsApi.ts'), 'utf8');
  assert.match(api, /banner_crop: e\.bannerCrop \?\? null/, 'the crop is not written');
  assert.match(api, /bannerCrop: isUsableCrop\(r\.banner_crop\)/,
    'the crop is not read back, or is read back unchecked');
  const store = readFileSync(join(here, 'eventsStore.ts'), 'utf8');
  assert.match(store, /bannerCrop\?: PhotoCrop;/, 'the event cannot hold a crop');
  // And the column it needs has to exist.
  const sql = readFileSync(
    join(here, '..', '..', 'supabase', '51_banner_crop.sql'), 'utf8');
  assert.match(sql, /add column if not exists banner_crop jsonb/,
    'the migration does not add the column, or is not re-runnable');
});
