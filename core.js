/* Logika murni bersama; dapat diuji dengan Node tanpa DOM. */
const Core = (() => {
  const TIMES = ["15:30", "16:30", "19:00", "20:15"];
  const MAPEL = ["Matematika Minat", "Matematika Wajib", "Fisika", "Kimia", "Biologi", "Penalaran Umum", "Bahasa Inggris"];
  const KES = { Mudah: 1, Sedang: 2, Sulit: 3 };
  const LOKASI = "Ruang Coaching Clinic Sang Juara School";
  const ROOMS = [
    "Ruang A - Coaching Clinic",
    "Ruang B - Diskusi",
    "Ruang C - Kelas Kecil"
  ];
  const MODES = ["offline", "online"];
  const M = [
    { id: "d", n: "Kak Dimas S.", u: "Matematika Minat", col: "#2326C9", ini: "DS" },
    { id: "s", n: "Kak Sarah N.", u: "Kimia", col: "#0F8B6D", ini: "SN" },
    { id: "f", n: "Kak Fajar R.", u: "Fisika", col: "#B45309", ini: "FR" }
  ];
  function date(now = new Date()) {
    const p = new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Jakarta", year: "numeric", month: "2-digit", day: "2-digit" }).formatToParts(now);
    const v = k => p.find(x => x.type === k).value;
    return `${v("year")}-${v("month")}-${v("day")}`;
  }
  const validDate = s => typeof s === "string" && /^\d{4}-\d{2}-\d{2}$/.test(s) && !isNaN(Date.parse(s)) && new Date(s).toISOString().slice(0, 10) === s;
  function add(n, from = date()) { const d = new Date(from + "T00:00:00Z"); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); }
  const dd = (s, from = date()) => Math.round((Date.parse(s) - Date.parse(from)) / 864e5);
  const fmt = (s, options = { day: "numeric", month: "short" }) => new Date(s + "T00:00:00+07:00").toLocaleDateString("id-ID", { ...options, timeZone: "Asia/Jakarta" });
  const dayLbl = s => dd(s) === 0 ? "Hari ini" : dd(s) === 1 ? "Besok" : fmt(s, { weekday: "long", day: "numeric", month: "short" });
  const when = t => new Date(`${t.slot.d}T${t.slot.t}:00+07:00`);
  function isValidZoomUrl(url) {
    if (!url) return false;
    try {
      const u = new URL(String(url).trim());
      return u.protocol === "https:" && /(^|\.)zoom\.us$/i.test(u.hostname);
    } catch {
      return false;
    }
  }
  /* Validasi mode sesi saat booking/ubah mode oleh siswa (link Zoom diisi mentor). */
  function studentSessionModeError(mode, room) {
    if (!MODES.includes(mode)) return "Pilih mode sesi (Offline atau Online).";
    if (mode === "offline" && !ROOMS.includes(room)) return "Pilih ruangan offline yang tersedia.";
    return "";
  }
  /* Validasi mode sesi lengkap (dipakai mentor saat menjadwalkan/mengatur link Zoom & validasi Store). */
  function sessionModeError(mode, room, zoomUrl, { requireZoom = true } = {}) {
    if (!MODES.includes(mode)) return "Pilih mode sesi (Offline atau Online).";
    if (mode === "offline") {
      if (!ROOMS.includes(room)) return "Pilih ruangan offline yang tersedia.";
      return "";
    }
    if (!zoomUrl || !String(zoomUrl).trim()) {
      return requireZoom ? "Masukkan tautan Zoom (https://...zoom.us/...) yang valid." : "";
    }
    if (!isValidZoomUrl(zoomUrl)) return "Masukkan tautan Zoom (https://...zoom.us/...) yang valid.";
    return "";
  }
  function normalizeSessionMode(task) {
    const sm = task?.sessionMode;
    if (sm && sm.mode === "online") {
      return {
        mode: "online",
        room: ROOMS.includes(sm?.room) ? sm.room : ROOMS[0],
        zoomUrl: String(sm.zoomUrl || "").trim()
      };
    }
    const room = ROOMS.includes(sm?.room) ? sm.room : ROOMS[0];
    return { mode: "offline", room, zoomUrl: String(sm?.zoomUrl || "").trim() };
  }
  function canSwitchMode(task, now = new Date()) {
    if (!task || task.st !== "jadwal" || !task.slot?.d || !task.slot?.t) return false;
    const startMs = when(task).getTime();
    const nowMs = now instanceof Date ? now.getTime() : new Date(now).getTime();
    return startMs - nowMs >= 24 * 60 * 60 * 1000;
  }
  function formatSessionMode(task) {
    const sm = normalizeSessionMode(task);
    if (sm.mode === "online") return sm.zoomUrl ? "Online · Zoom" : "Online · Menunggu Link Zoom";
    return `Offline · ${sm.room}`;
  }
  function scheduleError(state, task, mentor, d, h, now = new Date()) {
    if (!task || task.st === "selesai") return "Tugas tidak tersedia untuk dijadwalkan.";
    if (!M.some(m => m.id === mentor)) return "Mentor tidak valid.";
    if (!validDate(d) || !TIMES.includes(h)) return "Pilih tanggal dan jam sesi yang valid.";
    if (d < date(now) || new Date(`${d}T${h}:00+07:00`) <= now) return "Tanggal atau jam sesi sudah lewat.";
    if (!state.avail[mentor]?.[h]) return "Slot mentor sedang dinonaktifkan.";
    if (state.tasks.some(x => x.id !== task.id && x.st === "jadwal" && x.slot.d === d && x.slot.t === h && (x.mentor === mentor || x.studentId === task.studentId))) return "Jadwal bentrok dengan sesi mentor atau siswa lain.";
    return "";
  }
  function fileError(f) {
    if (!f) return "";
    if (f.size <= 0 || f.size > 10 * 1024 * 1024) return "Ukuran berkas harus 1 byte hingga 10 MB.";
    const ext = f.name.split(".").pop().toLowerCase();
    const types = { pdf: "application/pdf", jpg: "image/jpeg", jpeg: "image/jpeg", png: "image/png" };
    return !types[ext] || (f.type && f.type !== types[ext]) ? "Gunakan berkas PDF, JPG, atau PNG." : "";
  }
  function phone(s) {
    let n = String(s).replace(/[\s()+-]/g, "");
    if (n.startsWith("0")) n = "62" + n.slice(1);
    return /^62[1-9]\d{7,12}$/.test(n) ? n : "";
  }
  function weekly(tasks, offset = 0, now = new Date()) {
    const today = date(now), weekday = new Date(today).getUTCDay();
    const start = add(-((weekday + 6) % 7) + offset * 7, today), end = add(7, start);
    return tasks.filter(t => t.st === "selesai" && t.completedAt >= start && t.completedAt < end).length;
  }
  function weekStart(offset = 0, now = new Date()) {
    const today = date(now), weekday = new Date(today).getUTCDay();
    return add(-((weekday + 6) % 7) + offset * 7, today);
  }
  function dailyIncoming(tasks, offset = 0, now = new Date()) {
    const start = weekStart(offset, now), today = date(now);
    const days = Array.from({ length: 7 }, (_, i) => {
      const d = add(i, start), future = d > today;
      return { d, future, n: future ? null : tasks.filter(t => t.createdAt === d).length };
    });
    const past = days.filter(x => !x.future), total = past.reduce((a, x) => a + x.n, 0), max = past.reduce((a, x) => Math.max(a, x.n), 0);
    return { start, end: add(6, start), days, total, max, avg: past.length ? total / past.length : 0, peak: max > 0 ? past.find(x => x.n === max).d : null };
  }
  /* Gap per hari pada pekan terpilih (Senin–Minggu):
     incoming = jumlah tugas masuk (createdAt === d)
     completed = jumlah tugas selesai (st === "selesai" && completedAt === d)
     gap = incoming - completed (positif = backlog/belum tuntas di hari itu; negatif = penyelesaian melebihi masuk) */
  function dailyGap(tasks, offset = 0, now = new Date()) {
    const start = weekStart(offset, now), today = date(now);
    const doneTasks = tasks.filter(t => t.st === "selesai" && validDate(t.completedAt));
    const days = Array.from({ length: 7 }, (_, i) => {
      const d = add(i, start);
      const future = d > today;
      if (future) {
        return { d, future: true, incoming: null, completed: null, gap: null, absGap: 0 };
      }
      const incoming = tasks.filter(t => t.createdAt === d).length;
      const completed = doneTasks.filter(t => t.completedAt === d).length;
      const gap = incoming - completed;
      return { d, future: false, incoming, completed, gap, absGap: Math.abs(gap) };
    });
    const past = days.filter(x => !x.future);
    const totalIncoming = past.reduce((a, x) => a + x.incoming, 0);
    const totalCompleted = past.reduce((a, x) => a + x.completed, 0);
    const totalGap = totalIncoming - totalCompleted;
    const maxVal = past.reduce((a, x) => Math.max(a, x.incoming, x.completed), 0);
    const maxAbsGap = past.reduce((a, x) => Math.max(a, x.absGap), 0);
    const widestDay = past.length
      ? past.reduce((best, cur) => (cur.absGap > best.absGap ? cur : best), past[0])
      : null;
    return {
      start,
      end: add(6, start),
      days,
      totalIncoming,
      totalCompleted,
      totalGap,
      maxVal,
      maxAbsGap,
      widestDay: widestDay && widestDay.absGap > 0 ? widestDay : null
    };
  }
  /* Segmen band gap antar dua hari berurutan, dalam indeks hari (boleh pecahan).
     Jika garis "masuk" dan "selesai" berpotongan di antara dua hari, segmen dipecah tepat di titik potong
     supaya warna band benar: sign +1 = backlog (masuk > selesai), -1 = selesai lebih banyak, 0 = seimbang. */
  function gapSegments(days) {
    const past = days.filter(x => !x.future), out = [];
    const lerp = (p, q, t) => p + (q - p) * t;
    for (let i = 0; i < past.length - 1; i++) {
      const a = past[i], b = past[i + 1], da = a.gap, db = b.gap;
      const seg = (x0, x1, in0, in1, co0, co1, sign) => out.push({ x0, x1, in0, in1, co0, co1, sign });
      if (da * db < 0) {
        const t = da / (da - db), xc = i + t, vc = lerp(a.incoming, b.incoming, t);
        seg(i, xc, a.incoming, vc, a.completed, vc, Math.sign(da));
        seg(xc, i + 1, vc, b.incoming, vc, b.completed, Math.sign(db));
      } else {
        seg(i, i + 1, a.incoming, b.incoming, a.completed, b.completed, Math.sign(da || db));
      }
    }
    return out;
  }
  function ratingStats(tasks, mentor) {
    const done = tasks.filter(t => t.st === "selesai" && t.mentor === mentor);
    const rated = done.filter(t => t.rating);
    const sum = rated.reduce((a, t) => a + t.rating.stars, 0);
    return { sudah: rated.length, belum: done.length - rated.length, total: done.length, avg: rated.length ? sum / rated.length : 0 };
  }
  function monthCount(tasks, now = new Date()) {
    const ym = date(now).slice(0, 7);
    return tasks.filter(t => (t.st === "jadwal" && t.slot.d.startsWith(ym)) || (t.st === "selesai" && t.completedAt.startsWith(ym))).length;
  }
  function monthGrid(ym) {
    const [y, m] = ym.split("-").map(Number), first = ym + "-01";
    const lead = (new Date(first + "T00:00:00Z").getUTCDay() + 6) % 7;
    const days = new Date(Date.UTC(y, m, 0)).getUTCDate();
    return Array.from({ length: Math.ceil((lead + days) / 7) * 7 }, (_, i) => { const d = add(i - lead, first); return { d, in: d.startsWith(ym) }; });
  }
  const addMonth = (ym, n) => { const [y, m] = ym.split("-").map(Number); return new Date(Date.UTC(y, m - 1 + n, 1)).toISOString().slice(0, 7); };
  return { TIMES, MAPEL, KES, LOKASI, ROOMS, MODES, M, date, validDate, add, dd, fmt, dayLbl, when, isValidZoomUrl, studentSessionModeError, sessionModeError, normalizeSessionMode, canSwitchMode, formatSessionMode, scheduleError, fileError, phone, weekly, weekStart, dailyIncoming, dailyGap, gapSegments, ratingStats, monthCount, monthGrid, addMonth };
})();
if (typeof module !== "undefined") module.exports = Core;