const { test, beforeEach } = require('node:test');
const assert = require('node:assert/strict');
global.Core = require('../core.js');
const Store = require('../store.js');
const SJ = require('../auth.js');
function storage() {
  const map = new Map();
  return { getItem: k => map.get(k) ?? null, setItem: (k, v) => map.set(k, v), removeItem: k => map.delete(k) };
}
beforeEach(() => { global.localStorage = storage(); global.sessionStorage = storage(); });
test('Tanggal WIB tetap benar saat UTC masih hari sebelumnya', () => {
  assert.equal(Core.date(new Date('2026-11-16T18:00Z')), '2026-11-17');
  assert.equal(Core.add(1, '2024-02-28'), '2024-02-29');
  assert.equal(Core.validDate('2026-02-30'), false);
  assert.equal(Core.validDate('2026-2-03'), false);
});
test('Jadwal lampau, jam tidak dikenal, slot nonaktif dan konflik siswa/mentor ditolak', () => {
  const s = Store.seed(), t = s.tasks[0], now = new Date('2026-11-17T12:00Z');
  assert.match(Core.scheduleError(s, t, 'd', '2026-11-17', '15:30', now), /lewat/);
  assert.match(Core.scheduleError(s, t, 'd', '2026-11-18', '17:00', now), /valid/);
  s.avail.d['15:30'] = false;
  assert.match(Core.scheduleError(s, t, 'd', '2026-11-18', '15:30', now), /nonaktif/);
  const other = s.tasks[1]; other.slot = { d: '2026-11-18', t: '16:30' };
  assert.match(Core.scheduleError(s, t, 's', '2026-11-18', '16:30', now), /bentrok/);
  other.studentId = 'other';
  assert.match(Core.scheduleError(s, t, 'd', '2026-11-18', '16:30', now), /bentrok/);
  assert.equal(Core.scheduleError(s, t, 's', '2026-11-18', '16:30', now), '');
});
test('Ukuran/tipe lampiran dan nomor WhatsApp divalidasi', () => {
  assert.equal(Core.fileError({ name: 'soal.pdf', type: 'application/pdf', size: 10 * 1024 * 1024 }), '');
  assert.ok(Core.fileError({ name: 'x.pdf', type: 'application/pdf', size: 10 * 1024 * 1024 + 1 }));
  assert.ok(Core.fileError({ name: 'x.png', type: 'text/html', size: 20 }));
  assert.ok(Core.fileError({ name: 'x.html', type: 'text/html', size: 20 }));
  assert.equal(Core.phone('0812 3456 7890'), '6281234567890');
  assert.equal(Core.phone('abc'), '');
});
test('Statistik dibatasi Senin–Minggu dan tanggal selesai, bukan tanggal sesi', () => {
  const tasks = ['2026-11-16', '2026-11-22', '2026-11-15', '2026-11-23'].map(completedAt => ({ st: 'selesai', completedAt }));
  assert.equal(Core.weekly(tasks, 0, new Date('2026-11-17T00:00Z')), 2);
  assert.equal(Core.weekly(tasks, -1, new Date('2026-11-17T00:00Z')), 1);
});
test('Store diinisialisasi sekali dan perubahan bertahan setelah load ulang', async () => {
  const s = Store.load();
  await Store.create({ studentId: 'siswa', siswa: 'Alfian K.', kelas: 'XII', judul: 'Baru', mapel: 'Fisika', kes: 'Sulit', dl: Core.add(2) });
  const next = Store.load(); assert.equal(next.tasks.length, s.tasks.length + 1);
  assert.equal(next.tasks[0].judul, 'Baru');
  await assert.rejects(Store.create({ judul: 'Lampau', dl: Core.add(-1) }), /Deadline/);
});
test('Penyelesaian wajib catatan, memakai hari ini; reset membersihkan slot', async () => {
  const t = Store.load().tasks[1];
  await assert.rejects(Store.manage(t.id, { st: 'selesai', cat: '' }), /wajib/);
  await Store.manage(t.id, { st: 'selesai', cat: 'Pembahasan', mentor: 'd' });
  assert.equal(Store.load().tasks[1].completedAt, Core.date());
  await Store.manage(t.id, { st: 'baru' });
  const reset = Store.load().tasks[1]; assert.equal(reset.slot, undefined); assert.equal(reset.completedAt, undefined);
});
test('Revalidasi booking dan revision mencegah perubahan basi', async () => {
  const s = Store.load(), t = s.tasks[0];
  await Store.update(x => { x.avail.d['15:30'] = false; });
  await assert.rejects(Store.manage(t.id, { st: 'jadwal', mentor: 'd', slot: { d: Core.add(2), t: '15:30' } }), /nonaktif/);
  await assert.rejects(Store.manage(t.id, { st: 'baru' }, s.revision), /berubah/);
});
test('Data rusak tidak ditimpa dan quota error dilaporkan', async () => {
  localStorage.setItem(Store.KEY, '{broken');
  assert.throws(() => Store.load(), /data lokal/); assert.equal(localStorage.getItem(Store.KEY), '{broken');
  localStorage.removeItem(Store.KEY); Store.load();
  localStorage.setItem = () => { throw Error('quota'); };
  await assert.rejects(Store.update(s => { s.tasks = []; }), /gagal disimpan/);
});
test('Sesi dibangun ulang dari role whitelist, bukan home dari storage', () => {
  localStorage.setItem('sj-session', JSON.stringify({ role: 'siswa', home: 'https://evil.test' }));
  assert.equal(SJ.get().home, 'index.html');
  localStorage.setItem('sj-session', JSON.stringify({ role: '__proto__' })); assert.equal(SJ.get(), null);
  assert.equal(SJ.login('siswa', ' Siswa@sangjuara.id ', 'siswa123', false).id, 'siswa');
  assert.equal(localStorage.getItem('sj-session'), null);
  assert.equal(SJ.login('mentor', 'mentor@sangjuara.id', 'wrong', true), null);
});

