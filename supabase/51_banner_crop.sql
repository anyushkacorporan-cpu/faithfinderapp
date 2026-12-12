-- Which part of an event's banner photo to show.
--
-- iOS gives no choice when a photo is picked: expo-image-picker's `aspect`
-- option is Android-only -- "on iOS the crop rectangle is always a square" --
-- so a banner arrived square and was then centre-cut into the 16:9 slot, and
-- the organiser had no say in which band of their photo survived.
--
-- The photo itself is not re-encoded. Cropping the file would need
-- expo-image-manipulator, which is a native module and so a new development
-- build. Instead the framing is recorded as a rectangle in fractions of the
-- source image and applied wherever the app draws the photo.
--
-- Shape, matching src/lib/photoCrop.ts PhotoCrop:
--   {"x":0.0,"y":0.21,"w":1.0,"h":0.5625,"srcAspect":1.0}
-- x and y are the top-left corner, w and h the size, all 0..1 of the source.
-- srcAspect is the original's width/height, so a display site can size the
-- image without having measured the file.
--
-- Null means no choice was made, which is every event that existed before
-- this column. Those draw cover-fitted the way they always did, so this is
-- additive and nothing needs backfilling.
--
-- Safe to run more than once.

alter table events
  add column if not exists banner_crop jsonb;

comment on column events.banner_crop is
  'Chosen framing for banner_image as {x,y,w,h,srcAspect} in fractions of '
  'the source image. Null means cover-fit, which is the old behaviour. The '
  'file is never re-encoded; see src/lib/photoCrop.ts.';

-- ── Recording that this ran ───────────────────────────────────────────────
-- So `select * from pending_sql;` stops listing it. Guarded, because this
-- file has to keep working on a database that has not had
-- 53_applied_sql.sql yet -- otherwise the order they are pasted in would
-- matter, which is the sort of thing that works until the day it does not.
do $$ begin
  if exists (select 1 from pg_proc where proname = 'mark_applied') then
    perform mark_applied('51_banner_crop.sql');
  end if;
end $$;
