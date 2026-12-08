'use client';

import { useState } from 'react';
import Link from 'next/link';
import { LoadError, mediaLabels, useLibraryData } from '@/components/LibraryControls';
import styles from '@/components/Library.module.css';
import type { ReviewType } from '@/lib/library-types';
import admin from './admin.module.css';

interface ModerationLogRow {
  log_id: number;
  action: 'hide' | 'unhide' | 'delete';
  reason: string;
  created_at: string;
  admin_username: string;
  review_id: number;
  media_type: ReviewType;
  media_title: string;
  rating: number;
  is_hidden: boolean;
  author_username: string;
}

const ACTION_LABELS: Record<ModerationLogRow['action'], string> = {
  hide: 'Gizlendi',
  unhide: 'Yeniden Yayımlandı',
  delete: 'Silindi',
};

function formatDateTime(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return date.toLocaleString('tr-TR', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export default function ModerationLogs() {
  const [actionFilter, setActionFilter] = useState<'all' | 'hide' | 'unhide' | 'delete'>('all');
  const [revision, setRevision] = useState(0);

  const url =
    actionFilter === 'all'
      ? '/api/admin/moderation-logs'
      : `/api/admin/moderation-logs?action=${actionFilter}`;
  const result = useLibraryData<{ logs: ModerationLogRow[] }>(url, revision);
  const refresh = () => setRevision((v) => v + 1);

  return (
    <section className={admin.sectionStack}>
      <div className={styles.toolbar}>
        <div className={styles.actions} role="group" aria-label="İşlem türü filtresi">
          {(
            [
              ['all', 'Tüm İşlemler'],
              ['hide', 'Gizleme'],
              ['unhide', 'Yeniden Yayımlama'],
              ['delete', 'Silme'],
            ] as const
          ).map(([value, label]) => (
            <button
              key={value}
              type="button"
              className={actionFilter === value ? styles.primary : styles.secondary}
              onClick={() => setActionFilter(value)}
            >
              {label}
            </button>
          ))}
        </div>
        <button type="button" className={styles.secondary} onClick={refresh}>
          Yenile
        </button>
      </div>

      {result.status === 'loading' && (
        <p className={styles.muted} role="status">
          Moderasyon kayıtları yükleniyor…
        </p>
      )}

      {result.status === 'error' &&
        (result.unauthorized ? (
          <div className={styles.prompt}>
            <p>Oturumunuz sona erdi.</p>
            <Link href="/login" className={styles.primary}>
              Giriş yap
            </Link>
          </div>
        ) : (
          <LoadError message={result.message} retry={refresh} />
        ))}

      {result.status === 'ready' &&
        (result.data.logs.length === 0 ? (
          <p className={styles.empty}>Seçili filtre için moderasyon kaydı bulunamadı.</p>
        ) : (
          <div className={styles.card}>
            <div className={admin.tableWrap}>
              <table className={admin.table}>
                <thead>
                  <tr>
                    <th>Tarih</th>
                    <th>İşlem</th>
                    <th>Yönetici</th>
                    <th>İçerik</th>
                    <th>Yazar / Puan</th>
                    <th>Gerekçe</th>
                  </tr>
                </thead>
                <tbody>
                  {result.data.logs.map((log) => (
                    <tr key={log.log_id}>
                      <td>{formatDateTime(log.created_at)}</td>
                      <td>
                        <span
                          className={`${admin.actionTag} ${
                            log.action === 'hide'
                              ? admin.actionHide
                              : log.action === 'unhide'
                              ? admin.actionUnhide
                              : admin.actionDelete
                          }`}
                        >
                          {ACTION_LABELS[log.action]}
                        </span>
                      </td>
                      <td>
                        <strong>{log.admin_username}</strong>
                      </td>
                      <td>
                        <div>{log.media_title}</div>
                        <span className={styles.meta}>
                          {mediaLabels[log.media_type] ?? log.media_type} · #{log.review_id}
                        </span>
                      </td>
                      <td>
                        <div>{log.author_username}</div>
                        <span className={styles.rating}>★ {log.rating}/10</span>
                      </td>
                      <td>{log.reason}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        ))}
    </section>
  );
}
