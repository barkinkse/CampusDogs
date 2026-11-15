# Campus Dogs — Merkezi Teknik Bağlam ve Devir Belgesi

> **Son kaynak incelemesi:** 9 Kasım 2026
> **İnceleme kapsamı:** Yerel Git çalışma ağacı, uygulama kaynakları, package manifest/lockfile, Xcode projesi, Supabase migration ve Function kaynakları, ESP32 firmware ve mevcut dokümantasyon.
> **Değişiklik sınırı:** Bu incelemede uygulama kaynakları değiştirilmedi; yalnız bu belge güncellendi. Çalışma ağacındaki Bluetooth/eşleme değişiklikleri önceden var olan, commitlenmemiş işlerdir ve korunmuştur. Cloud migration, deploy veya veri işlemi yapılmamıştır.

Durum sözlüğü: **DONE** doğrudan build/test veya fiziksel kanıtla doğrulandı; **IMPLEMENTED** kaynakta bulunuyor fakat yeterli E2E kanıt yok; **IN PROGRESS** çalışma ağacında tamamlanmamış/uygulanmamış iş; **PLANNED** kodda yok; **BLOCKED** dış sistem veya insan kararı bekliyor; **UNKNOWN** kaynak kanıtı yetersiz.

## 1. Proje özeti

Campus Dogs, üniversite kampüsündeki köpekler için kamuya açık bilgi deneyimini ve idari operasyonları aynı Supabase arka ucunda birleştiren iki istemcili bir üründür.

- `apps/ios`: Hesapsız üye uygulaması; aktif köpek profili, kamuya açık bakım/sağlık verisi, duyuru, son kaydedilen konum, anonim gözlem bildirimi ve PawLink BLE keşfi sunar.
- `apps/admin`: Kimliği doğrulanmış yönetici SPA’sı; köpek, fotoğraf, sağlık kaydı, bakım ikonu, tasma-atama, rapor, duyuru ve son konum operasyonlarını yönetir.
- `supabase`: PostgreSQL şeması, RLS, Storage policy kaynakları, geliştirme seed’i ve Deno Edge Function kaynaklarıdır.
- Kök dizindeki `tasma.ino` fiziksel tasma peripheral firmware’i, `PAWLINK_MASTER_SUPABASE.ino` ise tasma ile Supabase arasında çalışan ESP32 merkezi firmware’idir. Firmware bu proje görevi için salt okunur kabul edilmelidir.

## 2. Ürün vizyonu, problem ve kullanıcılar

Ürün, kampüs köpekleriyle ilgili sağlık/bakım uyarılarını, duyuruları ve gözlemleri kontrollü biçimde görünür kılmayı; özel yönetim verisini kamu verisinden ayırmayı amaçlar. Harita verisi canlı takip değil, `dog_locations` tablosundaki son kaydedilen noktadır.

| Kullanıcı | Temel yolculuk | Yetki sınırı |
| --- | --- | --- |
| Anonim üye | Aktif köpekleri inceler, kamu sağlık/bakım bilgisini ve duyuruları okur, gözlem bildirir; BLE’de bulunan tasmanın eşleştiği köpeği seçip telefon konumunu tek seferlik günceller. | Auth yok; RLS ile yalnız public veri ve izinli RPC. |
| Normal yönetici | Köpek/sağlık/ikon/tasma/rapor/duyuru yönetir. | Supabase Auth + `is_admin()` + RLS. |
| Süper yönetici | `create-admin` Edge Function üzerinden normal yönetici oluşturabilir. | `is_super_admin()` gerekli; web panelinde bu çağrı için görünür bir sayfa yok. |
| Donanım geliştiricisi | PawLink firmware’ini sürdürür. | C++ firmware’i iOS uygulamasınca değiştirilmez. |

## 3. Ürün özellikleri ve gerçek durum

