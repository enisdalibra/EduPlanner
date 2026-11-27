# ADR-0004: Hybrid Document Editor (WYSIWYG Visual + Markdown Source Mode)

- **Status:** Accepted
- **Tanggal:** 2026-11-28

## Konteks

EduPlanner menyimpan seluruh catatan ajar (`materi`, `guru`, `evaluasi`) sebagai string Markdown di IndexedDB (`db.notes`). Fitur downstream utama—pemecah slide presentasi (`## `), parser kuis interaktif (`* ... [*]`), `MarkdownRenderer` (GFM, KaTeX, Mermaid), sintaks float gambar (`![kiri|40%|alt](url)`), dan `Asset Reference` (`asset://<uuid>`)—seluruhnya bergantung pada format Markdown tersebut.

Namun, pengalaman menulis saat ini hanya berupa `<textarea>` mentah `font-mono` tanpa bilah format maupun pintasan gaya teks, sehingga menyulitkan guru non-teknis yang terbiasa dengan Google Documents atau Notion.

## Keputusan

Kita membangun satu komponen **Document Editor** bersama untuk seluruh permukaan catatan Markdown (Materi Ajar, Jurnal Kelas, dan Evaluasi / Kuis) dengan arsitektur **Hybrid WYSIWYG ↔ Markdown**:

1. **Penyimpanan Tetap 100% Markdown Murni**: `Note.content` di IndexedDB tetap berupa string Markdown tanpa menyisipkan HTML mentah, sehingga sepenuhnya patuh CSP, aman dari XSS, dan kompatibel penuh dengan Presentasi, Kuis, `MarkdownRenderer`, serta Backup.
2. **Engine WYSIWYG Teruji & Lazy-Loaded**: Visual Mode dibangun di atas library editor teruji (seperti TipTap / ProseMirror) yang dimuat secara *lazy-load* agar tidak membebani *initial JS bundle budget* (`750 KiB`) dan tetap termasuk dalam *offline precache* PWA (`8.5 MiB`).
3. **Tiga Mode Ringkas (`Visual` | `Markdown` | `Pratinjau`)**:
   - **Visual Mode** (default): Pengalaman ketik WYSIWYG dengan **Formatting Toolbar** satu baris yang *sticky* & responsif (menu overflow `...` di layar sempit), pintasan keyboard standar (`Ctrl+B`, `Ctrl+I`, `Ctrl+K`, `Ctrl+Z`, dll.), serta aturan ketik cepat ala Notion (`## `, `- `, `1. `).
   - **Markdown Source Mode**: Jalur alternatif untuk menyunting Markdown mentah secara langsung.
   - **Pratinjau**: Tetap tersedia untuk memverifikasi hasil render akhir `MarkdownRenderer` (termasuk KaTeX, Mermaid, dan layout float gambar kiri/kanan).
4. **Cakupan Alat Formatting yang Aman untuk Markdown**: Mendukung Undo/Redo, Paragraf & Heading 1–3, Bold, Italic, Strikethrough, Inline Code, Link, Bullet List, Ordered List, Task List, Blockquote, Code Block, Horizontal Rule, serta menu Sisipkan (`+`) untuk Tabel, KaTeX, Mermaid, Gambar, dan Template Kuis (pada Materi & Evaluasi). Fitur bergantung-HTML (jenis/ukuran font, warna teks, perataan teks, underline) secara sadar tidak disertakan.
5. **Perlindungan Round-Trip Sintaks EduPlanner**: Serializer Markdown pada Document Editor wajib menjaga sintaks khusus EduPlanner (`[*]`, `$...$`, `$$...$$`, ```` ```mermaid ````, `![kiri|...](...)`, `![[...|...]]`, dan `asset://<uuid>`) agar tidak ter-escape atau rusak saat dokumen dibuka dan disimpan ulang di Visual Mode.
6. **Wadah Antarmuka Tetap Sesuai Konteks**: Materi Ajar tetap menggunakan halaman penuh (*full-screen*), sedangkan Jurnal Kelas dan Evaluasi / Kuis tetap menggunakan Dialog/Modal yang lega agar alur kerja dari Detail Kelas tidak terputus.

## Opsi yang Dipertimbangkan

- **Enhanced Markdown Textarea (tanpa WYSIWYG)**: Ditolak karena tetap memaksa guru melihat simbol Markdown mentah (`**`, `##`, `*`) dan tidak memberikan pengalaman visual ala Google Docs / Notion.
- **WYSIWYG Murni Tanpa Mode Sumber Markdown**: Ditolak karena menutup jalur aman (*escape hatch*) untuk sintaks lanjutan seperti diagram Mermaid kompleks, rumus KaTeX panjang, atau *copy-paste* Markdown.
- **Menyimpan HTML / JSON ProseMirror di IndexedDB**: Ditolak karena memutus kompatibilitas dengan parser presentasi, parser kuis, `MarkdownRenderer` yang memblokir HTML mentah, dan format backup catatan yang sudah ada.
- **Membangun `contentEditable` dari nol**: Ditolak karena sangat rawan bug lintas-browser pada undo/redo, list bersarang, tabel, dan *paste* dari Word/Google Docs.

## Konsekuensi

- Menambah dependensi library editor WYSIWYG pada *lazy chunk*; `verify:bundle` dan `test:offline` wajib tetap menjadi gerbang verifikasi pada setiap perubahan.
- Diperlukan pengujian *round-trip* khusus (Markdown → Visual Mode → Markdown) untuk memastikan tidak ada regresi pada kuis `[*]`, KaTeX, Mermaid, maupun sintaks gambar EduPlanner.
- Perubahan tata letak atau toolbar pada Document Editor langsung konsisten di ketiga fitur (Materi, Jurnal, Evaluasi) karena berbagi satu komponen terpadu.
