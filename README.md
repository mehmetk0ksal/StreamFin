# StreamFin

Geliştirme sunucusu bilgisayarınızda çalışır ve ekibin ortak Supabase PostgreSQL veritabanına bağlanır. Yeni kurulum için Node.js 24 kullanın.

Tüm modüller PostgreSQL’e `pg` sürücüsü üzerinden elle yazılmış SQL ile erişir. Sorgularda kullanıcıdan alınan değerler `$1`, `$2` gibi parametrelerle bağlanır. Rapor görünümlerini oluşturmak, kaldırmak ve önizlemek için sunucu `src/lib/admin-views.ts` içindeki önceden tanımlı SQL komutlarını kullanır.

## 1. Projeyi açın ve paketleri kurun

Teslim edilen kaynak klasörünü açın veya Git ile çalışıyorsanız repoyu klonlayın.

```bash
git clone https://github.com/mehmetk0ksal/StreamFin
cd StreamFin
```

Git ile çalışıyorsanız elle yazılmış SQL değişikliklerini içeren sürümü seçin. Örneğin klonunuzda `kerem/manual-sql` dalı varsa `git switch kerem/manual-sql` komutunu kullanın. Proje kökünde paketleri kurun.

```bash
npm install
```

## 2. Ortak Supabase bağlantısını ve oturumu ayarlayın

Proje kökünde (`package.json` yanında) `.env.local` dosyasını açın veya oluşturun. Ekip projesinin **Session pooler** adresini kullanın. Yerel PostgreSQL’den geçiyorsanız geliştirme sunucusunu durdurun ve mevcut `DATABASE_URL` satırını değiştirin. Kendi `TMDB_READ_ACCESS_TOKEN` değerinizi ve diğer servis ayarlarınızı koruyun.

```env
DATABASE_URL="postgresql://postgres.uganboyysvshzqpmwbxk:[SIFRE]@aws-1-eu-west-1.pooler.supabase.com:5432/postgres"
```

`[SIFRE]` yer tutucusunu köşeli parantezlerle birlikte ekibin veritabanı parolasıyla değiştirin. Yalnızca paroladaki özel karakterleri URL biçiminde kodlayın. Örneğin `@` için `%40`, `#` için `%23`, `%` için `%25` kullanın. Gerçek parolayı ve anahtarları kendi `.env.local` dosyanızda saklayın. Bu dosya Git tarafından dışlanır.

Uygulama oturum çerezlerini `JWT_SECRET` ile imzalar. Aynı veritabanıyla çalışmaya devam ediyorsanız mevcut anahtarınızı koruyun. **Farklı bir veritabanına geçiyorsanız** eski `JWT_SECRET` satırını `.env.local` dosyanızdan silin. İki veritabanında aynı kullanıcı numarası farklı kişilere ait olabilir. Anahtarı yenilemek eski çerezleri geçersiz kılar ve kullanıcılar yeniden giriş yapar.

Yeni klonda veya eski anahtarı sildikten sonra aşağıdaki komut rastgele bir anahtar üretip doğrudan `.env.local` dosyanıza ekler.

```bash
node --env-file=.env.local -e "if (process.env.JWT_SECRET === undefined) require('node:fs').appendFileSync('.env.local', '\nJWT_SECRET=' + require('node:crypto').randomBytes(32).toString('hex') + '\n')"
```

## 3. Sunucuyu Başlatın

`npm run dev` geliştirme sunucusunu başlatır. Üretim derlemesini almak için `npm run build` kullanın. `.env.local` dosyasındaki bağlantıyı değiştirdiğinizde geliştirme sunucusunu yeniden başlatın.

```bash
npm run dev
```

Windows PowerShell `npm.ps1` dosyasını engelliyorsa ilk kurulumda `npm.cmd install`, sunucuyu başlatırken `npm.cmd run dev` kullanın.

## 4. Bağlantıyı ve tabloları doğrulayın

