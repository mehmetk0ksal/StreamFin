'use client';

import { useEffect, useState, type FormEvent } from 'react';
import Link from 'next/link';
import styles from './videos.module.css';

interface YouTubeVideoItem {
  videoId: string;
  title: string;
  channelTitle: string;
  description: string;
  thumbnailUrl: string;
  publishedAt: string | null;
}

interface SearchApiResponse {
  source: 'youtube' | 'oembed' | 'preview';
  cached: boolean;
  videos: YouTubeVideoItem[];
  notice?: string;
  error?: string;
}

interface SavedVideo {
  saved_video_id: number;
  user_id: number;
  youtube_video_id: string;
  video_title: string;
  channel_title: string | null;
  thumbnail_url: string | null;
  personal_note: string | null;
  saved_at: string;
}

interface ActivePlayerVideo {
  videoId: string;
  title: string;
  channelTitle: string;
  thumbnailUrl: string;
}

interface Props {
  isLoggedIn: boolean;
  username: string | null;
}

function formatDate(iso: string | null): string {
  if (!iso) return '';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  return date.toLocaleDateString('tr-TR', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
}

export default function VideosClient({ isLoggedIn, username }: Props) {
  // YouTube arama state'leri
  const [searchInput, setSearchInput] = useState('');
  const [searchResults, setSearchResults] = useState<YouTubeVideoItem[]>([]);
  const [searchSource, setSearchSource] = useState<'youtube' | 'oembed' | 'preview'>('preview');
  const [searchCached, setSearchCached] = useState(false);
  const [searchNotice, setSearchNotice] = useState<string>('');
  const [searching, setSearching] = useState(true);
  const [searchError, setSearchError] = useState('');

  // Resmi YouTube IFrame Player için seçili video
  const [activeVideo, setActiveVideo] = useState<ActivePlayerVideo | null>(null);

  // Kayıtlı video listesi state'leri
  const [savedVideos, setSavedVideos] = useState<SavedVideo[]>([]);
  const [savedFilterInput, setSavedFilterInput] = useState('');
  const [loadingSaved, setLoadingSaved] = useState(isLoggedIn);
  const [savedError, setSavedError] = useState('');
  const [feedback, setFeedback] = useState('');
  const [savingVideoId, setSavingVideoId] = useState<string | null>(null);

  // Kişisel not düzenleme ve silme onayı state'leri
  const [editingId, setEditingId] = useState<number | null>(null);
  const [editNote, setEditNote] = useState('');
  const [confirmDeleteId, setConfirmDeleteId] = useState<number | null>(null);
  const [mutatingId, setMutatingId] = useState<number | null>(null);

  const savedByYoutubeId = new Set(savedVideos.map((v) => v.youtube_video_id));

  async function runSearch(queryText: string) {
    setSearching(true);
    setSearchError('');
    try {
      const res = await fetch(`/api/videos/search?q=${encodeURIComponent(queryText)}`, {
        cache: 'no-store',
      });
      const data = (await res.json().catch(() => ({}))) as SearchApiResponse;
      if (!res.ok) {
        setSearchError(data.error || 'YouTube araması başarısız oldu.');
        return;
      }
      setSearchResults(data.videos || []);
      setSearchSource(data.source || 'preview');
      setSearchCached(Boolean(data.cached));
      setSearchNotice(data.notice || '');
      if (data.videos?.length && !activeVideo) {
        const first = data.videos[0];
        setActiveVideo({
          videoId: first.videoId,
          title: first.title,
          channelTitle: first.channelTitle,
          thumbnailUrl: first.thumbnailUrl,
        });
      }
    } catch {
      setSearchError('YouTube arama servisine bağlanılamadı. Lütfen tekrar deneyin.');
    } finally {
      setSearching(false);
    }
  }

  async function loadSavedVideos(filterText = '') {
    if (!isLoggedIn) return;
    setLoadingSaved(true);
    setSavedError('');
    try {
      const url = filterText
        ? `/api/videos/saved?q=${encodeURIComponent(filterText)}`
        : '/api/videos/saved';
      const res = await fetch(url, { cache: 'no-store' });
      const data = (await res.json().catch(() => ({}))) as {
        videos?: SavedVideo[];
        error?: string;
      };
      if (!res.ok) {
        setSavedError(data.error || 'Kayıtlı videolar yüklenemedi.');
        return;
      }
      setSavedVideos(data.videos || []);
    } catch {
      setSavedError('Kayıtlı video listesine erişilemedi.');
    } finally {
      setLoadingSaved(false);
    }
  }

  useEffect(() => {
    const controller = new AbortController();

    async function loadInitial() {
      try {
        const res = await fetch('/api/videos/search?q=', {
          cache: 'no-store',
          signal: controller.signal,
        });
        const data = (await res.json().catch(() => ({}))) as SearchApiResponse;
        if (controller.signal.aborted) return;
        if (!res.ok) {
          setSearchError(data.error || 'YouTube araması başarısız oldu.');
        } else {
          setSearchResults(data.videos || []);
          setSearchSource(data.source || 'preview');
          setSearchCached(Boolean(data.cached));
          setSearchNotice(data.notice || '');
          if (data.videos?.length) {
            const first = data.videos[0];
            setActiveVideo((prev) =>
              prev ?? {
                videoId: first.videoId,
                title: first.title,
                channelTitle: first.channelTitle,
                thumbnailUrl: first.thumbnailUrl,
              }
            );
          }
        }
      } catch {
        if (!controller.signal.aborted) {
          setSearchError('YouTube arama servisine bağlanılamadı. Lütfen tekrar deneyin.');
        }
      } finally {
        if (!controller.signal.aborted) {
          setSearching(false);
        }
      }

      if (!isLoggedIn) return;

      try {
        const res = await fetch('/api/videos/saved', {
          cache: 'no-store',
          signal: controller.signal,
        });
        const data = (await res.json().catch(() => ({}))) as {
          videos?: SavedVideo[];
          error?: string;
        };
        if (controller.signal.aborted) return;
        if (!res.ok) {
          setSavedError(data.error || 'Kayıtlı videolar yüklenemedi.');
        } else {
          setSavedVideos(data.videos || []);
        }
      } catch {
        if (!controller.signal.aborted) {
          setSavedError('Kayıtlı video listesine erişilemedi.');
        }
      } finally {
        if (!controller.signal.aborted) {
          setLoadingSaved(false);
        }
      }
    }

    void loadInitial();
    return () => controller.abort();
  }, [isLoggedIn]);

  async function handleSearchSubmit(e: FormEvent) {
    e.preventDefault();
    const trimmed = searchInput.trim();
    if (trimmed.length === 1) {
      setSearchError('Arama yapmak için en az 2 karakter girin.');
      return;
    }
    await runSearch(trimmed);
  }

  async function handleSavedFilterSubmit(e: FormEvent) {
    e.preventDefault();
    await loadSavedVideos(savedFilterInput.trim());
  }

  async function handleSaveVideo(video: ActivePlayerVideo) {
    if (!isLoggedIn) {
      setFeedback('Video kaydetmek için giriş yapmalısınız.');
      return;
    }
    setFeedback('');
    setSavedError('');
    setSavingVideoId(video.videoId);
    try {
      const res = await fetch('/api/videos/saved', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          youtube_video_id: video.videoId,
          video_title: video.title,
          channel_title: video.channelTitle,
          thumbnail_url: video.thumbnailUrl,
          personal_note: '',
        }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        video?: SavedVideo;
        error?: string;
      };
      if (!res.ok) {
        setSavedError(data.error || 'Video kaydedilemedi.');
        return;
      }
      if (data.video) {
        setSavedVideos((prev) => [data.video!, ...prev]);
        setFeedback(`"${video.title}" kayıtlı video listenize eklendi.`);
      }
    } catch {
      setSavedError('Video kaydedilirken sunucuya ulaşılamadı.');
    } finally {
      setSavingVideoId(null);
    }
  }

  async function handleUpdateNote(e: FormEvent, savedVideoId: number) {
    e.preventDefault();
    setMutatingId(savedVideoId);
    setSavedError('');
    setFeedback('');
    try {
      const res = await fetch(`/api/videos/saved/${savedVideoId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ personal_note: editNote }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        video?: SavedVideo;
        error?: string;
      };
      if (!res.ok || !data.video) {
        setSavedError(data.error || 'Not güncellenemedi.');
        return;
      }
      setSavedVideos((prev) =>
        prev.map((item) => (item.saved_video_id === savedVideoId ? data.video! : item))
      );
      setEditingId(null);
      setEditNote('');
      setFeedback('Video notunuz güncellendi.');
    } catch {
      setSavedError('Not güncellenirken sunucuya ulaşılamadı.');
    } finally {
      setMutatingId(null);
    }
  }

  async function handleDeleteSaved(savedVideoId: number) {
    setMutatingId(savedVideoId);
    setSavedError('');
    setFeedback('');
    try {
      const res = await fetch(`/api/videos/saved/${savedVideoId}`, {
        method: 'DELETE',
      });
      const data = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) {
        setSavedError(data.error || 'Video silinemedi.');
        return;
      }
      setSavedVideos((prev) => prev.filter((item) => item.saved_video_id !== savedVideoId));
      setConfirmDeleteId(null);
      setFeedback('Video kayıtlı listenizden çıkarıldı.');
    } catch {
      setSavedError('Video silinirken sunucuya ulaşılamadı.');
    } finally {
      setMutatingId(null);
    }
  }

  const sourceLabel =
    searchSource === 'youtube'
      ? searchCached
        ? 'YouTube API · Önbellekten'
        : 'YouTube Data API v3'
      : searchSource === 'oembed'
      ? 'YouTube Bağlantısı (oEmbed)'
      : 'Önizleme Kataloğu';

  return (
    <main className={styles.page}>
      <header className={styles.header}>
        <div>
          <h1>YouTube Videoları</h1>
          <p className={styles.subtitle}>
            YouTube videolarını arayın, resmi gömülü IFrame oynatıcı üzerinden izleyin ve kendi
            kayıtlı video referans listenizi kişisel notlarınızla yönetin.
          </p>
        </div>
        {feedback && (
          <div className={styles.feedback} role="status">
            {feedback}
          </div>
        )}
      </header>

      {/* Resmi YouTube IFrame Player */}
      <section className={styles.playerCard} aria-label="YouTube Gömülü Oynatıcı">
        {activeVideo ? (
          <>
            <div className={styles.playerFrameWrap}>
              <iframe
                key={activeVideo.videoId}
                className={styles.playerFrame}
                src={`https://www.youtube-nocookie.com/embed/${activeVideo.videoId}?rel=0`}
                title={activeVideo.title}
                allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
                referrerPolicy="strict-origin-when-cross-origin"
                allowFullScreen
              />
            </div>
            <div className={styles.playerMeta}>
              <div>
                <h2 className={styles.playerTitle}>{activeVideo.title}</h2>
                <p className={styles.playerChannel}>{activeVideo.channelTitle}</p>
              </div>
              <div className={styles.playerActions}>
                {isLoggedIn &&
                  (savedByYoutubeId.has(activeVideo.videoId) ? (
                    <span className={styles.savedTag}>Kayıtlı ✓</span>
                  ) : (
                    <button
                      type="button"
                      className={styles.primaryBtn}
                      disabled={savingVideoId === activeVideo.videoId}
                      onClick={() => handleSaveVideo(activeVideo)}
                    >
                      {savingVideoId === activeVideo.videoId ? 'Kaydediliyor…' : '+ Listeme Kaydet'}
                    </button>
                  ))}
                <a
                  href={`https://www.youtube.com/watch?v=${activeVideo.videoId}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className={styles.secondaryBtn}
                >
                  YouTube&apos;da Aç
                </a>
              </div>
            </div>
          </>
        ) : (
          <p className={styles.muted}>İzlemek için aşağıdan bir video seçin.</p>
        )}
      </section>

      <div className={styles.grid}>
        {/* Sol Kolon: YouTube Arama ve Sonuçlar */}
        <section className={styles.panel}>
          <div className={styles.panelHeader}>
            <h2 className={styles.panelTitle}>YouTube Keşif ve Arama</h2>
            <span className={styles.badge}>{sourceLabel}</span>
          </div>

          <form onSubmit={handleSearchSubmit} className={styles.searchForm}>
            <input
              type="search"
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              placeholder="Video ara veya YouTube bağlantısı / ID yapıştır..."
              maxLength={200}
              className={styles.input}
              aria-label="YouTube video ara"
            />
            <button type="submit" className={styles.primaryBtn} disabled={searching}>
              {searching ? 'Aranıyor…' : 'Ara'}
            </button>
          </form>

          {searchNotice && <div className={styles.banner}>{searchNotice}</div>}
          {searchError && (
            <div className={styles.errorBox} role="alert">
              {searchError}
            </div>
          )}

          {searching ? (
            <p className={styles.muted} role="status">
              Videolar yükleniyor…
            </p>
          ) : searchResults.length === 0 ? (
            <p className={styles.muted}>Aramanızla eşleşen gömülebilir video bulunamadı.</p>
          ) : (
            <div className={styles.resultsGrid}>
              {searchResults.map((video) => {
                const isPlaying = activeVideo?.videoId === video.videoId;
                const isSaved = savedByYoutubeId.has(video.videoId);
                return (
                  <article
                    key={video.videoId}
                    className={`${styles.videoCard} ${isPlaying ? styles.videoCardActive : ''}`}
                  >
                    <button
                      type="button"
                      className={styles.thumbButton}
                      onClick={() =>
                        setActiveVideo({
                          videoId: video.videoId,
                          title: video.title,
                          channelTitle: video.channelTitle,
                          thumbnailUrl: video.thumbnailUrl,
                        })
                      }
                      aria-label={`${video.title} videosunu oynat`}
                    >
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={video.thumbnailUrl}
                        alt={video.title}
                        className={styles.thumbImg}
                        loading="lazy"
                      />
                    </button>
                    <div className={styles.cardBody}>
                      <h3 className={styles.cardTitle}>{video.title}</h3>
                      <p className={styles.cardMeta}>
                        {video.channelTitle}
                        {video.publishedAt ? ` · ${formatDate(video.publishedAt)}` : ''}
                      </p>
                      <div className={styles.cardActions}>
                        <button
                          type="button"
                          className={styles.secondaryBtn}
                          onClick={() =>
                            setActiveVideo({
                              videoId: video.videoId,
                              title: video.title,
                              channelTitle: video.channelTitle,
                              thumbnailUrl: video.thumbnailUrl,
                            })
                          }
                        >
                          {isPlaying ? 'Oynatılıyor' : '▶ İzle'}
                        </button>
                        {isLoggedIn &&
                          (isSaved ? (
                            <span className={styles.savedTag}>Kayıtlı ✓</span>
                          ) : (
                            <button
                              type="button"
                              className={styles.primaryBtn}
                              disabled={savingVideoId === video.videoId}
                              onClick={() =>
                                handleSaveVideo({
                                  videoId: video.videoId,
                                  title: video.title,
                                  channelTitle: video.channelTitle,
                                  thumbnailUrl: video.thumbnailUrl,
                                })
                              }
                            >
                              {savingVideoId === video.videoId ? 'Kaydediliyor…' : '+ Kaydet'}
                            </button>
                          ))}
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </section>

        {/* Sağ Kolon: Kişisel Kayıtlı Video Listesi */}
        <section className={styles.panel}>
          <div className={styles.panelHeader}>
            <h2 className={styles.panelTitle}>
              Kayıtlı Video Listem {isLoggedIn ? `(${savedVideos.length})` : ''}
            </h2>
            {username && <span className={styles.badge}>{username}</span>}
          </div>

          {!isLoggedIn ? (
            <div className={styles.loginPrompt}>
              <p className={styles.muted}>
                Beğendiğiniz YouTube videolarını veritabanına kaydetmek, kişisel not eklemek ve
                profilinizden yönetmek için giriş yapın.
              </p>
              <Link href="/login?next=/videos" className={styles.primaryBtn}>
                Giriş yap
              </Link>
            </div>
          ) : (
            <>
              <form onSubmit={handleSavedFilterSubmit} className={styles.searchForm}>
                <input
                  type="search"
                  value={savedFilterInput}
                  onChange={(e) => setSavedFilterInput(e.target.value)}
                  placeholder="Kayıtlı videolarımda veya notlarımda ara..."
                  maxLength={200}
                  className={styles.input}
                  aria-label="Kayıtlı videolarımda ara"
                />
                <button type="submit" className={styles.secondaryBtn} disabled={loadingSaved}>
                  Filtrele
                </button>
              </form>

              {savedError && (
                <div className={styles.errorBox} role="alert">
                  {savedError}
                </div>
              )}

              {loadingSaved ? (
                <p className={styles.muted} role="status">
                  Kayıtlı videolar yükleniyor…
                </p>
              ) : savedVideos.length === 0 ? (
                <p className={styles.muted}>
                  Henüz kayıtlı videonuz yok. Sol taraftaki sonuçlardan &ldquo;+ Kaydet&rdquo; ile
                  listenize video referansı ekleyebilirsiniz.
                </p>
              ) : (
                <div className={styles.savedList}>
                  {savedVideos.map((item) => {
                    const isEditing = editingId === item.saved_video_id;
                    const isDeleting = confirmDeleteId === item.saved_video_id;
                    const busy = mutatingId === item.saved_video_id;
                    const thumb =
                      item.thumbnail_url ||
                      `https://i.ytimg.com/vi/${item.youtube_video_id}/hqdefault.jpg`;

                    return (
                      <article key={item.saved_video_id} className={styles.savedItem}>
                        <div className={styles.savedRow}>
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img
                            src={thumb}
                            alt={item.video_title}
                            className={styles.savedThumb}
                            loading="lazy"
                          />
                          <div className={styles.savedInfo}>
                            <h3 className={styles.savedTitle}>{item.video_title}</h3>
                            <p className={styles.cardMeta}>
                              {item.channel_title || 'YouTube Kanalı'} ·{' '}
                              {formatDate(item.saved_at)}
                            </p>
                          </div>
                        </div>

                        {item.personal_note && !isEditing && (
                          <p className={styles.savedNote}>{item.personal_note}</p>
                        )}

                        {isEditing ? (
                          <form
                            className={styles.noteForm}
                            onSubmit={(e) => handleUpdateNote(e, item.saved_video_id)}
                          >
                            <textarea
                              rows={3}
                              maxLength={1000}
                              value={editNote}
                              onChange={(e) => setEditNote(e.target.value)}
                              placeholder="Bu video hakkında kişisel notunuzu yazın..."
                              className={styles.textarea}
                              disabled={busy}
                            />
                            <div className={styles.cardActions}>
                              <button type="submit" className={styles.primaryBtn} disabled={busy}>
                                {busy ? 'Kaydediliyor…' : 'Notu Kaydet'}
                              </button>
                              <button
                                type="button"
                                className={styles.secondaryBtn}
                                disabled={busy}
                                onClick={() => {
                                  setEditingId(null);
                                  setEditNote('');
                                }}
                              >
                                Vazgeç
                              </button>
                            </div>
                          </form>
                        ) : (
                          <div className={styles.cardActions}>
                            <button
                              type="button"
                              className={styles.secondaryBtn}
                              onClick={() =>
                                setActiveVideo({
                                  videoId: item.youtube_video_id,
                                  title: item.video_title,
                                  channelTitle: item.channel_title || 'YouTube Kanalı',
                                  thumbnailUrl: thumb,
                                })
                              }
                            >
                              ▶ İzle
                            </button>
                            <button
                              type="button"
                              className={styles.secondaryBtn}
                              disabled={busy}
                              onClick={() => {
                                setEditingId(item.saved_video_id);
                                setEditNote(item.personal_note ?? '');
                                setConfirmDeleteId(null);
                              }}
                            >
                              {item.personal_note ? 'Notu Düzenle' : 'Not Ekle'}
                            </button>
                            <button
                              type="button"
                              className={styles.dangerBtn}
                              disabled={busy}
                              onClick={() => {
                                setConfirmDeleteId(item.saved_video_id);
                                setEditingId(null);
                              }}
                            >
                              Sil
                            </button>
                          </div>
                        )}

                        {isDeleting && (
                          <div className={styles.confirmRow}>
                            <span>Bu video kayıtlı listenizden silinsin mi?</span>
                            <button
                              type="button"
                              className={styles.dangerBtn}
                              disabled={busy}
                              onClick={() => handleDeleteSaved(item.saved_video_id)}
                            >
                              {busy ? 'Siliniyor…' : 'Evet, Sil'}
                            </button>
                            <button
                              type="button"
                              className={styles.secondaryBtn}
                              disabled={busy}
                              onClick={() => setConfirmDeleteId(null)}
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
            </>
          )}
        </section>
      </div>
    </main>
  );
}