| Özellik | Gerçek uygulama | Durum |
| --- | --- | --- |
| Aktif köpek listesi/profili | `SupabaseDogRepository.activeDogs()` aktif köpek, ikon ve son konumu birleştirir; `DogsView`/`DogDetailView` görüntüler. | IMPLEMENTED |
| Dinamik yaş | `ProfileAgeMetadataView` doğum tarihinden takvim tabanlı yıl/ay hesaplar. | IMPLEMENTED |
| Kamu sağlık geçmişi | `HealthHistorySection` yalnız `is_public=true` kayıtları okur. | IMPLEMENTED |
| Bakım ikonları | Admin SVG, iOS PDF asset’leri ve `icon_key` eşlemesi kullanılır. | IMPLEMENTED |
| Anonim gözlem bildirimi | `HealthReportView` → `member_reports` insert; fotoğraf yok, açıklama sınırı 4000. | IMPLEMENTED; canlı insert doğrulanmadı |
| Duyurular | iOS yalnız yayınlanmış kayıtları okur; admin yayınlar/yayından kaldırır. | IMPLEMENTED |
| Son konum haritası | iOS MapKit ve web OSM, son kayıtlı koordinatı gösterir. | IMPLEMENTED; canlı veri doğrulaması sınırlı |
| Köpek/fotoğraf CRUD | Admin `DogsPage`/`adminRepository`; upload → DB path → eski object cleanup sırası. | IMPLEMENTED; role/Storage E2E eksik |
| Sağlık/tasma/ikon/rapor/duyuru yönetimi | İlgili admin sayfaları ve repository metotları var. | IMPLEMENTED; Cloud role matrix eksik |
| Gerçek BLE keşfi | `CoreBluetoothScanner`, firmware’in `0xFF 0xFF + DOG-*` manufacturer data biçimini ayrıştırır. Kullanıcı tarafından fiziksel iPhone’da keşif doğrulandı. | DONE (keşif) |
| BLE → köpek → telefon konumu | Çalışma ağacında yeni public RPC migration + iOS UI/repository kodu var; migration Cloud’a uygulanmadı. | IN PROGRESS / BLOCKED |
| Admin oluşturma | Güvenli CORS ve master-admin kontrolü olan `create-admin` kaynakta var; panel UI çağrısı yok. | IMPLEMENTED; deploy UNKNOWN |

## 4. İşlevsel ve işlevsel olmayan gereksinimler

Temel işlevsel gereksinimler: aktif köpeklerin görünmesi; kamu bakım/sağlık ayrımı; admin CRUD; anon gözlem bildirimi; duyuru yayını; collar envanter/ataması; son-konum gösterimi; PawLink keşfi ve yalnız doğrulanmış eşleme varsa telefon GPS ile konum güncellemesidir.

İşlevsel olmayan hedefler: Türkçe hata/boş/yükleme durumları, RLS-first yetkilendirme, istemcide yalnız publishable key, özel sağlık/notların kapalı kalması, iOS 17+ desteği, mobil web kullanılabilirliği ve gerçek zamanlı takip iddiasından kaçınmadır. Pagination, offline destek, merkezi cache, telemetry, rate limiting ve CI henüz yoktur.

## 5. Depo yapısı ve Git durumu

```text
campus-dogs/
├── apps/admin/                  React 19 + TypeScript + Vite yönetim SPA’sı
├── apps/ios/                    SwiftUI iPhone uygulaması ve Xcode projesi
├── supabase/
│   ├── migrations/              001–006 uygulanacak kaynaklar + yeni 007 bekleyen migration
│   ├── functions/               create-admin ve invite-admin Deno kaynakları
│   ├── seed.sql                 tekrarlanabilir development fixture’ı
│   └── config.toml              yerel CLI portları
├── docs/                        ürün, güvenlik, kullanım, denetim ve tasarım belgeleri
├── tasma.ino                    PawLink tasma ESP32 peripheral firmware’i
└── PAWLINK_MASTER_SUPABASE.ino  ESP32 central/Supabase köprü firmware’i
```

İnceleme anında dal `feature/bluetooth-dog-location-flow` idi. Son commitler `01dc917 Add files via upload` ve `36f49d2 Initial commit: Campus Dogs application` idi. Çalışma ağacında iOS BLE/eşleme dosyaları ve `202611040007_resolve_public_pawlink_dog.sql` değişmiş/izlenmemişti; bunlar bu denetimde korunmuştur. Commit, stage, reset veya push yapılmadı.

## 6. Teknoloji yığını ve bağımlılık özeti

