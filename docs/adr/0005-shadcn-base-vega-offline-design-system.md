# ADR-0005: Shadcn `base-vega` (`b1Z5baiEa`) Offline-First Design System

- **Status:** Accepted
- **Tanggal:** 2026-12-02

## Konteks

Antarmuka EduPlanner saat ini dibangun dari campuran kelas CSS warisan (`.panel`, `.btn-*`, `.table-wrapper`, `.nav-item-active`), 481 kelas warna hardcoded `*-gray-*`, warna aksen ungu `#6246ea` dengan efek *colored glow shadow*, geometri serba membulat (`rounded-3xl` dan tombol `rounded-full`), serta shell navigasi manual (`Sidebar` datar dan `Topbar` dengan judul statis). Selain itu, proyek sudah menggunakan `@base-ui/react` (`base-nova`), namun masih memuat 306 pemanggilan ikon Material Symbols melalui font subset `294 KiB` (`material-symbols-rounded-subset.woff2`) dan membundel `@fontsource/inter`.

Kita ingin merombak total antarmuka EduPlanner menggunakan preset resmi shadcn `--preset b1Z5baiEa` (`base-vega`) agar tampilan bersih, terstruktur, dan bebas dari estetika generik, sambil mempertahankan penuh seluruh invarian *offline-first* PWA, kepatuhan CSP ketat (`font-src 'self' data:`), serta *bundle budget* (`Initial JS <= 750 KiB`, `largest lazy chunk <= 1600 KiB`, `offline precache <= 8.5 MiB`).

## Keputusan

1. **Adopsi Penuh Preset Shadcn `--preset b1Z5baiEa` (`base-vega`)**:
   - Memperbarui konfigurasi `components.json` ke style `base-vega` (di atas `@base-ui/react`), `baseColor: neutral`, `iconLibrary: lucide`, dan `menuAccent: bold`.
   - Mengadopsi 100% token warna `oklch` preset `b1Z5baiEa` (base `neutral`, `primary` & `accent` cobalt blue `oklch(0.488 0.243 264.376)`, `radius: 0.875rem`, token `--sidebar-*`, token `--chart-1..5`, serta dark mode netral `oklch(0.145 0 0)`).
   - Menambahkan hanya 2 token semantik domain tambahan (`--success` dan `--warning` berbasis `oklch` bernada kalem) untuk status akademik (absensi, KKM, dan toast).
   - Menghapus total `#6246ea`, *colored glow shadows*, tombol pill `rounded-full`, kartu `rounded-3xl`, kelas CSS warisan (`.panel`, `.btn-*`, `.table-wrapper`, `.nav-item-active`), dan hardcoded `*-gray-*`.
   - Menyelaraskan warna manifest PWA (`theme_color: #1447E6`, `background_color: #FFFFFF`) di `vite.config.ts`, `index.html`, dan `scripts/check-offline-build.mjs`.
2. **Tipografi Offline Lokal `Geist`**:
   - Mengganti `@fontsource/inter` dengan paket lokal `@fontsource-variable/geist` dan `@fontsource-variable/geist-mono` (diimpor dari `src/main.tsx` dan masuk ke precache Workbox), tanpa permintaan Google Fonts CDN apa pun sehingga 100% offline dan patuh CSP.
3. **Migrasi Penuh Ikon ke `lucide-react` & Pensiun Material Symbols**:
   - Mengganti seluruh pemanggilan `<Icon name="..." />` dengan impor langsung dari `lucide-react` (SVG inline *tree-shakeable*, 100% offline, menyatu dengan primitif shadcn `base-vega`).
   - Setelah seluruh fitur selesai dimigrasi, menghapus `src/components/ui/icon.tsx`, `material-symbols`, `subset-font`, `scripts/subset-material-icons.mjs`, dan berkas subset `material-symbols-rounded-subset.woff2` (~294 KiB), serta memperbarui `scripts/check-offline-build.mjs` agar memverifikasi precache font Geist lokal.
4. **Arsitektur Shell & Pola Halaman Terpadu**:
   - Merombak `AppLayout` memakai komponen resmi shadcn `Sidebar` varian `inset` (collapsible ke *icon rail* di desktop + `Sheet` di mobile) dengan pengelompokan navigasi semantik (**Ringkasan**, **Akademik**, **Pengajaran**) dan footer berisi `Pengaturan`, `Tentang`, profil guru + *theme switcher*, serta status offline tenang (tanpa `animate-pulse`).
   - Mengganti `Topbar` statis dengan header `Breadcrumb` dinamis per rute dan mempertahankan `SyncIndicator` serta `TimeTrackerWidget` di kanan header.
   - Menstandarkan halaman konten dengan pola `PageHeader`, `Card` netral (`tabular-nums`, tanpa gradien/glow), shadcn `ChartContainer`/`ChartTooltip` untuk grafik Recharts, dan `Table` shadcn (dengan `@tanstack/react-virtual` dipertahankan pada tabel besar).
5. **Kepatuhan Kontrak ADR Sebelumnya & Strategi Migrasi Bertahap**:
   - Seluruh 4 rute *full-screen* (`PresentationView`, `QuizView`, `MaterialReadView`, `MaterialEditView`) serta `DocumentEditor` dan `MermaidLightbox` ikut diselaraskan UI Chrome-nya ke `base-vega` tanpa mengubah kontrak perilaku ADR-0001 (offline Mermaid), ADR-0002 (`Content Zoom` pada `Content Viewport`), ADR-0003 (`Local Image Asset` & Backup v3), maupun ADR-0004 (Hybrid `Document Editor`).
   - Eksekusi dilakukan bertahap (Foundation → Primitives → App Shell → Feature Clusters → Full-Screen & Editor → Legacy Cleanup & `design.md` Rewrite) agar `npm run typecheck`, test, dan `npm run build` (`verify:bundle` & `test:offline`) tetap hijau di setiap tahap.

## Opsi yang Dipertimbangkan

- **Mempertahankan Material Symbols font subset bersama shadcn**: Ditolak karena `base-vega` menggunakan `lucide-react` secara native pada seluruh primitif (chevron, check, close, sidebar trigger); mencampur dua sistem ikon menghasilkan ketidakseragaman stroke/gaya dan mempertahankan beban font `294 KiB` serta pipeline subsetting kustom.
- **Memuat font Geist dari Google Fonts CDN**: Ditolak karena melanggar invarian 100% offline-first dan CSP (`font-src 'self' data:`).
- **Migrasi *big-bang* dalam satu perubahan besar**: Ditolak karena berisiko tinggi menimbulkan regresi UI/test, sulit di-review, dan bertentangan dengan Standard Ticket Workflow atomik di `AGENTS.md`.

## Konsekuensi

- Menghilangkan ketergantungan pada pipeline subset font Material Symbols (`icons:subset`) dan menghemat ~294 KiB aset precache, diimbangi oleh SVG *tree-shaken* `lucide-react` dan font variabel Geist lokal yang diverifikasi oleh `verify:bundle` dan `test:offline`.
- Selama tiket migrasi berlangsung (sebelum tiket penutup), kelas CSS warisan dan `icon.tsx` dipertahankan sementara sebagai jembatan kompatibilitas lalu dihapus tuntas pada tiket penutup.
- `design.md` akan ditulis ulang pada tiket penutup sebagai dokumen panduan desain baru yang otoritatif menggantikan spesifikasi `#6246ea` / `rounded-3xl`.
