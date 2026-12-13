// ── The two values this site needs ───────────────────────────────────────
//
// Both are public by design. The anon key is the same one that ships inside
// the phone app, visible to anyone who looks; it grants nothing on its own,
// because every table is behind row-level security and every admin query
// ends in is_admin(). This file is safe to commit.
//
// The SERVICE ROLE key is the opposite of that and must never appear here,
// or anywhere a browser can read. If you ever find yourself pasting a key
// that starts with the words "service_role", stop.

window.FOURCIRCLE = {
  url: 'https://mmhpfiabbpzaizkjozjq.supabase.co',

  // Supabase dashboard → Project Settings → API → "anon public".
  // Paste it between the quotes, once.
  anonKey: 'PASTE-YOUR-ANON-PUBLIC-KEY-HERE',
};