| Katman | Doğrulanmış sürüm/kaynak | Kullanım |
| --- | --- | --- |
| Web | React manifest `^19.1.1`, lockfile `19.3.1`; React Router manifest `^7.8.2`, lockfile `7.18.5` | Admin SPA, route ve navigation. |
| Web build | TypeScript manifest `^5.9.2`, Vite manifest `^7.1.3`/build `7.3.7` | `tsc -b`, Vite production bundle. |
| Web SDK | `@supabase/supabase-js` manifest `^2.57.4`, lockfile `2.118.0` | Auth, PostgREST, Storage, RPC. |
| iOS | Swift/SwiftUI, deployment target iOS 17.0 | Üye uygulaması. |
| iOS SDK | `supabase-swift` `2.55.6` (`Package.resolved`) | PostgREST, RPC, Storage public URL. |
| Apple çerçeveleri | CoreBluetooth, CoreLocation, MapKit | BLE tarama, tek koordinat, harita. |
| Backend | Supabase PostgreSQL/Auth/Storage/Edge Functions | Veri, yetki, dosya, Function. |
| Function | Deno + `@supabase/supabase-js@2` ESM | Admin provisioning. |
| Harita | MapKit ve OpenStreetMap tile URL | iOS/web son konum. |
| Deploy adayı | `apps/admin/vercel.json` | SPA rewrite var; canlı Vercel deploy UNKNOWN. |

Admin tarafında bağımsız form/cache/state kütüphanesi yoktur; React `useState`, `useAsyncData` ve CSS kullanılır. iOS lockfile’daki `swift-crypto`, `swift-clocks`, `swift-asn1` vb. supabase-swift transitif bağımlılıklarıdır. Dependency güncelliği dış kaynak üzerinden denetlenmedi.

## 7. Sistem mimarisi ve desenler

```mermaid
flowchart LR
  M[Anonim üye] --> IOS[SwiftUI iOS]
  A[Yönetici] --> WEB[React/Vite SPA]
  IOS -->|publishable key; PostgREST/RPC| SB[Supabase]
  WEB -->|JWT; PostgREST/Auth/Storage| SB
  SB --> DB[(PostgreSQL + RLS)]
  SB --> ST[Storage]
  SB --> AU[Auth]
  WEB -->|master-admin only| CA[create-admin Function]
  CA -->|service role environment| AU
  C[PawLink collar] -->|BLE advertising| IOS
  MASTER[ESP32 master] -->|BLE central write| C
  MASTER -->|device-key HTTP| HW[hardware Function endpoint]
```

Özel REST sunucusu yoktur. İstemciler Supabase’e doğrudan erişir; gerçek yetki katmanı RLS/Storage policy’dir, web route guard sadece UX katmanıdır. iOS DTO/repository ayrımı kullanır; admin `adminRepository.ts` veri erişimini merkezileştirir. Ekran-local state tercih edilmiştir; global cache/store yoktur.

Önemli tasarım kararları:

- `dog_locations` köpek başına tek satırlı “last known location” upsert modelidir, tarihçe/telemetri değildir.
- Fotoğraf değiştirme sırası eski görselin yanlışlıkla erken silinmesini önler.
- Care icon anahtarları iOS/admin arasında kalıcı sözleşmedir; bilinmeyen anahtar `other`e düşer.
- BLE kimliği cihaz MAC adresiyle değil firmware manufacturer data içindeki collar ID ile belirlenir.
- Collar-to-dog ilişkisi üyeye tablo SELECT açılarak değil dar kapsamlı SECURITY DEFINER RPC ile çözülmek üzere tasarlanmıştır; bu RPC henüz Cloud’da değildir.

## 8. Ana modüller ve giriş noktaları

### Admin

| Dosya | Sorumluluk |
| --- | --- |
| `src/main.tsx` | React root, `BrowserRouter`, global/audit CSS. |
| `src/app/App.tsx` | Login ve korunan dashboard/dogs/health/care-icons/collars/reports/announcements/dog-map route’ları. |
| `src/app/ProtectedRoute.tsx` | Session + `rpc('is_admin')` ile UX guard. |
| `src/layouts/AdminLayout.tsx` | Desktop sidebar, mobil drawer, logout. |
| `src/services/supabase.ts` | `VITE_SUPABASE_URL` ve `VITE_SUPABASE_PUBLISHABLE_KEY` ile typed client. |
| `src/services/adminRepository.ts` | DB/Storage çağrıları, dog save stage diagnostics, fotoğraf işlemleri. |
| `src/pages/*` | Her yönetim kullanım senaryosunun ekranı. |

