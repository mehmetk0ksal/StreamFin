-- Predefined Report Views (DDL Reference) for StreamFin Administration Panel
-- Bu view'lar /admin -> "Rapor View Yönetimi (DDL)" sekmesinden veya
-- /api/admin/views (POST / DELETE) uzerinden yalnizca admin yetkisiyle olusturulup kaldirilabilir.

-- 1. Medya Degerlendirme Ozeti
CREATE OR REPLACE VIEW public.vw_streamfin_media_ratings_summary AS
SELECT
  media_type,
  tmdb_id,
  media_title,
  COUNT(*)::int AS review_count,
  ROUND(AVG(rating)::numeric, 2) AS avg_rating,
  MIN(rating)::int AS min_rating,
  MAX(rating)::int AS max_rating,
  MAX(updated_at) AS last_reviewed_at
FROM media_reviews
WHERE is_hidden = FALSE
GROUP BY media_type, tmdb_id, media_title
ORDER BY review_count DESC, avg_rating DESC;

-- 2. Kullanici Etkinlik Raporu
CREATE OR REPLACE VIEW public.vw_streamfin_user_activity_report AS
SELECT
  u.user_id,
  u.username,
  r.role_name,
  u.is_active,
  COALESCE(mr.review_count, 0)::int AS review_count,
  mr.avg_rating,
  COALESCE(wl.watchlist_count, 0)::int AS watchlist_count,
  COALESCE(pl.playlist_count, 0)::int AS playlist_count,
  COALESCE(sv.saved_video_count, 0)::int AS saved_video_count,
  (
    COALESCE(mr.review_count, 0)
    + COALESCE(wl.watchlist_count, 0)
    + COALESCE(pl.playlist_count, 0)
    + COALESCE(sv.saved_video_count, 0)
  )::int AS total_records
FROM users u
INNER JOIN roles r ON r.role_id = u.role_id
LEFT JOIN (
  SELECT user_id, COUNT(*)::int AS review_count, ROUND(AVG(rating)::numeric, 2) AS avg_rating
  FROM media_reviews
  GROUP BY user_id
) mr ON mr.user_id = u.user_id
LEFT JOIN (
  SELECT user_id, COUNT(*)::int AS watchlist_count
  FROM watchlists
  GROUP BY user_id
) wl ON wl.user_id = u.user_id
LEFT JOIN (
  SELECT user_id, COUNT(*)::int AS playlist_count
  FROM playlists
  GROUP BY user_id
) pl ON pl.user_id = u.user_id
LEFT JOIN (
  SELECT user_id, COUNT(*)::int AS saved_video_count
  FROM saved_videos
  GROUP BY user_id
) sv ON sv.user_id = u.user_id
ORDER BY total_records DESC, u.user_id ASC;

-- 3. Populer Kayitli YouTube Videolari
CREATE OR REPLACE VIEW public.vw_streamfin_saved_videos_popularity AS
SELECT
  youtube_video_id,
  MAX(video_title) AS video_title,
  MAX(channel_title) AS channel_title,
  COUNT(*)::int AS save_count,
  COUNT(DISTINCT user_id)::int AS unique_users,
  MAX(saved_at) AS last_saved_at
FROM saved_videos
GROUP BY youtube_video_id
ORDER BY save_count DESC, last_saved_at DESC;

-- 4. Moderasyon Denetim Raporu
CREATE OR REPLACE VIEW public.vw_streamfin_moderation_audit_summary AS
SELECT
  ml.log_id,
  ml.action,
  ml.reason,
  ml.created_at,
  admin_u.username AS admin_username,
  mr.review_id,
  mr.media_type,
  mr.media_title,
  mr.rating,
  mr.is_hidden,
  author_u.username AS author_username
FROM moderation_logs ml
INNER JOIN users admin_u ON admin_u.user_id = ml.admin_user_id
INNER JOIN media_reviews mr ON mr.review_id = ml.review_id
INNER JOIN users author_u ON author_u.user_id = mr.user_id
ORDER BY ml.created_at DESC, ml.log_id DESC;

-- View'lari kaldirmak icin (yalnizca kendi olusturdugumuz rapor view'lari):
-- DROP VIEW IF EXISTS public.vw_streamfin_media_ratings_summary;
-- DROP VIEW IF EXISTS public.vw_streamfin_user_activity_report;
-- DROP VIEW IF EXISTS public.vw_streamfin_saved_videos_popularity;
-- DROP VIEW IF EXISTS public.vw_streamfin_moderation_audit_summary;