Sunucu çalışırken [bağlantı testini](http://localhost:3000/api/test-db) açın. `"status": "success"` ve `serverTime` görmeniz, uygulamanın yapılandırılmış veritabanında `SELECT NOW()` sorgusunu çalıştırabildiğini gösterir.

Tabloları ayrıca kontrol etmek için ekip projesinin Supabase SQL Editor ekranında aşağıdaki salt okunur sorguyu çalıştırın. Her satırın `bulunan_tablo` sütununda bir tablo adı görünmelidir. Bu sütunda `NULL` varsa eksik tabloyu ekiple paylaşın. Ortak veritabanının şema ve indeks değişikliklerini ekip birlikte planlar.

```sql
SELECT ad, to_regclass('public.' || ad) AS bulunan_tablo
FROM (VALUES ('roles'), ('users'), ('playlists'), ('playlist_tracks'),
             ('media_reviews'), ('watchlists'), ('saved_videos'), ('moderation_logs')) AS tablolar(ad)
ORDER BY ad;
```

## Film ve dizi modülü

Kişisel inceleme ve izleme listesi işlemlerinde `requireAuth()` oturumu doğrular ve sorgular oturumdaki `user_id` ile sınırlandırılır. Yorum moderasyonunda `requireAdmin()` kullanıcının veritabanındaki rolünü denetler.

### Canlı TMDB kataloğu

Canlı arama, yapım ayrıntıları ve sezon verileri için TMDB hesabınızdaki **API Read Access Token** değerini `.env.local` dosyasına ekleyin ve geliştirme sunucusunu yeniden başlatın. [TMDB API ayarları](https://www.themoviedb.org/settings/api)

```env
TMDB_READ_ACCESS_TOKEN="[TMDB_OKUMA_BELIRTECI]"
```

Bu alan boşken uygulama sekiz yapımlık yerel önizleme kataloğunu gösterir. Her iki katalogda da kişisel incelemeler ve izleme listeleri PostgreSQL’e kaydedilir. Önizlemedeki *Vezir Gambiti* görsellerinin kaynağı [TVmaze](https://www.tvmaze.com/shows/41428/the-queens-gambit).

### Modülü deneyin

1. Katalogda film veya dizi adına göre arama yapabilir, yapım türü ve birden fazla kategori seçebilirsiniz. [Film ve dizi kataloğu](http://localhost:3000/movies)
2. Bir hesap açın veya giriş yapın. Örneğin **Vezir Gambiti** sayfasında diziyi izleme listenize ekleyip durumunu **İzliyorum** olarak seçin. [Dizi ayrıntıları](http://localhost:3000/movies/tv/87739)
3. Dizinin kendisine, **1. Sezon** sayfasına ve ilk bölüm **Openings**’e ayrı ayrı 1–10 puan verin. İsterseniz puanla birlikte bir inceleme yazın. Her sayfada o içeriğin görünür topluluk değerlendirmeleri ve puan ortalaması yer alır. [İlk bölüm](http://localhost:3000/movies/tv/87739?season=1&episode=1)
4. **Arşivim** sayfasında kişisel kayıtlarınızı arayabilir, değerlendirmelerinizi düzenleyebilir, izleme durumunu değiştirebilir veya bir kaydı silebilirsiniz. [Kişisel arşiv](http://localhost:3000/movies/library)

### Yorum moderasyonu

`admin` rolündeki kullanıcılar [Yönetim sayfasında](http://localhost:3000/admin) bir değerlendirmeyi gerekçe girerek gizleyebilir veya yeniden yayımlayabilir. Gizlenen değerlendirme topluluk listesinden ve puan ortalamasından çıkar. Yazar, kaydı **Arşivim** sayfasında görmeye devam eder. Her görünürlük değişikliği, yönetici kimliği ve gerekçesiyle `moderation_logs` tablosuna kaydedilir.

## Video modülü (YouTube entegrasyonu ve kayıtlı video listeleri)

### Canlı YouTube araması

Anahtar kelimeyle canlı YouTube araması yapmak için kendi Google Cloud projenizden oluşturduğunuz **YouTube Data API v3** anahtarını `.env.local` dosyanıza ekleyin ve geliştirme sunucusunu yeniden başlatın. Her ekip üyesi kendi API anahtarını kullanmalıdır.

```env
YOUTUBE_API_KEY="[KENDI_YOUTUBE_API_ANAHTARINIZ]"
```

- `YOUTUBE_API_KEY` tanımlı değilken [Videolar sayfası](http://localhost:3000/videos) örnek önizleme videolarını gösterir; ayrıca doğrudan bir YouTube video bağlantısı veya 11 karakterlik video kimliği yapıştırarak resmi gömülü oynatıcıda izleyebilir ve veritabanına kaydedebilirsiniz.
- YouTube Data API kotasını korumak için aramalar yalnızca form gönderildiğinde çalışır ve sonuçlar sunucu tarafında 10 dakika önbelleğe alınır.
- Videolar yalnızca resmi YouTube IFrame Player üzerinden oynatılır; medya dosyası barındırma veya indirme yapılmaz. Giriş yapmış kullanıcılar `saved_videos` tablosunda kendi video referanslarını ve kişisel notlarını oluşturabilir, filtreleyebilir, güncelleyebilir ve silebilir.

## Yönetim paneli, raporlama ve rapor view yönetimi (Admin)

`admin` rolündeki kullanıcılar [Yönetim Paneli](http://localhost:3000/admin) üzerinden dört sekmeye erişebilir (tüm API uç noktaları sunucu tarafında `requireAdmin()` ile korunur):

1. **Değerlendirme Moderasyonu:** Değerlendirmeleri gerekçe girerek gizleme veya yeniden yayımlama.
2. **Moderasyon Kayıtları:** `moderation_logs`, `users` ve `media_reviews` tablolarını birleştiren denetim günlüğü ve işlem türü filtresi.
3. **Veritabanı Raporları (DQL):** `SELECT`, `JOIN`, `GROUP BY`, `AVG` ve `COUNT` sorgularıyla platform özeti, en çok değerlendirilen içerikler, kullanıcı etkinlik dağılımı, izleme listesi durumları ve en çok kaydedilen YouTube videoları/kanalları.
4. **Rapor View Yönetimi (DDL):** Yalnızca önceden tanımlı `vw_streamfin_*` rapor görünümleri için `CREATE OR REPLACE VIEW`, `DROP VIEW IF EXISTS` ve canlı `SELECT` önizleme işlemleri. Referans SQL tanımları `db/views/predefined_report_views.sql` dosyasında, ek indeks migration'ı ise `db/migrations/002_videos_and_admin_indexes.sql` dosyasındadır.

## İsteğe bağlı yerel PostgreSQL

Kendi veritabanınızda bağımsız çalışmak isterseniz `.env.local` içindeki `DATABASE_URL` için yerel bağlantınızı kullanın. Ortak veritabanından geçiyorsanız 2. adımdaki oturum anahtarını yenileme işlemini uygulayın. Ardından geliştirme sunucusunu yeniden başlatın. Bu veritabanındaki kayıtlar yerel diskinizde kalır.

```env
DATABASE_URL="postgresql://[KULLANICI]:[PAROLA]@127.0.0.1:[PORT]/streamfin"
```

Önceden kurulmuş gömülü Windows veritabanını kullanıyorsanız veriler `.streamfin-local/data` içindedir ve port `55432`’dir. Kapalıysa proje kökünde PowerShell ile başlatabilirsiniz.

```powershell
& '.\.streamfin-local\node_modules\@embedded-postgres\windows-x64\native\bin\pg_ctl.exe' -D '.\.streamfin-local\data' -l '.\.streamfin-local\postgres.log' start
```

Sıfırdan kurulumda önce yerel PostgreSQL sunucusunda boş bir `streamfin` veritabanı oluşturun. Proje kökünde aşağıdaki PowerShell komutunu çalıştırın. `5432` ve `postgres` yerine `.env.local` içindeki yerel bağlantınızın portunu ve kullanıcı adını yazın. `psql` gerektiğinde parolayı sorar.

```powershell
psql -X -h 127.0.0.1 -p 5432 -U postgres -d streamfin -v ON_ERROR_STOP=1 `
  -c 'BEGIN' -f .\db\schema.sql -c 'COMMIT' `
  -f .\db\migrations\002_videos_and_admin_indexes.sql
```

SQL düzenleyicisi kullanıyorsanız (örneğin pgAdmin Query Tool), aynı boş **yerel** veritabanına bağlanın. Önce `db/schema.sql` dosyasını, başarıyla tamamlandığında `db/migrations/002_videos_and_admin_indexes.sql` dosyasını açıp çalıştırın. Şema, `001_media_library_indexes.sql` içindeki film ve dizi indekslerini zaten oluşturur. `002` ise video ve moderasyon indekslerini ekler.

`db/schema.sql` yalnızca ilk kurulum içindir. StreamFin tabloları zaten kuruluysa eksik indeksleri eklemek için `db/migrations/001_media_library_indexes.sql` ve ardından `db/migrations/002_videos_and_admin_indexes.sql` dosyalarını çalıştırabilirsiniz. Her ikisi de `CREATE INDEX IF NOT EXISTS` kullanır. Ortak Supabase veritabanındaki değişiklikleri ekiple birlikte planlayın.
