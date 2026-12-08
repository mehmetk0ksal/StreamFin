'use client';

import { useState } from 'react';
import Link from 'next/link';
import { LoadError, mediaLabels, useLibraryData } from '@/components/LibraryControls';
import styles from '@/components/Library.module.css';
import { STATUS_LABELS, type ReviewType, type WatchStatus } from '@/lib/library-types';
import admin from './admin.module.css';

interface ReportsResponse {
  generatedAt: string;
  summary: {
    total_users: number;
    active_users: number;
    admin_users: number;
    total_reviews: number;
    visible_reviews: number;
    hidden_reviews: number;
    avg_visible_rating: string | null;
    total_watchlists: number;
    total_playlists: number;
    total_playlist_tracks: number;
    total_saved_videos: number;
    total_moderation_logs: number;
  };
  topRatedMedia: {
    media_type: ReviewType;
    tmdb_id: number;
    media_title: string;
    review_count: number;
    avg_rating: string;
    min_rating: number;
    max_rating: number;
  }[];
  watchlistBreakdown: {
    media_type: 'movie' | 'tv';
    status: WatchStatus;
    count: number;
  }[];
  topUsers: {
    user_id: number;
    username: string;
    role_name: 'admin' | 'user';
    is_active: boolean;
    review_count: number;
    avg_rating: string | null;
    watchlist_count: number;
    playlist_count: number;
    saved_video_count: number;
    total_records: number;
  }[];
  topSavedVideos: {
    youtube_video_id: string;
    video_title: string;
    channel_title: string | null;
    save_count: number;
    last_saved_at: string;
  }[];
  topChannels: {
    channel_title: string;
    saved_count: number;
    distinct_videos: number;
  }[];
  moderationBreakdown: {
    action: string;
    count: number;
  }[];
}