### iOS

| Dosya | Sorumluluk |
| --- | --- |
| `App/CampusDogsApp.swift` | `@main`, root `NavigationStack`, home reset ve config-yok ekranı. |
| `Core/Network/SupabaseConfiguration.swift` | Info.plist’ten publishable config alır; eksikte client `nil`. |
| `Models/DatabaseModels.swift` | Supabase snake_case DTO’ları; çalışma ağacında `PublicPawLinkDog` da vardır. |
| `Services/SupabaseRepositories.swift` | Dog/health/announcement/report/location repository’leri ve çalışma ağacında PawLink eşleme repository’si. |
| `Features/Dogs/DogsViews.swift` | Liste, profil, dinamik yaş, bakım/sağlık/konum sekmeleri. |
| `Features/Bluetooth/DemoBluetoothView.swift` | Gerçek tarama sonucu → eşleme → telefon konumu → Location sekmesi akışı. |
| `Core/Bluetooth/BluetoothScanner.swift` | `BluetoothScanner`, gerçek `CBCentralManager`, parse/dedup/timeout/state. |
| `Core/Location/OneShotLocationProvider.swift` | iOS izin ve tek seferlik konum callback’leri. |

## 9. Kritik yürütme ve veri akışları

### Üye köpek profili

`DogsView` → `SupabaseDogRepository.activeDogs()` → `dogs`, `dog_care_icons`, `care_icons`, `dog_locations` ayrı sorguları → bellekte UUID ile birleştirme → `DogDetailView`. Profil konum sekmesi `ProfileLocationSection` ile konumu tekrar okur; bu, son başarılı location write sonrasında yeni değeri görmesini sağlar. Dört sorgudan birinin hatası tüm profil yüklemesini etkiler; cache veya partial result yoktur.

### Anonim gözlem bildirimi

`HealthReportView` aktif köpekleri yükler, açıklamayı trimler/4000 karaktere sınırlar ve `SupabaseMemberReportRepository.submit()` ile `member_reports` insert eder. RLS yalnız aktif köpeğe izin verir. Kimlik, history, CAPTCHA, dedup veya rate-limit yoktur.

### PawLink BLE → köpek → telefon konumu (çalışma ağacı)

```mermaid
sequenceDiagram
  participant U as Üye
  participant B as BluetoothScanView
  participant CB as CoreBluetoothScanner
  participant R as resolve_public_pawlink_dog RPC
  participant L as OneShotLocationProvider
  participant W as submit_dog_location RPC
  U->>B: Taramayı Başlat
  B->>CB: scanForPeripherals(nil)
  CB-->>B: 0xFFFF + DOG-* advertisement ID
  B->>R: advertisement identifier
  R-->>B: yalnız active dog UUID + name
  U->>B: Köpek adını seçer
  B->>L: currentLocation()
  L-->>B: telefon koordinatı
  B->>W: dog UUID, latitude, longitude
  W-->>B: başarı
  B->>B: DogDetailView(initialSection: .location)
```

Firmware kanıtı: `tasma.ino`, BLE server/peripheral olarak service `9f8c1000-6d2b-4baf-9e81-62f4d09c0001` ve writable characteristic `9f8c1001-6d2b-4baf-9e81-62f4d09c0001` oluşturur; advertisement’a service UUID eklemez. Local name tanımlıdır, ancak iOS yetkili eşleme için ona güvenmez. Manufacturer payload `0xFF, 0xFF, DOG_ID` biçimindedir. `PAWLINK_MASTER_SUPABASE.ino` NimBLE central olarak aynı manufacturer data’yı tarar ve collar’a yazar. iOS, service filtresi kullanmadan payload filtreler, aynı ID’yi deduplikasyon anahtarı yapar, 12 saniye sonra taramayı durdurur ve view kaybolunca temizler.

**Sınır:** Fiziksel BLE keşfi kullanıcı tarafından doğrulandı; database mapping/location write/navigation ancak `007` migration uygulanıp yetkili ortamda test edilince DONE olabilir. Telefon koordinatı collar GPS’i değildir.

