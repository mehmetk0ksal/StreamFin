-- Additive index migration for saved YouTube videos and admin moderation/reporting queries.
-- Ekip ortak veritabanina uygulamadan once ekip uyelerine haber verin.
BEGIN;

CREATE INDEX IF NOT EXISTS saved_videos_user_saved_idx
    ON saved_videos (user_id, saved_at DESC, saved_video_id DESC);

CREATE INDEX IF NOT EXISTS saved_videos_youtube_id_idx
    ON saved_videos (youtube_video_id);

CREATE INDEX IF NOT EXISTS moderation_logs_created_idx
    ON moderation_logs (created_at DESC, log_id DESC);

CREATE INDEX IF NOT EXISTS moderation_logs_review_idx
    ON moderation_logs (review_id);

COMMIT;
