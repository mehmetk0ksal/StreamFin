'use client';

import { useState, type FormEvent } from 'react';
import Link from 'next/link';
import { libraryRequest, LoadError, mediaLabels, useLibraryData } from '@/components/LibraryControls';
import styles from '@/components/Library.module.css';
import type { Review } from '@/lib/library-types';
import admin from './admin.module.css';

const reviewsUrl = '/api/admin/reviews';

type ModerationReview = Pick<Review,
  'review_id' | 'username' | 'media_type' | 'media_title' | 'season_number' |
  'episode_number' | 'rating' | 'review_text' | 'is_hidden'
>;

interface ReviewPage {
  reviews: ModerationReview[];
  nextCursor: number | null;
}

interface CardProps {
  review: ModerationReview;
  busy: boolean;
  onBusy: (busy: boolean) => void;
  refresh: () => void;
}

function ReviewCard({ review, busy, onBusy, refresh }: CardProps) {
  const [hidden, setHidden] = useState(review.is_hidden);
  const [editing, setEditing] = useState(false);
  const [reason, setReason] = useState('');
  const [error, setError] = useState('');
  const context = [
    mediaLabels[review.media_type],
    review.season_number != null && `${review.season_number}. sezon`,
    review.episode_number != null && `${review.episode_number}. bölüm`,
  ].filter(Boolean).join(' · ');

  function closeForm() {
    setEditing(false);
    setReason('');
    setError('');
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const trimmed = reason.trim();
    if (busy || !trimmed) return;
    onBusy(true);
    setError('');
    try {
      const saved = await libraryRequest<{ is_hidden: boolean }>(reviewsUrl, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ review_id: review.review_id, is_hidden: !hidden, reason: trimmed }),
      });
      setHidden(saved.is_hidden);
      closeForm();
    } catch (err) {
      if (err instanceof Error && 'status' in err && (err.status === 401 || err.status === 403)) {
        refresh();
      } else {
        setError(err instanceof Error && 'status' in err ? err.message : 'İşlem kaydedilemedi. Lütfen tekrar dene.');
      }
    } finally {
      onBusy(false);
    }
  }

  return (
    <article className={`${styles.card} ${admin.card}`}>
      <div className={styles.headingRow}>
        <div>
          <p className={styles.meta}>{context}</p>
          <h2>{review.media_title}</h2>
        </div>
        <span className={admin.visibility} data-hidden={hidden} role="status">{hidden ? 'Gizli' : 'Yayında'}</span>
      </div>
      <div className={admin.byline}>
        <strong>{review.username}</strong>
        <span className={styles.rating}><span aria-hidden="true">★ </span>{review.rating}<small> / 10</small></span>
      </div>
      {review.review_text?.trim()
        ? <p className={admin.text}>{review.review_text}</p>
        : <p className={styles.muted}>Yalnızca puan verildi.</p>}
      {editing ? (
        <form className={styles.editor} onSubmit={submit}>
          <label className={styles.field}>İşlem gerekçesi
            <textarea required rows={2} maxLength={1000} disabled={busy} value={reason} onChange={(e) => setReason(e.target.value)} />
          </label>
          {error && <p role="alert" className={styles.error}>{error}</p>}
          <div className={styles.actions}>
            <button className={styles.primary} disabled={busy || !reason.trim()} type="submit">
              {hidden ? 'Yayımlamayı onayla' : 'Gizlemeyi onayla'}
            </button>
            <button className={styles.secondary} disabled={busy} type="button" onClick={closeForm}>Vazgeç</button>
          </div>
        </form>
      ) : (
        <button className={styles.secondary} disabled={busy} type="button" onClick={() => setEditing(true)}>
          {hidden ? 'Yeniden yayımla' : 'Gizle'}
        </button>
      )}
    </article>
  );
}

export default function ReviewModeration() {
  const [cursors, setCursors] = useState<(number | null)[]>([null]);
  const [revision, setRevision] = useState(0);
  const [busy, setBusy] = useState(false);
  const before = cursors[cursors.length - 1];
  const url = before === null ? reviewsUrl : `${reviewsUrl}?before=${before}`;
  const result = useLibraryData<ReviewPage>(url, revision);
  const next = result.status === 'ready' ? result.data.nextCursor : null;
  const refresh = () => setRevision((value) => value + 1);

  return (
    <div className={styles.records}>
      {result.status === 'loading' && <p className={styles.muted} role="status">Değerlendirmeler yükleniyor…</p>}
      {result.status === 'error' && (result.unauthorized ? (
        <div className={styles.prompt}>
          <p>Oturumun sona erdi.</p>
          <Link href="/login" className={styles.primary}>Giriş yap</Link>
        </div>
      ) : <LoadError message={result.message} retry={refresh} />)}
      {result.status === 'ready' && (result.data.reviews.length
        ? result.data.reviews.map((review) => (
          <ReviewCard key={review.review_id} review={review} busy={busy} onBusy={setBusy} refresh={refresh} />
        ))
        : <p className={styles.empty}>Gösterilecek değerlendirme yok.</p>)}
      {(before !== null || next !== null) && (
        <nav className={admin.pages} aria-label="Değerlendirme sayfaları">
          <button className={styles.secondary} disabled={busy || before === null} type="button"
            onClick={() => setCursors((pages) => pages.slice(0, -1))}>Önceki sayfa</button>
          <span className={styles.muted}>{cursors.length}. sayfa</span>
          <button className={styles.secondary} disabled={busy || next === null} type="button"
            onClick={() => { if (next !== null) setCursors((pages) => [...pages, next]); }}>Sonraki sayfa</button>
        </nav>
      )}
    </div>
  );
}