### Admin dog/fotoğraf akışı

`DogsPage.DogForm.submit()` optional doğum tarihini `null` veya `YYYY-MM-DD` biçiminde gönderir. `adminRepository.saveDog()` row create/update yapar; seçili fotoğraf için upload, `photo_path` referans update ve eski object cleanup sırasını uygular. `dog-save` hataları stage bazlı geliştirici tanısı üretir, kullanıcı genel mesaj alır. Upload sonrası DB referansı başarısızsa yeni object cleanup denenir; eski object korunur.

### Care icon/tasma akışı

`CareIconsPage` ortak `care_icons` metadatasını ve `dog_care_icons` M:N ilişkisini yönetir. `setDogIcons()` delete-then-insert yapar ve transaction değildir; insert hatası eski atamaları boş bırakabilir. `CollarsPage` adminlerin hardware/advertisement identifier kaydetmesine, aktif atama yapmasına ve atamayı kaldırmasına izin verir. Bu admin verisi anonim üye tarafından doğrudan okunamaz.

## 10. Veritabanı mimarisi

| Tablo | Amaç | Önemli sınır |
| --- | --- | --- |
| `admin_users` | Auth user–admin eşlemesi | 005 ile `is_super_admin`; auth user FK. |
| `dogs` | Ana köpek profili | UUID, ad check, health enum, `is_active`. |
| `collars` | Donanım envanteri | Unique `hardware_identifier`, unique nullable `advertisement_identifier`. |
| `dog_collar_assignments` | Atama geçmişi | `unassigned_at is null` için aktif atama unique indexleri. |
| `dog_locations` | Son nokta | `dog_id` PK, koordinat aralığı check; geçmiş değildir. |
| `health_records` | Sağlık geçmişi | Public/private ayrımı. |
| `care_icons`, `dog_care_icons` | İkon ve M:N atama | Ortak sözleşme. |
| `member_reports` | Anonim gözlem | açıklama 1–4000, enum severity/status. |
| `admin_notes` | Özel notlar | admin-only; author değişmez trigger’ı. |
| `announcements` | Taslak/yayın | `is_published`, `published_at`, `image_path`. |

Migration geçmişi `202611040001`–`006`dır. Çalışma ağacındaki `202611040007_resolve_public_pawlink_dog.sql`, aktif collar + aktif assignment + aktif dog koşullarını karşılayan tek satırda sadece `dog_id`, `dog_name` döndürür. `SECURITY DEFINER`, explicit `pg_catalog, public` search path, input regex/uzunluk kontrolü, `revoke all` ve yalnız `anon, authenticated` execute grant kullanır. Bu migration yereldir, Cloud’a uygulanmamıştır.

`supabase/seed.sql` repeatable development verisidir; manuel SQL Editor içindir. Gerçek GPS, Bluetooth hardware ID, üye kimliği veya credential oluşturmaz.

## 11. API ve dış entegrasyonlar

İç HTTP controller yoktur. İstemciler Supabase PostgREST, RPC, Auth ve Storage çağrılarını SDK ile yapar.

| Yüzey | Çağrı/kimlik | Not |
| --- | --- | --- |
| RPC | `is_admin()`, `is_super_admin()` | Web guard ve Function yetkisi; DB RLS asıl otoritedir. |
| RPC | `submit_dog_location(uuid,double,double)` | Anonim/auth execute; active dog + koordinat aralığı doğrular, source doğrulamaz. |
| RPC | `resolve_public_pawlink_dog(text)` | 007 uygulanırsa anon/auth eşleme için dar read surface. |
| Storage | `dog-images`, report/announcement buckets | Policy kaynakları mevcut; Cloud bucket ayarları/deploy ayrı doğrulama gerektirir. |
| Function | `create-admin` | OPTIONS, explicit local CORS allowlist, caller JWT + `is_super_admin`, Function environment service role. |
| Function | `invite-admin` | Alternatif eski admin invite yolu; SPA çağırmıyor ve CORS modeli daha zayıf. |
| Harita | OSM tile endpoint / MapKit | Webde OSM attribution/policy yüksek trafik için ayrı değerlendirilmelidir. |

