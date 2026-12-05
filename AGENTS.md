# AGENTS.md — EduPlanner

Panduan kerja agen untuk **EduPlanner** (PWA ruang kerja guru *offline-first* berbasis React, Vite, dan Dexie/IndexedDB tanpa server backend).

## Context Pointers

- **[GLOSSARY.md](./GLOSSARY.md)** — Baca sebelum menamai simbol, UI copy, atau menulis spesifikasi/tiket; gunakan istilah kanonik dan hindari sinonim terlarang.
- **[docs/adr/](./docs/adr/)** — Baca ADR terkait sebelum mengubah arsitektur rendering offline (`0001`), Content Zoom (`0002`), Local Image Asset & Backup v3 (`0003`), Hybrid Document Editor (`0004`), atau Shadcn `base-vega` Offline-First Design System (`0005`).
- **[design.md](./design.md)** — Baca sebelum membuat atau mengubah komponen UI/layout.

## Project Invariants

- **100% offline-first & patuh CSP**: Fitur inti berjalan tanpa internet; seluruh aset produksi harus lolos `npm run build` (termasuk `verify:bundle` untuk *bundle budget* dan `test:offline` untuk precache Workbox).
- **Verifikasi sebelum commit**: Jalankan `npm run typecheck` dan test terkait (`npx vitest run <path>`), serta `npm run build` bila mengubah dependensi, CSP, PWA, atau struktur bundle.

## Issue Tracker (Linear)

- **Tracker:** Linear via MCP `linear_linear`
- **Team:** `Enisda` (`ENI`)
- **Project:** `EduPlanner` (`P-ENI-3`)
- **Triage Label:** `ready-for-agent`
- **Active Milestone:** `Shadcn UI Redesign (base-vega)` (`4234799b-0d74-489b-b032-640a242b43e3`)

Saat memulai sesi baru tanpa nomor tiket eksplisit, pilih tiket paling atas berstatus `Backlog` / `Todo` yang seluruh `Blocked by`-nya sudah `Done` (ditandai `*(next)*`), lalu sinkronkan detailnya dari Linear via `get_issue`.

### Active Milestone Queue — Shadcn UI Redesign (base-vega)

| Issue | Title | Status | Blocked by |
| --- | --- | --- | --- |
| `ENI-179` | Design System Foundation: Preset b1Z5baiEa (base-vega), Local Geist Font, & PWA Theme Sync | Done | — |
| `ENI-180` | Rebuild Core UI Primitives (base-vega) & Shared PageHeader | Done | `ENI-179` |
| `ENI-181` | App Shell Overhaul: Shadcn Sidebar (inset), Dynamic Breadcrumb Header, & Global Widgets | Todo *(next)* | `ENI-180` |
| `ENI-182` | Redesign Dashboard, Calendar, & Teaching Logs (ChartContainer & Neutral KPI) | Todo | `ENI-181` |
| `ENI-183` | Redesign Academic Core: Classes, Subjects, & Students | Todo | `ENI-181` |
| `ENI-184` | Redesign Assessment Flows: Attendance & Gradebook | Todo | `ENI-181` |
| `ENI-185` | Redesign Notes Hubs, Profile, Settings, & About | Todo | `ENI-181` |
| `ENI-186` | Redesign Full-Screen Views, Hybrid Document Editor, & Mermaid Surfaces | Todo | `ENI-180`, `ENI-185` |
| `ENI-187` | Retire Material Symbols, Purge Legacy CSS Debt, & Rewrite design.md | Todo | `ENI-182`, `ENI-183`, `ENI-184`, `ENI-185`, `ENI-186` |

## Standard Ticket Workflow

Jalankan alur berikut secara berurutan untuk setiap tiket `<ISSUE_ID>`:

1. **Implementasi `<ISSUE_ID>`**
   - Ambil spesifikasi lengkap tiket dari Linear (`get_issue`), ubah status di Linear ke `In Progress`, lalu implementasikan beserta test hingga seluruh acceptance criteria terpenuhi dan verifikasi (`typecheck`, test, dan `build` bila relevan) hijau.
2. **Commit Implementasi (`/conventional-commit`)**
   - Buat commit atomik berformat Conventional Commit untuk implementasi `<ISSUE_ID>`.
3. **Code Review (`/code-review`)**
   - Lakukan review terhadap commit implementasi `<ISSUE_ID>` pada sumbu Standards & Spec.
4. **Perbaikan Temuan Review**
   - Perbaiki seluruh temuan yang diperlukan dari hasil code review dan pastikan seluruh test serta `typecheck` kembali hijau.
5. **Commit Perbaikan & Sinkronisasi Tracker (`/conventional-commit`)**
   - Buat commit untuk perbaikan hasil code review.
   - Perbarui status `<ISSUE_ID>` menjadi `Done` pada **tabel Active Milestone Queue di `AGENTS.md`** (geser penanda `*(next)*` ke tiket frontier berikutnya) dan perbarui status tiket di **Linear** (`save_issue`) ke `Done`.
