'use client';

import { useState } from 'react';
import Link from 'next/link';
import { libraryRequest, LoadError, useLibraryData } from '@/components/LibraryControls';
import styles from '@/components/Library.module.css';
import admin from './admin.module.css';

interface ManagedViewInfo {
  key: string;
  viewName: string;
  title: string;
  description: string;
  createSql: string;
  dropSql: string;
  exists: boolean;
}

interface ViewPreviewData {
  key: string;
  viewName: string;
  title: string;
  columns: string[];
  rows: Record<string, unknown>[];
  rowCount: number;
}

function formatCell(value: unknown): string {
  if (value === null || value === undefined) return '—';
  if (typeof value === 'boolean') return value ? 'Evet' : 'Hayır';
  if (typeof value === 'string' && /^\d{4}-\d{2}-\d{2}T/.test(value)) {
    const date = new Date(value);
    if (!Number.isNaN(date.getTime())) {
      return date.toLocaleString('tr-TR', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      });
    }
  }
  return String(value);
}

export default function ReportViewsManager() {
  const [revision, setRevision] = useState(0);
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [confirmDropKey, setConfirmDropKey] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState('');
  const [actionError, setActionError] = useState('');

  // Önizlenen view state'i
  const [preview, setPreview] = useState<ViewPreviewData | null>(null);
  const [previewLoadingKey, setPreviewLoadingKey] = useState<string | null>(null);

  const result = useLibraryData<{ views: ManagedViewInfo[] }>('/api/admin/views', revision);
  const refresh = () => setRevision((v) => v + 1);

  async function handleCreateView(view: ManagedViewInfo) {
    setBusyKey(view.key);
    setStatusMessage('');
    setActionError('');
    try {
      const res = await libraryRequest<{ message: string }>('/api/admin/views', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ key: view.key }),
      });
      setStatusMessage(res.message);
      setConfirmDropKey(null);
      refresh();
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'View oluşturulamadı.');
    } finally {
      setBusyKey(null);
    }
  }

  async function handleDropView(view: ManagedViewInfo) {
    setBusyKey(view.key);
    setStatusMessage('');
    setActionError('');
    try {
      const res = await libraryRequest<{ message: string }>(
        `/api/admin/views?key=${encodeURIComponent(view.key)}`,
        { method: 'DELETE' }
      );
      setStatusMessage(res.message);
      setConfirmDropKey(null);
      if (preview?.key === view.key) {
        setPreview(null);
      }
      refresh();
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'View silinemedi.');
    } finally {
      setBusyKey(null);
    }
  }

  async function handlePreviewView(view: ManagedViewInfo) {
    setPreviewLoadingKey(view.key);
    setActionError('');
    try {
      const data = await libraryRequest<ViewPreviewData>(
        `/api/admin/views/${encodeURIComponent(view.key)}`
      );
      setPreview(data);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'View verileri okunamadı.');
    } finally {
      setPreviewLoadingKey(null);
    }
  }

  return (
    <section className={admin.sectionStack}>
      <div className={styles.toolbar}>
        <p className={styles.muted}>
          Önceden tanımlı rapor görünümleri için yönetici DDL işlemleri (
          <code>CREATE OR REPLACE VIEW</code> / <code>DROP VIEW IF EXISTS</code>). Yalnızca izinli{' '}
          <code>vw_streamfin_*</code> görünümleri yönetilir.
        </p>
        <button type="button" className={styles.secondary} onClick={refresh}>
          Durumu Yenile
        </button>
      </div>

      {statusMessage && (
        <p className={styles.success} role="status">
          {statusMessage}
        </p>
      )}
      {actionError && (
        <p className={styles.error} role="alert">
          {actionError}
        </p>
      )}

      {result.status === 'loading' && (
        <p className={styles.muted} role="status">
          PostgreSQL view durumları kontrol ediliyor…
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

      {result.status === 'ready' && (
        <div className={admin.sectionStack}>
          {result.data.views.map((view) => {
            const isBusy = busyKey === view.key;
            const isPreviewLoading = previewLoadingKey === view.key;
            const isConfirmingDrop = confirmDropKey === view.key;

            return (
              <article key={view.key} className={`${styles.card} ${admin.card}`}>
                <div className={styles.headingRow}>
                  <div>
                    <code className={admin.viewNameCode}>{view.viewName}</code>
                    <h3>{view.title}</h3>
                  </div>
                  <span
                    className={`${admin.statusBadge} ${
                      view.exists ? admin.statusExists : admin.statusMissing
                    }`}
                  >
                    {view.exists ? 'Veritabanında Mevcut' : 'Oluşturulmamış'}
                  </span>
                </div>

                <p className={styles.muted}>{view.description}</p>

                <details className={admin.detailsBox}>
                  <summary>DDL SQL Tanımını Göster (CREATE VIEW)</summary>
                  <pre className={admin.codeBlock}>{view.createSql};</pre>
                </details>

                <div className={styles.actions}>
                  <button
                    type="button"
                    className={styles.primary}
                    disabled={isBusy}
                    onClick={() => handleCreateView(view)}
                  >
                    {isBusy
                      ? 'İşleniyor…'
                      : view.exists
                      ? 'View Güncelle (CREATE OR REPLACE)'
                      : 'View Oluştur (CREATE VIEW)'}
                  </button>

                  {view.exists && (
                    <button
                      type="button"
                      className={styles.secondary}
                      disabled={isBusy || isPreviewLoading}
                      onClick={() => handlePreviewView(view)}
                    >
                      {isPreviewLoading ? 'Okunuyor…' : 'Verileri Önizle (SELECT)'}
                    </button>
                  )}

                  {view.exists && (
                    <button
                      type="button"
                      className={styles.danger}
                      disabled={isBusy}
                      onClick={() => setConfirmDropKey(view.key)}
                    >
                      View Sil (DROP VIEW)
                    </button>
                  )}
                </div>

                {isConfirmingDrop && (
                  <div className={styles.confirm}>
                    <span>
                      <code>{view.viewName}</code> görünümü <code>DROP VIEW</code> ile kaldırılsın
                      mı? (Temel tablolardaki veriler etkilenmez.)
                    </span>
                    <button
                      type="button"
                      className={styles.danger}
                      disabled={isBusy}
                      onClick={() => handleDropView(view)}
                    >
                      Evet, Kaldır
                    </button>
                    <button
                      type="button"
                      className={styles.textButton}
                      disabled={isBusy}
                      onClick={() => setConfirmDropKey(null)}
                    >
                      Vazgeç
                    </button>
                  </div>
                )}
              </article>
            );
          })}
        </div>
      )}

      {/* Seçilen View'ın Canlı SELECT Önizlemesi */}
      {preview && (
        <article className={`${styles.card} ${admin.card}`}>
          <div className={styles.headingRow}>
            <div>
              <code className={admin.viewNameCode}>
                SELECT * FROM public.{preview.viewName} LIMIT 50
              </code>
              <h3>
                {preview.title} ({preview.rowCount} satır)
              </h3>
            </div>
            <button
              type="button"
              className={styles.secondary}
              onClick={() => setPreview(null)}
            >
              Önizlemeyi Kapat
            </button>
          </div>

          {preview.rows.length === 0 ? (
            <p className={styles.muted}>Bu view şu anda hiç satır döndürmüyor.</p>
          ) : (
            <div className={admin.tableWrap}>
              <table className={admin.table}>
                <thead>
                  <tr>
                    {preview.columns.map((col) => (
                      <th key={col}>{col}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {preview.rows.map((row, idx) => (
                    <tr key={idx}>
                      {preview.columns.map((col) => (
                        <td key={col}>{formatCell(row[col])}</td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </article>
      )}
    </section>
  );
}