Firmware master kaynakta donanım amaçlı bir HTTP endpoint kullanır. iOS bunu çağırmaz; iOS’ta device key veya service role bulunmamalıdır. Firmware kaynağında sabit hassas yapılandırma değişkenleri bulunduğu gözlendi; değerler bu belgede verilmez.

## 12. Kimlik, yetki ve güvenlik mimarisi

| Kaynak | Anonim okuma/yazma | Yönetici | Kanıt |
| --- | --- | --- | --- |
| Aktif `dogs` | Select | Yönetim | `001_initial_schema.sql` policy. |
| Public health/ikon/aktif icon ilişkisi | Select | Yönetim | RLS public condition. |
| `dog_locations` | Aktif dog için Select; location RPC execute | Yönetim | Public select + security definer RPC. |
| `member_reports` | Aktif dog için Insert | Yönetim | Insert check/admin policy. |
| `announcements` | Published Select | Yönetim | Published/admin policy. |
| `collars`, assignments, notes, admin users | Doğrudan erişim yok | Yönetim | Admin-only policy. |
| PawLink mapping (007) | Sadece dog UUID/name | Tablo yönetimi | Function özel projection döndürür. |

İstemci publishable key kullanır; service-role yalnız Edge Function environment’ında bulunmalıdır. `ProtectedRoute` güvenlik sınırı değildir; HTTP/RPC tabanlı RLS zorunludur.

## 13. Konfigürasyon, build, çalıştırma ve deploy

| Konum | Değişken | Amaç |
| --- | --- | --- |
| `apps/admin/.env.local` | `VITE_SUPABASE_URL`, `VITE_SUPABASE_PUBLISHABLE_KEY` | Web client. |
| `apps/ios/Config/Supabase.xcconfig` | `SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY` | Build-time Info.plist expansion. |
| Edge Function environment | `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY` | Server-side admin provisioning. |

```sh
cd apps/admin && npm run dev
cd apps/admin && npm run build

xcodebuild -project apps/ios/CampusDogs.xcodeproj -scheme CampusDogs \
  -configuration Debug -destination 'platform=iOS Simulator,name=iPhone 16,OS=18.6' \
  -derivedDataPath /tmp/CampusDogsAuditDerivedData build

# Yalnız insan onayıyla; otomatik uygulanmadı.
supabase migration list
supabase db push
```

`supabase/config.toml` sadece local portları (`54321`, `54322`) ve proje tanımını içerir. Docker/Compose, GitHub Actions/başka CI, TestFlight/App Store veya production observability pipeline kanıtı bulunmadı. Vercel yapılandırması SPA fallback’idir; deployment durumu UNKNOWN.

## 14. Test stratejisi ve doğrulanmış sonuçlar

| Kontrol | Sonuç | Kanıt/sınır |
| --- | --- | --- |
| `apps/admin: npm run build` | PASSED | 9 Kasım 2026; 108 module, Vite build başarılı. Büyük chunk/code-split öneri uyarısı var. |
| iOS Debug Simulator build | PASSED | 9 Kasım 2026; iPhone 16 / iOS 18.6, `BUILD SUCCEEDED`. AppIntents metadata uyarısı bağımlılık yokluğu nedeniyle non-blocking. |
| PawLink payload fixture kontrolü | PASSED (önceki BLE işi) | `DOG-001`, gelecekteki `DOG-*`, yanlış prefix/format ayrıştırıcı denemeleri. |
| Fiziksel BLE keşfi | PASSED (kullanıcı beyanı) | iPhone + gerçek collar ile keşif doğrulandı; simulator bunu kanıtlamaz. |
| Unit/integration/E2E target | NOT PRESENT / NOT EXECUTED | Xcode test target, admin test script, CI workflow bulunmadı. |
| Local `supabase db lint` | NOT VERIFIED | Local DB `127.0.0.1:54322` çalışmıyor; Cloud’a bağlanılmadı. |
| Cloud RLS/Storage/role/function/migration | NOT EXECUTED | Yetkili Cloud ortamı gerekir. |
| BLE→dog→GPS→profile flow | NOT VERIFIED | 007 uygulanmadan uçtan uca test edilemez. |

## 15. Logging, hata yönetimi ve reliability

