/* Panel mentor demo; tugas baru dapat dipilih mentor, sesi hanya milik mentor aktif. */
(() => {
const S = SJ.require("mentor"); if (!S) return;
const { TIMES, LOKASI, ROOMS, KES, add, dd, fmt, dayLbl, when, normalizeSessionMode, formatSessionMode } = Core;
const ini = n => n.split(" ").map(w => w[0]).slice(0, 2).join("").toUpperCase();
let state, tasks = [], avail = {}, editing = null;
let f = { q: "", mapel: "Semua", kes: "Semua", st: "aktif", so: "p" };
let ym = Core.date().slice(0, 7), selDay = Core.date();
const stars = n => "★".repeat(n) + "☆".repeat(5 - n);
const tile = (v, l, c) => `<div class="rounded-2xl p-4 text-center ${c}"><b class="block text-[28px] font-extrabold leading-tight">${v}</b><span class="text-[13px] opacity-80">${l}</span></div>`;

/* ---------- Prioritas = urgensi deadline x2 + kesulitan x2 (skor 4 - 16) ---------- */
const urg = t => { const d = dd(t.dl); return d <= 0 ? 5 : d <= 1 ? 4 : d <= 3 ? 3 : d <= 7 ? 2 : 1; };
const score = t => urg(t) * 2 + KES[t.kes] * 2;
const level = t => score(t) >= 12 ? "Tinggi" : score(t) >= 8 ? "Sedang" : "Rendah";
const kcls = k => k === "Sulit" ? "tag-r" : k === "Sedang" ? "tag-y" : "!bg-okbg !text-okt";

/* ---------- Umum ---------- */
function show(t) {
  const toQueue = t === "antrean";
  if (toQueue) t = "beranda";
  document.querySelectorAll(".tab").forEach(b => b.setAttribute("aria-selected", b.dataset.t === t));
  ["beranda", "jadwal", "riwayat"].forEach(x => $("#p-" + x).hidden = x !== t);
  if (toQueue) $("#antrean").scrollIntoView({ behavior: "smooth", block: "start" });
  if (t === "riwayat" && state) chart();
}
document.querySelectorAll(".tab").forEach(b => b.onclick = () => show(b.dataset.t));
document.querySelectorAll("[data-go]").forEach(b => b.onclick = () => show(b.dataset.go));
$("#homeBtn").onclick = e => { e.preventDefault(); show("beranda"); window.scrollTo({ top: 0, behavior: "smooth" }); };
$("#logout").onclick = async () => {
  const yes = await UI.confirm({ title: "Keluar dari akun?", text: "Kamu akan kembali ke halaman masuk.", icon: "out", tone: "danger", ok: "Ya, keluar", cancel: "Batal" });
  if (yes) try { SJ.logout(); } catch (e) { toast(e.message); }
};
function notifItems() {
  const l = [], rel = t => dd(t.dl) < 0 ? "lewat " + -dd(t.dl) + " hari" : dd(t.dl) === 0 ? "deadline hari ini" : dd(t.dl) === 1 ? "deadline besok" : "deadline " + fmt(t.dl);
  tasks.filter(t => t.st === "baru" && level(t) === "Tinggi").forEach(t => l.push({ id: "u" + t.id, icon: "al", tone: "danger", title: "Tugas mendesak", text: t.siswa + " · " + t.judul + " (" + rel(t) + ")", time: "Prioritas tinggi", go: "antrean" }));
  tasks.filter(t => t.st === "jadwal" && dd(t.slot.d) >= 0 && dd(t.slot.d) <= 1).sort((a, b) => when(a) - when(b)).forEach(t => {
    const sm = normalizeSessionMode(t);
    const modeTxt = formatSessionMode(t) + (sm.mode === "online" && !sm.zoomUrl ? " · perlu isi link Zoom" : "");
    l.push({ id: "j" + t.id + t.slot.d + t.slot.t + modeTxt, icon: "pin", tone: "brand", title: "Sesi " + dayLbl(t.slot.d).toLowerCase() + " pukul " + t.slot.t.replace(":", "."), text: `${t.siswa} · ${t.judul} · ${modeTxt}`, time: dayLbl(t.slot.d), go: "jadwal" });
  });
  return l;
}
UI.initNotif({ btn: "#bell", items: notifItems, onPick: it => show(it.go) });
$("#notifOpen").onclick = () => $("#bell").click();
$("#me").textContent = S.ini;

/* ---------- Beranda: hero ---------- */
function hero() {
  const baru = tasks.filter(t => t.st === "baru"), urgent = baru.filter(t => level(t) === "Tinggi").length;
  const menunggu = tasks.filter(t => t.st !== "selesai").length;
  const hari = tasks.filter(t => t.st === "jadwal" && t.slot.d === add(0)).sort((a, b) => when(a) - when(b));
  const tuntas = Core.weekly(tasks);
  $("#hello").textContent = "Halo, " + S.name + "!";
  $("#helloSub").textContent = menunggu ? `Ada ${menunggu} tugas menunggu. Yang paling mendesak sudah diurutkan di bagian atas antrean.` : "Semua tugas sudah ditangani. Kerja bagus!";
  const box = (i, big, sm, r) => `<div class="stat"><span class="w-[42px] h-[42px] rounded-xl bg-white/15 grid place-items-center shrink-0">${ic(i, 20)}</span><div class="flex-1 min-w-0"><b class="block text-[22px] font-extrabold">${big}</b><span class="text-[13px] opacity-90">${sm}</span></div><em class="not-italic text-[11.5px] font-bold opacity-80">${r}</em></div>`;
  $("#stats").innerHTML =
    box("clip", baru.length + " Perlu ditangani", "Menunggu penjadwalan sesi", urgent ? urgent + " MENDESAK" : "AMAN") +
    box("pin", hari.length + " Sesi hari ini", hari.length ? "Sesi berikutnya pukul " + hari[0].slot.t.replace(":", ".") + " WIB (" + formatSessionMode(hari[0]) + ")" : "Tidak ada sesi hari ini", "HARI INI") +
    box("clock", Core.monthCount(tasks) + " Sesi bulan ini", fmt(Core.date(), { month: "long", year: "numeric" }), "BULAN INI") +
    box("ok", tuntas + " Tuntas", "Tugas selesai pekan ini", "PEKAN INI");
}

/* ---------- Beranda: AKP (rating) + ketersediaan + notifikasi ---------- */
function akp() {
  const r = Core.ratingStats(tasks, S.id);
  $("#akp").innerHTML =
    tile(r.sudah, "Sudah terisi", "bg-okbg text-okt") +
    tile(r.belum, "Belum terisi", "bg-warnbg text-warnt") +
    tile(r.total, "Total AKP", "bg-tagb text-brand") +
    tile(`<span class="text-[22px]" aria-hidden="true">★</span> ${r.avg.toFixed(2)}`, "Rata-rata rating", "bg-soft text-ink");
}
function beranda() {
  akp();
  const on = TIMES.filter(t => avail[t]).length;
  $("#availSum").innerHTML = tile(on, "Slot aktif", "bg-okbg text-okt") + tile(TIMES.length - on, "Slot ditutup", "bg-warnbg text-warnt") + tile(TIMES.length, "Total slot", "bg-tagb text-brand");
  const n = notifItems().length;
  $("#notifSub").textContent = n ? `Ada ${n} pengingat yang perlu kamu lihat.` : "Belum ada notifikasi baru untuk Anda.";
}

/* ---------- Antrean tugas ---------- */
function dlPill(t) {
  const d = dd(t.dl);
  if (d < 0) return `<span class="tag tag-r">${ic("al", 12)} Lewat ${-d} hari</span>`;
  return `<span class="tag ${d <= 3 ? "tag-y" : ""}">${ic("clock", 12)} ${d === 0 ? "Deadline hari ini" : d === 1 ? "Deadline besok" : d + " hari lagi"}</span>`;
}
function card(t) {
  const lv = level(t), c = { Tinggi: "#E5484D", Sedang: "#FFC21A", Rendah: "#16A34A" }[lv];
  const lc = lv === "Tinggi" ? "tag-r" : lv === "Sedang" ? "tag-y" : "!bg-okbg !text-okt";
  const sm = t.st === "jadwal" ? normalizeSessionMode(t) : null;
  const modePill = sm
    ? (sm.mode === "online"
        ? `<span class="tag !bg-tagb !text-brand">${sm.zoomUrl ? "Online · Zoom" : "Online · Belum Ada Link"}</span>`
        : `<span class="tag !bg-okbg !text-okt">Offline · ${esc(sm.room)}</span>`)
    : "";
  return `<article class="card !p-5 !mb-0 flex flex-col h-full" style="border-left:5px solid ${c}">
    <div class="flex flex-wrap items-center gap-2 mb-2"><span class="tag">${esc(t.mapel)}</span><span class="tag ${kcls(t.kes)}">Kesulitan: ${t.kes}</span>${dlPill(t)}<span class="tag ${lc} ml-auto">Prioritas ${lv}</span></div>
    <h3 class="text-[17px] font-extrabold">${esc(t.judul)}</h3>${attachment(t)}
    <div class="flex flex-wrap items-center gap-2 text-sm text-mute my-1.5"><span class="av !w-7 !h-7 !text-[11px] bg-brand">${ini(t.siswa)}</span><b class="text-ink">${esc(t.siswa)}</b> · ${esc(t.kelas)}${t.st === "jadwal" ? `<span class="tag">${ic("pin", 12)} ${dayLbl(t.slot.d)}, ${t.slot.t.replace(":", ".")} WIB</span>${modePill}` : ""}</div>
    ${t.kendala ? `<div class="cat"><b>Kendala siswa:</b> ${esc(t.kendala)}</div>` : ""}
    <div class="flex flex-wrap gap-2" style="margin-top:auto;padding-top:4px"><button class="btn btn-sm" data-a="open" data-id="${t.id}">${t.st === "baru" ? "Jadwalkan / kelola" : sm?.mode === "online" && !sm?.zoomUrl ? "Isi Link Zoom / Kelola" : "Kelola tugas"}</button><button class="btn btn-wa btn-sm" data-a="wa" data-id="${t.id}">${ic("chat", 13)} Chat siswa</button></div>
  </article>`;
}
function list() {
  const act = tasks.filter(t => t.st !== "selesai"), q = f.q.trim().toLowerCase();
  const maps = ["Semua", ...new Set(act.map(t => t.mapel))];
  if (!maps.includes(f.mapel)) f.mapel = "Semua";
  $("#fm").innerHTML = maps.map(m => `<option ${m === f.mapel ? "selected" : ""}>${esc(m)}</option>`).join("");
  $("#fs").innerHTML = [["aktif", "Semua aktif"], ["baru", "Baru"], ["jadwal", "Dijadwalkan"]].map(([k, l]) => {
    const n = act.filter(t => k === "aktif" || t.st === k).length;
    return `<button class="chip" aria-pressed="${f.st === k}" data-s="${k}">${l} (${n})</button>`;
  }).join("");
  let l = act.filter(t => (f.st === "aktif" || t.st === f.st) && (f.mapel === "Semua" || t.mapel === f.mapel) && (f.kes === "Semua" || t.kes === f.kes) && (!q || (t.judul + t.siswa).toLowerCase().includes(q)));
  const sorters = { p: (a, b) => score(b) - score(a) || a.dl.localeCompare(b.dl), d: (a, b) => a.dl.localeCompare(b.dl), k: (a, b) => KES[b.kes] - KES[a.kes] || a.dl.localeCompare(b.dl) };
  l.sort(sorters[f.so]);
  $("#cnt").textContent = l.length + " tugas";
  $("#list").innerHTML = l.length ? l.map(card).join("") : `<div class="card !mb-0 text-center text-mute col-span-full">Tidak ada tugas yang cocok dengan filter.</div>`;
}
$("#q").oninput = e => { f.q = e.target.value; list(); };
$("#fm").onchange = e => { f.mapel = e.target.value; list(); };
$("#fk").onchange = e => { f.kes = e.target.value; list(); };
$("#so").onchange = e => { f.so = e.target.value; list(); };
$("#fs").onclick = e => { const b = e.target.closest("[data-s]"); if (b) { f.st = b.dataset.s; list(); } };
$("#list").onclick = e => {
  const b = e.target.closest("[data-a]"); if (!b) return;
  const t = tasks.find(x => x.id == b.dataset.id);
  if (b.dataset.a === "open") openDlg(t);
  if (b.dataset.a === "wa") {
    const phone = Core.phone(state.prefs[t.studentId]?.wa || "");
    if (phone) window.open("https://wa.me/" + phone, "_blank", "noopener,noreferrer");
    else toast("Siswa belum menyimpan nomor WhatsApp yang valid.");
  }
};

/* ---------- Dialog kelola tugas ---------- */
$("#dTm").innerHTML = TIMES.map(t => `<option value="${t}">${t.replace(":", ".")} WIB</option>`).join("");
$("#dRoom").innerHTML = ROOMS.map(r => `<option value="${esc(r)}">${esc(r)}</option>`).join("");
const toggleJ = () => {
  $("#dJ").hidden = $("#dSt").value !== "jadwal";
  const isOnline = $("#dMode").value === "online";
  $("#dRoomWrap").hidden = isOnline;
  $("#dZoomWrap").hidden = !isOnline;
};
$("#dSt").onchange = toggleJ;
$("#dMode").onchange = toggleJ;

function openDlg(t, status) {
  $("#dlg [data-dialog-status]")?.remove();
  editing = { ...t, revision: state.revision };
  const sm = normalizeSessionMode(t);
  $("#dT").textContent = t.judul; $("#dS").textContent = t.siswa + " · " + t.kelas + " · " + t.mapel + " · Kesulitan " + t.kes;
  $("#dK").textContent = t.kendala || "Siswa tidak menuliskan kendala."; $("#dSt").value = status || t.st;
  $("#dD").value = t.slot ? t.slot.d : add(1); $("#dD").min = add(0); $("#dTm").value = t.slot ? t.slot.t : TIMES.find(x => avail[x]) || TIMES[0];
  $("#dMode").value = sm.mode;
  $("#dRoom").value = sm.room || ROOMS[0];
  $("#dZoom").value = sm.zoomUrl || "";
  $("#dN").value = t.cat || ""; toggleJ(); $("#dlg").showModal();
}
$("#dX").onclick = () => $("#dlg").close();
$("#dOk").onclick = async () => {
  const t = editing, st = $("#dSt").value, cat = $("#dN").value.trim();
  if (!t || $("#dOk").disabled) return;
  if (st === "selesai") {
    if (!cat) return toast("Isi catatan pembahasan sebelum menandai selesai.");
    const yes = await UI.confirm({ title: "Tandai tugas selesai?", text: "Catatan akan terlihat di akun siswa. Tanggal penyelesaian dicatat hari ini.", icon: "ok", tone: "ok", ok: "Ya, selesai" });
    if (!yes) return;
  }
  $("#dOk").disabled = true;
  try {
    const current = Store.load();
    if (current.revision !== t.revision) throw Error("Data berubah di tab lain. Buka ulang tugas untuk meninjau perubahan.");
    const mode = $("#dMode").value;
    const room = mode === "offline" ? $("#dRoom").value : (Core.ROOMS.includes(t.sessionMode?.room) ? t.sessionMode.room : ROOMS[0]);
    const zoomUrl = mode === "online" ? $("#dZoom").value.trim() : String(t.sessionMode?.zoomUrl || "").trim();
    await Store.manage(t.id, {
      st,
      cat,
      mentor: S.id,
      slot: { d: $("#dD").value, t: $("#dTm").value },
      sessionMode: { mode, room, zoomUrl },
      requireZoom: st === "jadwal" && mode === "online"
    }, t.revision);
    $("#dlg").close(); all(); toast("Perubahan tersimpan dan dapat dilihat siswa.");
  } catch (e) { toast(e.message); }
  finally { $("#dOk").disabled = false; }
};

/* ---------- Jadwal sesi: mode Jadwal ---------- */
const sesiRow = t => {
  const sm = normalizeSessionMode(t);
  const modeInfo = sm.mode === "online"
    ? `<span class="text-brand font-semibold">${sm.zoomUrl ? "Online · Zoom" : "Online · Belum Ada Link Zoom"}</span>`
    : `<span class="text-okt font-semibold">Offline · ${esc(sm.room)}</span>`;
  const startLabel = sm.mode === "online"
    ? (sm.zoomUrl ? "Buka Zoom" : "Isi Link Zoom")
    : "Mulai sesi";
  return `<div class="row flex-wrap gap-2"><div class="flex items-center gap-3"><b class="w-14 text-brand">${t.slot.t.replace(":", ".")}</b><div><b>${esc(t.judul)}</b><div class="text-[13px] text-mute">${esc(t.siswa)} · ${esc(t.kelas)} · ${modeInfo}</div></div></div><div class="flex gap-2 ml-auto"><button class="btn btn-sm" data-a="start" data-id="${t.id}">${ic("pin", 13)} ${startLabel}</button><button class="btn btn-soft btn-sm" data-a="open" data-id="${t.id}">Ubah</button><button class="btn btn-sun btn-sm" data-a="done" data-id="${t.id}">${ic("ok", 13)} Selesaikan</button></div></div>`;
};

function sesi() {
  const l = tasks.filter(t => t.st === "jadwal").sort((a, b) => when(a) - when(b)), g = {};
  l.forEach(t => (g[t.slot.d] = g[t.slot.d] || []).push(t));
  $("#sesi").innerHTML = l.length ? Object.keys(g).map(d => `<div class="mb-4"><h3 class="text-sm font-extrabold text-brand mb-1">${dayLbl(d)} <span class="text-mute font-semibold">· ${g[d].length} sesi</span></h3>` + g[d].map(sesiRow).join("") + `</div>`).join("")
    : `<div class="text-center text-mute py-6">Belum ada sesi terjadwal.</div>`;
  $("#avail").innerHTML = TIMES.map(t => `<div class="row"><span><b>${t.replace(":", ".")} WIB</b> <small class="text-mute">· 45 menit</small></span><span class="sw relative w-11 h-6 shrink-0"><input class="absolute inset-0 opacity-0 m-0 cursor-pointer" type="checkbox" data-slot="${t}" ${avail[t] ? "checked" : ""} aria-label="Slot ${t}"><span class="absolute inset-0 rounded-full bg-line pointer-events-none"></span></span></div>`).join("");
}

/* ---------- Jadwal sesi: mode Kalender ---------- */
function kal() {
  const by = {};
  tasks.filter(t => t.st === "jadwal").sort((a, b) => when(a) - when(b)).forEach(t => (by[t.slot.d] = by[t.slot.d] || []).push(t));
  const today = Core.date();
  $("#mLbl").textContent = fmt(ym + "-01", { month: "long", year: "numeric" });
  $("#calGrid").innerHTML = Core.monthGrid(ym).map(c => {
    const n = (by[c.d] || []).length, on = c.d === selDay;
    return `<button type="button" data-day="${c.d}" aria-pressed="${on}" aria-label="${fmt(c.d, { weekday: "long", day: "numeric", month: "long" })}, ${n} sesi" class="min-h-[64px] rounded-xl border p-1.5 flex flex-col items-center gap-1 ${on ? "border-brand bg-soft" : "border-line"} ${c.in ? "" : "opacity-40"}"><span class="grid place-items-center w-6 h-6 rounded-full text-[13px] font-bold ${c.d === today ? "bg-brand text-white" : ""}">${+c.d.slice(8)}</span>${n ? `<span class="tag !px-2 !py-0">${n}</span>` : ""}</button>`;
  }).join("");
  const sel = by[selDay] || [];
  $("#kalDetail").innerHTML = `<h3 class="text-sm font-extrabold text-brand mb-1">${dayLbl(selDay)} <span class="text-mute font-semibold">· ${sel.length} sesi</span></h3>` + (sel.length ? sel.map(sesiRow).join("") : `<div class="text-center text-mute py-4">Tidak ada sesi pada tanggal ini.</div>`);
}
function setView(v) {
  document.querySelectorAll("[data-view]").forEach(b => b.setAttribute("aria-pressed", b.dataset.view === v));
  $("#sesi").hidden = v !== "list"; $("#cal").hidden = v !== "cal";
}
document.querySelectorAll("[data-view]").forEach(b => b.onclick = () => setView(b.dataset.view));
$("#mPrev").onclick = () => { ym = Core.addMonth(ym, -1); kal(); };
$("#mNext").onclick = () => { ym = Core.addMonth(ym, 1); kal(); };
$("#calGrid").onclick = e => {
  const b = e.target.closest("[data-day]"); if (!b) return;
  selDay = b.dataset.day; ym = selDay.slice(0, 7); kal();
};

const sesiClick = e => {
  const b = e.target.closest("[data-a]"); if (!b) return;
  const t = tasks.find(x => x.id == b.dataset.id);
  if (!t) return;
  if (b.dataset.a === "open") openDlg(t);
  else if (b.dataset.a === "done") openDlg(t, "selesai");
  else {
    const sm = normalizeSessionMode(t);
    if (sm.mode === "online") {
      if (sm.zoomUrl) {
        window.open(sm.zoomUrl, "_blank", "noopener,noreferrer");
        toast("Membuka ruang Zoom untuk sesi dengan " + t.siswa + ".");
      } else {
        openDlg(t);
        toast("Isi tautan Zoom terlebih dahulu untuk sesi online ini.");
      }
    } else {
      toast(`Sesi dengan ${t.siswa} dimulai (Offline di ${sm.room} · ${LOKASI}).`);
    }
  }
};
$("#sesi").onclick = sesiClick; $("#kalDetail").onclick = sesiClick;
$("#avail").onchange = async e => {
  const t = e.target.dataset.slot; if (!t) return;
  try { await Store.update(s => { s.avail[S.id][t] = e.target.checked; }); all(); toast("Ketersediaan tersimpan. Sesi yang sudah dipesan tidak dibatalkan."); }
  catch (error) { e.target.checked = !e.target.checked; toast(error.message); }
};

/* ---------- Riwayat (dengan penilaian siswa) ---------- */
function hist() {
  const l = tasks.filter(t => t.st === "selesai").sort((a, b) => b.completedAt.localeCompare(a.completedAt));
  $("#hist").innerHTML = l.length ? l.map(t => `<div class="card !mb-0"><div class="flex flex-wrap gap-2 mb-2"><span class="tag">${esc(t.mapel)}</span><span class="tag ${kcls(t.kes)}">${t.kes}</span></div>
    <h3 class="text-[17px] font-extrabold">${esc(t.judul)}</h3>${attachment(t)}<div class="text-[13px] text-mute mt-1 mb-2.5">${esc(t.siswa)} · ${esc(t.kelas)} · dibahas ${fmt(t.completedAt, { day: "numeric", month: "long" })}</div>
    <div class="cat"><b>Catatan pembahasan:</b> ${esc(t.cat || "-")}</div>
    ${t.rating ? `<div class="cat !mb-0"><b class="text-warnt" aria-label="${t.rating.stars} dari 5 bintang">${stars(t.rating.stars)}</b> ${t.rating.comment ? esc(t.rating.comment) : "<i>Tanpa komentar</i>"}</div>` : `<div class="text-[12.5px] text-mute">Siswa belum mengisi penilaian.</div>`}</div>`).join("") : `<div class="card text-center text-mute col-span-full">Belum ada riwayat.</div>`;
}

/* ---------- Riwayat: statistik tugas masuk per hari (line chart, real time dari Store) ---------- */
let wk = 0;
const HARI = ["Sen", "Sel", "Rab", "Kam", "Jum", "Sab", "Min"];
const nf = n => n.toLocaleString("id-ID", { maximumFractionDigits: 1 });
function chart() {
  if ($("#p-riwayat").hidden) return;
  const d = Core.dailyIncoming(state.tasks, wk), prev = Core.dailyIncoming(state.tasks, wk - 1), today = Core.date();
  const undated = state.tasks.filter(t => !t.createdAt).length;

  const pi = d.peak ? d.days.findIndex(x => x.d === d.peak) : -1;
  $("#wkTiles").innerHTML = tile(d.total, "Total tugas masuk", "bg-tagb text-brand") + tile(nf(d.avg), "Rata-rata per hari", "bg-soft text-ink") +
    tile(pi >= 0 ? HARI[pi] : "–", pi >= 0 ? `Hari tersibuk (${d.max} tugas)` : "Hari tersibuk", "bg-warnbg text-warnt");

  $("#wkLbl").textContent = (wk === 0 ? "Pekan ini · " : wk === -1 ? "Pekan lalu · " : "") + fmt(d.start, { day: "numeric", month: "short" }) + " – " + fmt(d.end, { day: "numeric", month: "short" });
  $("#wkPrev").disabled = wk <= -26; $("#wkNext").disabled = wk >= 0; $("#wkNow").hidden = wk === 0;
  $("#wkLive").textContent = "● Real-time · diperbarui " + new Date().toLocaleTimeString("id-ID", { timeZone: "Asia/Jakarta", hour: "2-digit", minute: "2-digit" }).replace(":", ".") + " WIB";
  $("#wkNote").textContent = `Pekan sebelumnya: ${prev.total} tugas.` + (wk === 0 ? " Hari yang belum tiba tidak digambar." : "") +
    (undated ? ` ${undated} tugas lama tanpa tanggal masuk tidak dihitung.` : "");

  const W = Math.min(720, Math.max(300, Math.round($("#wkChart").clientWidth) || 640)), narrow = W < 480;
  const H = narrow ? 250 : 280, L = narrow ? 30 : 40, R = narrow ? 14 : 22, T = 30, B = 46, iw = W - L - R, ih = H - T - B;
  const step = Math.max(1, Math.ceil(Math.max(d.max, 3) / 4)), top = step * 4;
  const X = i => L + i * iw / 6, Y = v => T + ih - v / top * ih;
  const f1 = n => n.toFixed(1), pts = d.days.map((x, i) => x.future ? null : [X(i), Y(x.n)]).filter(Boolean);
  const line = pts.map((p, i) => (i ? "L" : "M") + f1(p[0]) + " " + f1(p[1])).join(" ");
  const area = pts.length ? `${line} L${f1(pts[pts.length - 1][0])} ${f1(Y(0))} L${f1(pts[0][0])} ${f1(Y(0))} Z` : "";
  const grid = Array.from({ length: 5 }, (_, k) => `<line x1="${L}" x2="${W - R}" y1="${f1(Y(k * step))}" y2="${f1(Y(k * step))}" style="stroke:var(--line)" stroke-width="${k ? 1 : 1.5}" ${k ? 'stroke-dasharray="4 4"' : ""}/>
    <text x="${L - 8}" y="${f1(Y(k * step) + 4)}" text-anchor="end" font-size="12" style="fill:var(--mute)">${k * step}</text>`).join("");
  const dots = d.days.map((x, i) => {
    const full = fmt(x.d, { weekday: "long", day: "numeric", month: "long" }), now = x.d === today, hi = d.max > 0 && x.n === d.max;
    const lab = `<text x="${f1(X(i))}" y="${f1(T + ih + 18)}" text-anchor="middle" font-size="13" font-weight="${now ? 800 : 600}" style="fill:${now ? "var(--blue)" : "var(--mute)"}" ${x.future ? 'opacity=".45"' : ""}>${HARI[i]}</text>
      <text x="${f1(X(i))}" y="${f1(T + ih + 35)}" text-anchor="middle" font-size="12" font-weight="${now ? 800 : 500}" style="fill:${now ? "var(--blue)" : "var(--mute)"}" ${x.future ? 'opacity=".45"' : ""}>${Number(x.d.slice(8))}</text>`;
    if (x.future) return lab;
    return lab + `<g><circle cx="${f1(X(i))}" cy="${f1(Y(x.n))}" r="${now ? 7 : 5}" style="fill:${now ? "var(--blue)" : "var(--card)"};stroke:${now ? "#FFC21A" : "var(--blue)"}" stroke-width="${now ? 3 : 2.5}"/>
      <text x="${f1(X(i))}" y="${f1(Y(x.n) - 13)}" text-anchor="middle" font-size="13" font-weight="800" style="fill:${hi ? "var(--warnt)" : "var(--ink)"}">${x.n}</text>
      <circle cx="${f1(X(i))}" cy="${f1(Y(x.n))}" r="16" fill="transparent"><title>${full}: ${x.n} tugas masuk${now ? " (hari ini)" : ""}</title></circle></g>`;
  }).join("");
  const label = `Grafik garis tugas masuk per hari, ${fmt(d.start, { day: "numeric", month: "long" })} sampai ${fmt(d.end, { day: "numeric", month: "long" })}. ` + d.days.map((x, i) => `${HARI[i]} ${x.future ? "belum tiba" : x.n}`).join(", ") + ".";
  $("#wkChart").innerHTML = `<svg viewBox="0 0 ${W} ${H}" width="100%" role="img" aria-label="${esc(label)}" style="display:block;height:auto;overflow:visible">
    <defs><linearGradient id="wkFill" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#3A3DDB" stop-opacity=".22"/><stop offset="1" stop-color="#3A3DDB" stop-opacity="0"/></linearGradient></defs>
    ${grid}${area ? `<path d="${area}" fill="url(#wkFill)"/>` : ""}${line ? `<path d="${line}" fill="none" style="stroke:var(--blue)" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>` : ""}${dots}
    ${d.total === 0 ? `<text x="${f1(W / 2)}" y="${f1(T + ih / 2 - 10)}" text-anchor="middle" font-size="14" font-weight="700" style="fill:var(--mute)">Belum ada tugas masuk${wk === 0 ? " pekan ini" : " pada pekan ini"}</text>` : ""}</svg>`;
}
$("#wkPrev").onclick = () => { wk = Math.max(-26, wk - 1); chart(); };
$("#wkNext").onclick = () => { wk = Math.min(0, wk + 1); chart(); };
$("#wkNow").onclick = () => { wk = 0; chart(); };
addEventListener("resize", () => { if (state) chart(); });

function all() {
  state = Store.load(); avail = state.avail[S.id];
  tasks = state.tasks.filter(t => t.st === "baru" || t.mentor === S.id);
  hero(); list(); sesi(); kal(); hist(); chart(); beranda(); UI.refreshNotif();
}
const lk = $("#lokasi"); if (lk) lk.textContent = LOKASI;
try { all(); initDashboard("mentor", all); } catch (error) { fatal(error); }
})();