/* ---------- Grafik gap tugas masuk vs selesai ---------- */
const Fixture = require('./grafik-fixture.js');
const SUN = new Date('2026-12-13T05:00Z');            // Minggu; pekan ini = 7–13 Des 2026
const dg = (tasks, off = 0, now = SUN) => Core.dailyGap(tasks, off, now);
const series = (g, k) => g.days.map(x => x[k]);

test('Grafik: jumlah masuk, selesai, dan gap per hari sesuai data uji', () => {
  const g = dg(Fixture.build(SUN));
  assert.equal(g.start, '2026-12-07');
  assert.equal(g.end, '2026-12-13');
  assert.deepEqual(series(g, 'incoming'), [3, 5, 2, 6, 4, 1, 2]);
  assert.deepEqual(series(g, 'completed'), [1, 2, 4, 3, 6, 2, 2]);
  assert.deepEqual(series(g, 'gap'), [2, 3, -2, 3, -2, -1, 0]);
  assert.equal(g.totalIncoming, 23);
  assert.equal(g.totalCompleted, 20);
  assert.equal(g.totalGap, 3);
});
test('Grafik: garis naik-turun dan gap bergantian positif/negatif', () => {
  const g = dg(Fixture.build(SUN)), inc = series(g, 'incoming');
  const diffs = inc.slice(1).map((v, i) => v - inc[i]);
  assert.ok(diffs.filter(d => d > 0).length >= 2, 'harus ada >= 2 kenaikan');
  assert.ok(diffs.filter(d => d < 0).length >= 2, 'harus ada >= 2 penurunan');
  assert.ok(series(g, 'gap').some(x => x > 0) && series(g, 'gap').some(x => x < 0));
  assert.ok(new Set(inc).size >= 5, 'nilai harian cukup beragam');
});
test('Grafik: pekan-pekan sebelumnya juga bervariasi dan mulai Senin', () => {
  const tasks = Fixture.build(SUN);
  [[-1, '2026-11-30'], [-2, '2026-11-23'], [-3, '2026-11-16']].forEach(([off, start]) => {
    const g = dg(tasks, off);
    assert.equal(g.start, start);
    assert.ok(new Set(series(g, 'incoming')).size >= 4);
    assert.ok(g.days.every(x => !x.future));
  });
  assert.deepEqual(series(dg(tasks, -1), 'incoming'), [4, 3, 6, 3, 5, 2, 1]);
});
test('Grafik: pekan berjalan hanya sampai hari ini, hari berikutnya kosong (future)', () => {
  const wed = new Date('2026-12-09T05:00Z'), g = dg(Fixture.build(wed), 0, wed);
  assert.deepEqual(g.days.map(x => x.future), [false, false, false, true, true, true, true]);
  assert.deepEqual(series(g, 'incoming').slice(0, 3), [3, 5, 2]);
  assert.equal(g.totalIncoming, 10);
});
test('Grafik: selesai dihitung pada tanggal selesai (completedAt), bukan tanggal masuk', () => {
  const base = { studentId: 's', siswa: 'A', kelas: 'X', judul: 'j', mapel: 'Matematika', kes: 'Sedang', dl: '2026-12-20', mentor: 'd' };
  const g = dg([{ ...base, id: 1, st: 'selesai', createdAt: '2026-12-07', completedAt: '2026-12-10', cat: 'ok' }]);
  assert.equal(g.days[0].incoming, 1); assert.equal(g.days[0].completed, 0);
  assert.equal(g.days[3].incoming, 0); assert.equal(g.days[3].completed, 1);
});
test('Grafik: tugas tanpa createdAt / completedAt tidak valid tidak dihitung', () => {
  const base = { studentId: 's', siswa: 'A', kelas: 'X', judul: 'j', mapel: 'Matematika', kes: 'Sedang', dl: '2026-12-20', mentor: 'd' };
  const g = dg([
    { ...base, id: 1, st: 'baru' },
    { ...base, id: 2, st: 'selesai', createdAt: '2026-12-08', completedAt: 'bukan-tanggal', cat: 'x' },
    { ...base, id: 3, st: 'baru', createdAt: '2026-12-08' }
  ]);
  assert.equal(g.totalIncoming, 2);
  assert.equal(g.totalCompleted, 0);
});
test('Grafik: hari dengan gap terbesar dipilih dengan benar', () => {
  const g = dg(Fixture.build(SUN));
  assert.ok(Math.abs(g.widestDay.gap) === 3);
  assert.equal(g.maxAbsGap, 3);
  assert.equal(g.maxVal, 6);
});
test('Grafik: gapSegments memecah band di titik potong garis dengan tanda berlawanan', () => {
  const day = (i, incoming, completed) => ({ d: 'd' + i, future: false, incoming, completed, gap: incoming - completed });
  const seg = Core.gapSegments([day(0, 4, 2), day(1, 2, 4), day(2, 3, 3)]);
  assert.equal(seg.length, 3);
  assert.deepEqual([seg[0].sign, seg[1].sign, seg[2].sign], [1, -1, -1]);
  assert.equal(seg[0].x1, 0.5); assert.equal(seg[1].x0, 0.5);
  assert.equal(seg[0].in1, seg[0].co1);                    // titik potong: kedua garis bertemu
  assert.deepEqual(Core.gapSegments([day(0, 1, 1)]), []);
});
test('Grafik: data uji lolos Store.validate dan antrean tidak pernah negatif', () => {
  const tasks = Fixture.build(SUN);
  tasks.forEach(t => assert.doesNotThrow(() => Store.validate({ ...Store.seed(), tasks: [t] }), t.id));
  assert.equal(new Set(tasks.map(t => t.id)).size, tasks.length);
  const total = Object.values(Fixture.PLAN).reduce((a, p) => a + p.in.reduce((x, y) => x + y, 0) - p.done.reduce((x, y) => x + y, 0), 0);
  assert.equal(tasks.filter(t => t.st === 'baru').length, total);
});