Admin repository, dog save işlemlerinde `dog-create`, `dog-update`, `photo-upload`, `photo-reference`, `photo-delete` stage tanısı taşır; kullanıcıya genel hata sunar. iOS ekranları genel Türkçe hata/boş/yükleme durumları kullanır. `OneShotLocationProvider`, authorization, CoreLocation error domain/code, accuracy/timestamp ve koordinatı console’a yazan tanı logları içerir; merkezi telemetry yoktur.

BLE scanner state’leri powered off, unauthorized, unsupported, resetting, unavailable, scanning, discovery, stop ve timeout/no-match durumlarını kapsar. Kullanıcı ekranından teknik collar ID/RSSI gösterilmez; bunlar yalnız uygulama içi güvenli mapping için tutulur.

## 16. Güncel geliştirme durumu, çelişkiler ve roadmap

| Alan | Durum | Sonraki bağımlılık |
| --- | --- | --- |
| Web/iOS derlenebilirlik | DONE | Gerçek cihaz/Cloud kullanıcı yolculuğu. |
| Şema/RLS kaynakları 001–006 | IMPLEMENTED | Cloud migration/policy verification. |
| BLE discovery | DONE | Fiziksel keşif doğrulandı. |
| Public PawLink collar mapping | IN PROGRESS | 007 migration review + Cloud apply + assigned collar data. |
| GPS location update UX | IMPLEMENTED | Live RPC write sonucu. |
| Admin CRUD/Storage | IMPLEMENTED | Normal/master admin, Storage E2E test matrisi. |
| Production release | BLOCKED | CI, role/storage/function/device validation, monitoring, deployment kararı. |

Eski belgelerle önemli çelişkiler:

| Belge | Güncel kaynakla çelişki |
| --- | --- |
| `README.md`, `DEVELOPMENT_ROADMAP.md`, `BLUETOOTH_DESIGN.md`, user/presentation/technical guide’lar | Bluetooth’u mock/deferred olarak anlatır. Çalışma ağacında gerçek CoreBluetooth scanner vardır ve kullanıcı fiziksel keşfi doğrulamıştır. Bu belgeler güncellenmelidir. |
| Eski `PROJECT_CONTEXT.md` | Git yok, `CoreBluetoothScanner` boş ve BLE mock iddiaları artık yanlıştır. |
| `PRODUCT_SPEC.md` | Adminlerin eşit yetkili olduğunu söyler; 005 super-admin kavramını eklemiştir. |
| `MEMBER_APP_STATUS_REPORT.md` | Public health/BLE eksik/deferred olarak anılır; kaynak daha ileri durumdadır, ancak E2E kanıtları hâlâ sınırlıdır. |
| `PAWLINK_MASTER_SUPABASE.ino` ile task anlatımı | Master firmware source’daki endpoint adı, belirtilen hardware Function adıyla tutarsız görünür; iOS akışını etkilemez ama donanım sahibi doğrulamalıdır. |

## 17. Security, reliability ve teknik borç değerlendirmesi

| Seviye | Bulgu | Etki / öneri |
| --- | --- | --- |
| Critical | Firmware kaynaklarında sabit hassas Wi-Fi/device yapılandırması bulunuyor. | Repository erişimi genişse credential rotasyonu ve firmware secret provisioning tasarımı acildir; değerleri loglamayın/commit etmeyin. |
| High | `submit_dog_location` anon/auth tarafından çağrılabilir ve GPS kaynağını/collar yakınlığını server-side doğrulamaz. | Geçerli ama sahte koordinat public last location’ı değiştirebilir. Rate limit, plausibility, accuracy/timestamp ve trust modeli kararı gerekir. |
| High | 007 eşleme migration ve mevcut RLS/Storage/Function Cloud state’i doğrulanmadı. | Kaynak ile production davranışı ayrışabilir; kontrollü test matrisi zorunludur. |
| Medium | Anonymous report abuse koruması yok. | CAPTCHA/rate limit/dedup/monitoring değerlendirilmelidir. |
| Medium | Test target/CI/telemetry yok. | Regresyon ve production hata tespiti zayıf. |
| Medium | `setDogIcons()` delete-then-insert transaction değildir. | Kısmi hata ikon atamalarını boş bırakabilir; atomik RPC düşünülmeli. |
| Medium | `adminRepository.ts` büyük, çok alanı bağlar. | İşlevsel değişikliklerle birlikte domain bazlı bölme planlanmalı. |
| Low | Admin bundle için Vite chunk uyarısı. | Ölçümden sonra route-level lazy loading/manual chunks. |
| Low | Legacy `MockBluetoothScanner`, `LocationService`, `Dog.examples`, `mockData.ts` kaynakları kalmış. | Preview/test amacı netleştirilmeli veya planlı kaldırılmalı. |
| Informational | OSM doğrudan tile kullanımı. | Production trafik/attribution/policy uygunluğu incelenmeli. |

