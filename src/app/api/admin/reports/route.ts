import { NextResponse } from 'next/server';
import { query } from '@/lib/db';
import { requireAdmin } from '@/lib/auth';

function noStoreJson(body: unknown, status = 200) {
  return NextResponse.json(body, {
    status,
    headers: { 'Cache-Control': 'private, no-store' },
  });
}

function handleAdminError(err: unknown, contextLabel: string) {
  if (err instanceof Error && err.message === 'UNAUTHORIZED') {
    return noStoreJson({ error: 'Oturum açmanız gerekiyor.' }, 401);
  }
  if (err instanceof Error && err.message === 'FORBIDDEN') {
    return noStoreJson({ error: 'Bu işlem için yönetici yetkisi gerekiyor.' }, 403);
  }
  console.error(`${contextLabel} error:`, err instanceof Error ? err.name : 'Error');
  return noStoreJson({ error: 'Rapor verileri alınırken bir hata oluştu.' }, 500);
}

/**
 * GET /api/admin/reports
 * Yalnızca admin rolündeki kullanıcılar için DQL (SELECT, JOIN, GROUP BY, AVG, COUNT) tabanlı veritabanı raporlarını döndürür.
 */
export async function GET() {
  try {
    await requireAdmin();

    const [
      summaryRes,
      topRatedMediaRes,
      watchlistBreakdownRes,
      topUsersRes,
      topSavedVideosRes,
      topChannelsRes,
      moderationBreakdownRes,
    ] = await Promise.all([
      // 1. Genel platform özeti (alt sorgularla tek satırda toplu metrikler)
      query(
        `SELECT
           (SELECT COUNT(*)::int FROM users) AS total_users,
           (SELECT COUNT(*)::int FROM users WHERE is_active = TRUE) AS active_users,
           (SELECT COUNT(*)::int FROM users u INNER JOIN roles r ON r.role_id = u.role_id WHERE r.role_name = 'admin') AS admin_users,
           (SELECT COUNT(*)::int FROM media_reviews) AS total_reviews,
           (SELECT COUNT(*)::int FROM media_reviews WHERE is_hidden = FALSE) AS visible_reviews,
           (SELECT COUNT(*)::int FROM media_reviews WHERE is_hidden = TRUE) AS hidden_reviews,
           (SELECT ROUND(AVG(rating)::numeric, 2) FROM media_reviews WHERE is_hidden = FALSE) AS avg_visible_rating,
           (SELECT COUNT(*)::int FROM watchlists) AS total_watchlists,
           (SELECT COUNT(*)::int FROM playlists) AS total_playlists,
           (SELECT COUNT(*)::int FROM playlist_tracks) AS total_playlist_tracks,
           (SELECT COUNT(*)::int FROM saved_videos) AS total_saved_videos,
           (SELECT COUNT(*)::int FROM moderation_logs) AS total_moderation_logs`
      ),

      // 2. En çok değerlendirilen ve en yüksek puanlı medya içerikleri (GROUP BY + AVG + COUNT)
      query(
        `SELECT
           media_type,
           tmdb_id,
           media_title,
           COUNT(*)::int AS review_count,
           ROUND(AVG(rating)::numeric, 2) AS avg_rating,
           MIN(rating)::int AS min_rating,
           MAX(rating)::int AS max_rating
         FROM media_reviews
         WHERE is_hidden = FALSE
         GROUP BY media_type, tmdb_id, media_title
         ORDER BY review_count DESC, avg_rating DESC
         LIMIT 10`
      ),

      // 3. İzleme listesi tür ve durum dağılımı (GROUP BY)
      query(
        `SELECT
           media_type,
           status,
           COUNT(*)::int AS count
         FROM watchlists
         GROUP BY media_type, status
         ORDER BY media_type ASC, count DESC`
      ),

      // 4. En aktif kullanıcılar (çoklu tablo JOIN + agregasyon)
      query(
        `SELECT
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
         ORDER BY total_records DESC, u.user_id ASC
         LIMIT 10`
      ),

      // 5. En çok kaydedilen YouTube videoları (GROUP BY + COUNT)
      query(
        `SELECT
           youtube_video_id,
           MAX(video_title) AS video_title,
           MAX(channel_title) AS channel_title,
           COUNT(*)::int AS save_count,
           MAX(saved_at) AS last_saved_at
         FROM saved_videos
         GROUP BY youtube_video_id
         ORDER BY save_count DESC, last_saved_at DESC
         LIMIT 10`
      ),

      // 6. En popüler YouTube kanalları (kayıtlı videolara göre GROUP BY)
      query(
        `SELECT
           channel_title,
           COUNT(*)::int AS saved_count,
           COUNT(DISTINCT youtube_video_id)::int AS distinct_videos
         FROM saved_videos
         WHERE channel_title IS NOT NULL AND TRIM(channel_title) <> ''
         GROUP BY channel_title
         ORDER BY saved_count DESC, channel_title ASC
         LIMIT 8`
      ),

      // 7. Moderasyon işlem türü dağılımı (GROUP BY)
      query(
        `SELECT
           action,
           COUNT(*)::int AS count
         FROM moderation_logs
         GROUP BY action
         ORDER BY count DESC`
      ),
    ]);

    return noStoreJson({
      generatedAt: new Date().toISOString(),
      summary: summaryRes.rows[0],
      topRatedMedia: topRatedMediaRes.rows,
      watchlistBreakdown: watchlistBreakdownRes.rows,
      topUsers: topUsersRes.rows,
      topSavedVideos: topSavedVideosRes.rows,
      topChannels: topChannelsRes.rows,
      moderationBreakdown: moderationBreakdownRes.rows,
    });
  } catch (err) {
    return handleAdminError(err, 'Admin reports GET');
  }
}