export default function AdminReports() {
  const [revision, setRevision] = useState(0);
  const result = useLibraryData<ReportsResponse>('/api/admin/reports', revision);
  const refresh = () => setRevision((v) => v + 1);

  if (result.status === 'loading') {
    return (
      <p className={styles.muted} role="status">
        Veritabanı raporları hesaplanıyor…
      </p>
    );
  }

  if (result.status === 'error') {
    return result.unauthorized ? (
      <div className={styles.prompt}>
        <p>Oturumunuz sona erdi.</p>
        <Link href="/login" className={styles.primary}>
          Giriş yap
        </Link>
      </div>
    ) : (
      <LoadError message={result.message} retry={refresh} />
    );
  }

  const { summary, topRatedMedia, watchlistBreakdown, topUsers, topSavedVideos, topChannels } =
    result.data;

  return (
    <section className={admin.sectionStack}>
      <div className={styles.toolbar}>
        <p className={styles.muted}>
          Canlı PostgreSQL DQL raporları (SELECT, JOIN, GROUP BY, AVG, COUNT) · Güncelleme:{' '}
          {new Date(result.data.generatedAt).toLocaleTimeString('tr-TR')}
        </p>
        <button type="button" className={styles.secondary} onClick={refresh}>
          Raporları Yenile
        </button>
      </div>

      {/* Platform Özeti KPI Kartları */}
      <div className={admin.kpiGrid}>
        <div className={admin.kpiCard}>
          <span className={admin.kpiLabel}>Toplam Kullanıcı</span>
          <strong className={admin.kpiValue}>{summary.total_users}</strong>
          <span className={admin.kpiSub}>
            {summary.active_users} aktif · {summary.admin_users} admin
          </span>
        </div>
        <div className={admin.kpiCard}>
          <span className={admin.kpiLabel}>Değerlendirmeler</span>
          <strong className={admin.kpiValue}>{summary.total_reviews}</strong>
          <span className={admin.kpiSub}>
            {summary.visible_reviews} yayında · {summary.hidden_reviews} gizli
          </span>
        </div>
        <div className={admin.kpiCard}>
          <span className={admin.kpiLabel}>Genel Puan Ortalaması</span>
          <strong className={admin.kpiValue}>{summary.avg_visible_rating ?? '-'}</strong>
          <span className={admin.kpiSub}>Yayındaki değerlendirmeler</span>
        </div>
        <div className={admin.kpiCard}>
          <span className={admin.kpiLabel}>İzleme Listesi Kaydı</span>
          <strong className={admin.kpiValue}>{summary.total_watchlists}</strong>
          <span className={admin.kpiSub}>Film &amp; Dizi kayıtları</span>
        </div>
        <div className={admin.kpiCard}>
          <span className={admin.kpiLabel}>Müzik Çalma Listeleri</span>
          <strong className={admin.kpiValue}>{summary.total_playlists}</strong>
          <span className={admin.kpiSub}>{summary.total_playlist_tracks} kayıtlı parça</span>
        </div>
        <div className={admin.kpiCard}>
          <span className={admin.kpiLabel}>Kayıtlı YouTube Videosu</span>
          <strong className={admin.kpiValue}>{summary.total_saved_videos}</strong>
          <span className={admin.kpiSub}>{summary.total_moderation_logs} moderasyon kaydı</span>
        </div>
      </div>

      {/* En Çok Değerlendirilen Medyalar */}
      <article className={styles.card}>
        <h3>En Çok Değerlendirilen İçerikler</h3>
        {topRatedMedia.length === 0 ? (
          <p className={styles.muted}>Henüz yayında değerlendirme bulunmuyor.</p>
        ) : (
          <div className={admin.tableWrap}>
            <table className={admin.table}>
              <thead>
                <tr>
                  <th>Başlık</th>
                  <th>Tür</th>
                  <th>Değerlendirme</th>
                  <th>Ort. Puan</th>
                  <th>Min / Maks</th>
                </tr>
              </thead>
              <tbody>
                {topRatedMedia.map((row) => (
                  <tr key={`${row.media_type}-${row.tmdb_id}-${row.media_title}`}>
                    <td>
                      <strong>{row.media_title}</strong>
                    </td>
                    <td>{mediaLabels[row.media_type] ?? row.media_type}</td>
                    <td>{row.review_count}</td>
                    <td className={styles.rating}>★ {row.avg_rating} / 10</td>
                    <td>
                      {row.min_rating} – {row.max_rating}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </article>

      {/* En Aktif Kullanıcılar */}
      <article className={styles.card}>
        <h3>Kullanıcı Etkinlik Dağılımı</h3>
        {topUsers.length === 0 ? (
          <p className={styles.muted}>Kullanıcı kaydı bulunmuyor.</p>
        ) : (
          <div className={admin.tableWrap}>
            <table className={admin.table}>
              <thead>
                <tr>
                  <th>Kullanıcı</th>
                  <th>Rol</th>
                  <th>İnceleme</th>
                  <th>Ort. Puan</th>
                  <th>İzleme Listesi</th>
                  <th>Playlist</th>
                  <th>Video</th>
                  <th>Toplam Kayıt</th>
                </tr>
              </thead>
              <tbody>
                {topUsers.map((u) => (
                  <tr key={u.user_id}>
                    <td>
                      <strong>{u.username}</strong>
                    </td>
                    <td>{u.role_name}</td>
                    <td>{u.review_count}</td>
                    <td>{u.avg_rating ?? '-'}</td>
                    <td>{u.watchlist_count}</td>
                    <td>{u.playlist_count}</td>
                    <td>{u.saved_video_count}</td>
                    <td>
                      <strong>{u.total_records}</strong>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </article>

      <div className={admin.twoCol}>
        {/* İzleme Listesi Durum Dağılımı */}
        <article className={styles.card}>
          <h3>İzleme Listesi Durum Dağılımı</h3>
          {watchlistBreakdown.length === 0 ? (
            <p className={styles.muted}>Henüz izleme listesi kaydı yok.</p>
          ) : (
            <div className={admin.tableWrap}>
              <table className={admin.table}>
                <thead>
                  <tr>
                    <th>Tür</th>
                    <th>Durum</th>
                    <th>Adet</th>
                  </tr>
                </thead>
                <tbody>
                  {watchlistBreakdown.map((item) => (
                    <tr key={`${item.media_type}-${item.status}`}>
                      <td>{item.media_type === 'movie' ? 'Film' : 'Dizi'}</td>
                      <td>{STATUS_LABELS[item.status] ?? item.status}</td>
                      <td>
                        <strong>{item.count}</strong>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </article>

        {/* Popüler YouTube Kanalları */}
        <article className={styles.card}>
          <h3>En Çok Kaydedilen YouTube Kanalları</h3>
          {topChannels.length === 0 ? (
            <p className={styles.muted}>Henüz kayıtlı YouTube videosu yok.</p>
          ) : (
            <div className={admin.tableWrap}>
              <table className={admin.table}>
                <thead>
                  <tr>
                    <th>Kanal</th>
                    <th>Kayıt Sayısı</th>
                    <th>Farklı Video</th>
                  </tr>
                </thead>
                <tbody>
                  {topChannels.map((ch) => (
                    <tr key={ch.channel_title}>
                      <td>
                        <strong>{ch.channel_title}</strong>
                      </td>
                      <td>{ch.saved_count}</td>
                      <td>{ch.distinct_videos}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </article>
      </div>

      {/* En Çok Kaydedilen YouTube Videoları */}
      <article className={styles.card}>
        <h3>En Çok Kaydedilen YouTube Videoları</h3>
        {topSavedVideos.length === 0 ? (
          <p className={styles.muted}>Henüz kayıtlı YouTube videosu bulunmuyor.</p>
        ) : (
          <div className={admin.tableWrap}>
            <table className={admin.table}>
              <thead>
                <tr>
                  <th>Video Başlığı</th>
                  <th>Kanal</th>
                  <th>Video ID</th>
                  <th>Kaydedilme</th>
                </tr>
              </thead>
              <tbody>
                {topSavedVideos.map((v) => (
                  <tr key={v.youtube_video_id}>
                    <td>
                      <strong>{v.video_title}</strong>
                    </td>
                    <td>{v.channel_title || '-'}</td>
                    <td>
                      <code className={admin.viewNameCode}>{v.youtube_video_id}</code>
                    </td>
                    <td>
                      <strong>{v.save_count}</strong>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </article>
    </section>
  );
}