## 18. Mimari güçlü yönler ve önerilen iyileştirmeler

Güçlü yönler: public/private ayrımını RLS ile kurma; publishable/service-role ayrımı; iOS DTO/repository yapısı; fotoğraf replacement sırası; last-known-location’ın canlı takipten ayrılması; care-icon anahtar sözleşmesi; BLE ID’nin MAC/name yerine firmware payload’ından türetilmesi; yeni mapping tasarımının dar projection kullanmasıdır.

Öncelikli sırayla: (1) firmware credential riskini giderin, (2) 007’yi bağımsız SQL/RLS review sonrası apply edip active/inactive collar-assignment-dog testlerini yapın, (3) anonymous location write için ürün güvenlik kararını verin, (4) admin/storage/function role matrix çalıştırın, (5) minimal unit/integration testler ve CI ekleyin, (6) monitoring ve abuse controls tasarlayın. Büyük yeniden yazım yerine bu adımlar artımlı yapılmalıdır.

## 19. Gelecek geliştirici ve AI agent için zorunlu kısıtlar

1. Uygulanmış migration’ı değiştirmeyin; yeni DB davranışını yeni dosyada tanımlayın ve Cloud’a otomatik uygulamayın.
2. Service-role, device key, Wi-Fi password veya başka sırları iOS/web/README/loga koymayın.
3. RLS’i UI gizleme ile değiştirmeyin; public collar/assignment SELECT policy açmayın.
4. BLE firmware’i salt okunur tutun; iOS sadece doğrulanmış manufacturer payload ile çalışmalıdır.
5. Collar discovery, telefon GPS, last-known dog location ve gerçek collar telemetry farklı kaynaklardır; bunları eşdeğer göstermeyin.
6. Optional DATE için JS `null` kullanın; `"null"` veya boş string göndermeyin.
7. Fotoğraf sırasını upload → DB reference → old cleanup olarak koruyun.
8. Yeni public veri için migration/RLS → DTO/types → repository → UI/error state zincirini birlikte gözden geçirin.
9. Build başarısını Cloud E2E başarısı olarak raporlamayın.

## 20. İnsan onayı gereken bilinmeyenler ve başvuru dosyaları

İnsan/onay gerektirenler: 001–006’nın Cloud uygulanma durumu; 007’nin security review/apply sonucu; `DOG-001` collar kaydı ve Boncuk aktif ataması; `dog-images` bucket MIME/size ayarları; Function deploy/secrets/SMTP/Auth redirect; normal/super-admin role sonuçları; Vercel domain/environment; iOS signing/distribution; firmware endpoint tutarlılığı; production retention/rate-limit/monitoring politikası.

Başvuru dosyaları:

- Ürün: `README.md`, `docs/PRODUCT_SPEC.md`, `docs/CAMPUSDOGS_*`, `docs/DEVELOPMENT_ROADMAP.md`.
- Şema/security: `supabase/migrations/*.sql`, `supabase/seed.sql`, `docs/SECURITY.md`, `docs/PHASE_1_SECURITY_BACKEND_VERIFICATION.md`.
- Admin: `apps/admin/src/app/App.tsx`, `ProtectedRoute.tsx`, `services/adminRepository.ts`, `pages/*`.
- iOS: `CampusDogsApp.swift`, `Services/SupabaseRepositories.swift`, `Features/Dogs/DogsViews.swift`, `Features/Bluetooth/DemoBluetoothView.swift`, `Core/Bluetooth/BluetoothScanner.swift`, `Core/Location/OneShotLocationProvider.swift`.
- Firmware: `tasma.ino`, `PAWLINK_MASTER_SUPABASE.ino` (salt okunur).
