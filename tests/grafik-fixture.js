/* Data uji untuk grafik "Gap Tugas Masuk vs Selesai" (naik-turun, gap positif & negatif).
   Node : const F = require("./grafik-fixture.js"); F.build(now)
   Browser (Console di mentor.html): tempel isi file ini, lalu  GrafikFixture.load()  dan muat ulang halaman.
   GrafikFixture.clear() menghapus data uji (id berawalan "fx-"). */
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory();
  else root.GrafikFixture = factory();
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  // Per pekan (offset 0 = pekan ini): jumlah tugas masuk & selesai tiap hari Sen..Min.
  // Selesai selalu mengambil tugas terlama yang masih terbuka (antrean FIFO), jadi rencana harus layak.
  const PLAN = {
    0:  { in: [3, 5, 2, 6, 4, 1, 2], done: [1, 2, 4, 3, 6, 2, 2] },
    "-1": { in: [4, 3, 6, 3, 5, 2, 1], done: [2, 4, 3, 5, 3, 3, 2] },
    "-2": { in: [2, 4, 3, 7, 2, 4, 3], done: [1, 3, 5, 4, 5, 3, 4] },
    "-3": { in: [5, 3, 4, 2, 6, 1, 2], done: [3, 4, 4, 3, 4, 3, 2] }
  };
  const MAPEL = ["Matematika Minat", "Matematika Wajib", "Fisika", "Kimia", "Biologi", "Penalaran Umum", "Bahasa Inggris"];
  const KES = ["Mudah", "Sedang", "Sulit"];
  const pad = n => String(n).padStart(2, "0");
  const wib = d => { const x = new Date(d.getTime() + 7 * 3600e3); return `${x.getUTCFullYear()}-${pad(x.getUTCMonth() + 1)}-${pad(x.getUTCDate())}`; };
  const addDays = (s, n) => { const [y, m, d] = s.split("-").map(Number); const x = new Date(Date.UTC(y, m - 1, d + n)); return `${x.getUTCFullYear()}-${pad(x.getUTCMonth() + 1)}-${pad(x.getUTCDate())}`; };
  const mondayOf = (s) => { const [y, m, d] = s.split("-").map(Number); const dow = (new Date(Date.UTC(y, m - 1, d)).getUTCDay() + 6) % 7; return addDays(s, -dow); };

  function build(now) {
    now = now || new Date();
    const today = wib(now), monday = mondayOf(today), tasks = [], queue = [];
    let seq = 0;
    Object.keys(PLAN).map(Number).sort((a, b) => a - b).forEach(off => {
      for (let i = 0; i < 7; i++) {
        const day = addDays(monday, off * 7 + i);
        if (day > today) continue;
        for (let k = 0; k < PLAN[off].in[i]; k++) {
          seq++;
          const t = { id: "fx-" + seq, studentId: "siswa", siswa: "Alfian K.", kelas: "XII", judul: "Tugas uji " + seq,
            mapel: MAPEL[seq % MAPEL.length], kes: KES[seq % KES.length], dl: addDays(day, 5), st: "baru", mentor: "d", createdAt: day };
          tasks.push(t); queue.push(t);
        }
        for (let k = 0; k < PLAN[off].done[i]; k++) {
          const t = queue.shift();
          if (!t) throw new Error(`Rencana tidak layak: tidak ada tugas terbuka pada ${day}`);
          t.st = "selesai"; t.completedAt = day; t.cat = "Selesai (data uji)";
        }
      }
    });
    return tasks;
  }
  function load() {
    const fx = build(new Date());
    return Store.update(s => { s.tasks = s.tasks.filter(t => !String(t.id).startsWith("fx-")).concat(fx); });
  }
  function clear() { return Store.update(s => { s.tasks = s.tasks.filter(t => !String(t.id).startsWith("fx-")); }); }
  return { PLAN, build, load, clear };
});
