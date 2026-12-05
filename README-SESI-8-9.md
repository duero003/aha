# TTS LALA - Sesi 8 dan 9 (PRD v2.0 bagian 15)

Sesi 8: POST /api/puzzle/:id/check, POST /api/puzzle/:id/hint, UI batas bantuan.
Sesi 9: POST /api/puzzle/:id/finish, POST /api/puzzle/:id/giveup, skor, halaman hasil.
Tambahan kecil: GET /api/puzzle/:id/result (dipakai halaman /selesai/[sessionId]).

## Cara pasang (folder ini = overlay, salin ke root proyekmu)
1. Salin app/, components/, hooks/, lib/, tests/ ke proyek. Tidak ada file lama yang ditimpa kecuali kamu punya nama yang sama
   (cek lib/session/*, lib/api/*, lib/scoring/score.ts, lib/time/wib.ts, lib/puzzle/engine.ts).
2. config/MERGE_game.ts: BUKAN untuk ditimpa. Gabungkan export-nya ke config/game.ts milikmu
   (MAX_HINTS_PER_PUZZLE, BASE_SCORE, SCORE, MIN_PLAUSIBLE_SECONDS, MINI_SCORED_PER_DAY, LEVEL_LABEL, RATE_LIMIT).
   Kalau Level / LEVELS sudah ada di proyekmu, hapus duplikatnya.
3. Install: npm i zod @supabase/supabase-js @supabase/ssr server-only  &&  npm i -D vitest
   Tambah di package.json: "test": "vitest run". Gabungkan vitest.config.ts kalau sudah punya (alias "@" ke root).
4. Env: NEXT_PUBLIC_SUPABASE_URL, NEXT_PUBLIC_SUPABASE_ANON_KEY, SUPABASE_SERVICE_ROLE_KEY (sudah ada di PRD bagian 3).
5. Jalankan di PowerShell: npx tsc --noEmit ; npm test ; npm run build ; lalu git commit.

## Asumsi (tulis ke DECISIONS.md kalau cocok)
Kode sesi 1-7 tidak ikut terlampir, jadi bentuk datanya saya tebak dari PRD. Semua tebakan terkumpul di satu tempat:
- puzzle_sessions.solution = { entries: [{ number, direction, row, col, word }] }
  direction boleh "across"/"down" atau "mendatar"/"menurun". Pembacaannya ada di lib/puzzle/engine.ts (readSolutionEntries).
  Kalau solution-mu bentuknya grid huruf, ubah HANYA fungsi itu.
- Kunci sel = "baris,kolom" 0-based, mis. "0,3". Nilai sel = { letter, pencil } atau string lama (dianggap tinta).
- puzzle_sessions.progress = { cells, revealed?, pausedSeconds? }.
  revealed = daftar sel terkunci akibat bantuan. pausedSeconds = total jeda yang dilaporkan klien.
  PENTING: route autosave (sesi 5) harus memanggil protectRevealed() dari lib/session/cells.ts
  supaya sel hasil bantuan tidak tertimpa. Kalau autosave belum mengirim pausedSeconds, waktu = waktu dinding
  (selisih started_at dan finished_at), penalti waktu dibatasi 60% base.
- Auth: lib/session/deps.ts memakai @supabase/ssr + service role langsung. Kalau kamu sudah punya helper dari sesi 2/11,
  cukup ubah 2 fungsi di file itu (getDeps, getActor).
- Next.js 15+ (params berupa Promise). Untuk Next 14 hapus "await" pada params dan ubah tipenya.
- Komponen memakai variabel CSS dari PRD bagian 4 (--primary, --surface, dst.), tanpa warna hitam murni.

## Keputusan perilaku
- Batas 3 bantuan dipakai bersama oleh Cek, Buka Huruf, Buka Kata. Bantuan ke-4 ditolak 409 HINT_LIMIT.
- Penolakan tidak memakai jatah: Cek tanpa huruf tinta, huruf di kotak hitam, bagian yang sudah terbuka.
- Cek hanya menerima sel dari klien dan membandingkan di server; balasan hanya daftar sel salah, tidak pernah huruf benar.
  Buka Huruf/Kata membalas hanya sel yang dibuka.
- Finish salah: 200 { correct:false, wrongCells, emptyCount }, tidak memakai bantuan dan tidak mengubah status.
- Finish benar: idempoten (dipanggil dua kali tidak menggandakan skor). Pensil dijadikan tinta.
- Waktu: dibatasi antara (waktu dinding - jeda terlapor) dan waktu dinding, minimal MIN_PLAUSIBLE_SECONDS per level.
  Angka MIN_PLAUSIBLE_SECONDS (mudah 60, sedang 90, sulit 120, mini7 10, mini9 20) adalah tebakan saya, silakan ubah.
- Harian: hanya percobaan selesai pertama per user yang diskor; percobaan berikutnya tampil skor tetapi tidak masuk leaderboard.
- Mini: 5 pertama per hari WIB masuk leaderboard; berikutnya tetap disimpan di scores (untuk statistik/streak)
  dengan counts_for_leaderboard=false dan tulisan "tidak masuk leaderboard".
- Tamu: skor dihitung dan ditampilkan, tidak disimpan. Tamu yang login setelah memulai tidak diklaim (user_id tetap null).
- Menyerah: status gave_up, tanpa skor, balasan berisi seluruh jawaban.
- Race: bantuan/finish memakai compare-and-swap pada updated_at (ulang sampai 4x) agar autosave bersamaan tidak membuat batas bantuan bocor.
- Peringkat di hasil: harian = peringkat hari ini, lainnya = peringkat mingguan. Dihitung di JS (cukup untuk ~20 user);
  ganti ke RPC saat leaderboard (sesi 12) selesai.
- Tombol "Bagikan" belum ada (sesi 17). Link "Puzzle Baru" memakai /?level=<level>, sesuaikan dengan Home milikmu.

## Cara pakai UI di play screen
<PuzzleActionBar
  sessionId initialHints maxHints={MAX_HINTS_PER_PUZZLE}
  getCells={() => cells}                  // state grid (tinta + pensil)
  getSelection={() => ({ row, col, word: { number, direction } })}
  getElapsedSeconds={() => elapsed}
  onWrongCells={(keys) => flash merah}
  onReveal={(cells) => tulis huruf & kunci sel}
  onGaveUp={(solution) => tampilkan semua jawaban} />
Halaman hasil: /selesai/[sessionId] (sudah jadi).

## Verifikasi yang sudah dijalankan
tsc --noEmit bersih, 37 tes lulus (skor, engine, service, WIB), next build lulus dengan route baru.
Tes yang ada di PRD bagian 14: bantuan ke-4 ditolak, finish benar/salah, idempotensi Daily, batas Mini ke-6.
Belum diuji: terhadap Supabase asli (SupabaseRepo ditulis tapi diuji lewat tipe dan build saja), dan di browser.
