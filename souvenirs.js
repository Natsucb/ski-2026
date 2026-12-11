// Onglet Souvenirs : la page de tous nos voyages, puis l'album du voyage choisi.
// Chaque voyage a sa clé d'album dans config/{keyDoc} (lisible une fois connecté) ;
// albums/{clé}/photos (miniature + légende) et albums/{clé}/full (photo en grand)
// sont aussi lisibles par ceux qui ont le lien de partage (album.html).
import { doc, getDoc, getDocFromServer, setDoc, updateDoc, collection, onSnapshot, writeBatch, Bytes, query, orderBy, limit, getCountFromServer } from "https://www.gstatic.com/firebasejs/11.0.2/firebase-firestore.js";
import { renderGrid, lightbox, wireGrid, sortPhotos, readFull, FULL_PARTS, esc } from "./album-ui.js?v=3";
import { TRIPS, OWN } from "./trips.js?v=3";

const $ = s => document.querySelector(s);
const CHUNK = 900000, CHUNK_B = 990000; // un document Firestore ne dépasse pas 1 Mo
const safe = u => typeof u === "string" && u.startsWith("data:image/") ? u : "";
let ctx = null, wired = false, keys = {}, hub = {}, hubUnsubs = [], retry = null;
let trip = null, key = null, unsub = null, photos = [], lb = null, pendingFiles = [];

export function startSouvenirs(db, c){
  ctx = { db, ...c };
  if (!wired) wire();
  renderHub();
  TRIPS.forEach(watchTrip);
}
export function stopSouvenirs(){
  hubUnsubs.forEach(u => u()); hubUnsubs = []; hub = {}; keys = {};
  if (retry) window.removeEventListener("online", retry); retry = null;
  closeAlbum(true);
}

const rid = n => { const a = new Uint8Array(n); crypto.getRandomValues(a); return [...a].map(b => "abcdefghijklmnopqrstuvwxyz0123456789"[b % 36]).join(""); };
const nb = n => `${n} photo${n > 1 ? "s" : ""}`;

// Clé de l'album d'un voyage : créée une seule fois, par le premier qui ouvre les souvenirs
async function tripKey(t){
  if (keys[t.id]) return keys[t.id];
  const saved = ctx.ls.get("key-" + t.keyDoc, ""); if (saved) return (keys[t.id] = saved);
  const ref = doc(ctx.db, "config", t.keyDoc);
  let snap;
  try { snap = await getDocFromServer(ref); }
  catch (e) { snap = await getDoc(ref); if (!snap.exists()) throw e; }
  let k = snap.exists() ? snap.data().key : "";
  if (!k && t.id !== OWN) return ""; // album d'un autre voyage pas encore créé
  if (!k) {
    k = rid(24);
    try { await setDoc(ref, { key: k }); }
    catch (e) { const again = await getDocFromServer(ref); if (!again.exists()) throw e; k = again.data().key; } // quelqu'un l'a créée en même temps
  }
  ctx.ls.set("key-" + t.keyDoc, k);
  return (keys[t.id] = k);
}

// ---------- Page de tous les voyages ----------
async function watchTrip(t){
  const st = hub[t.id] = hub[t.id] || { n: null, covers: [], err: false };
  let k;
  try { k = await tripKey(t); st.err = false; }
  catch (e) {
    st.err = true; renderHub();
    if (!retry) { retry = () => { window.removeEventListener("online", retry); retry = null; TRIPS.forEach(x => hub[x.id] && hub[x.id].err && watchTrip(x)); }; window.addEventListener("online", retry); }
    return;
  }
  if (!k) { st.n = 0; renderHub(); return; }
  const col = collection(ctx.db, "albums", k, "photos");
  hubUnsubs.push(onSnapshot(query(col, orderBy("t", "desc"), limit(3)), snap => {
    st.covers = snap.docs.map(d => d.data()).filter(p => safe(p.thumb));
    if (!snap.docs.length) st.n = 0;
    renderHub();
    getCountFromServer(col).then(c => { st.n = c.data().count; renderHub(); }).catch(() => {});
  }, () => { st.err = true; renderHub(); }));
}

function renderHub(){
  $("#trips").innerHTML = TRIPS.map(t => {
    const st = hub[t.id] || {}, c = st.covers || [];
    const cov = c.length
      ? c.slice(0, 3).map((p, i) => `<img src="${safe(p.thumb)}" alt="" style="--i:${i}" loading="lazy">`).join("")
      : `<span class="emo">${t.emoji}</span>`;
    const info = st.err ? "Album indisponible pour l'instant" : st.n == null ? (c.length ? "…" : "Ouverture de l'album…") : st.n ? nb(st.n) : "Pas encore de photos";
    const last = c[0] && c[0].by ? ` · dernière par ${esc(c[0].by)}` : "";
    return `<button class="trip" data-trip="${t.id}" style="--c:${t.color};--l:${t.line}">
      <span class="cov n${Math.min(c.length, 3)}">${cov}</span>
      <span class="ti"><small>${esc(t.sub)}</small><b style="font-family:${esc(t.font)}">${t.emoji} ${esc(t.title)}</b><em>${info}${last}</em></span>
      <svg class="chev" viewBox="0 0 24 24"><path d="M9 5l7 7-7 7" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/></svg>
    </button>`;
  }).join("");
}

// ---------- Album d'un voyage ----------
async function openAlbum(id, push = true){
  const t = TRIPS.find(x => x.id === id); if (!t) return;
  closeAlbum(true);
  trip = t;
  if (push) history.pushState({ alb: id }, "");
  const a = $("#album");
  a.style.setProperty("--al-title", t.color); a.style.setProperty("--al-line", t.line); a.style.setProperty("--al-font", t.font);
  $("#albT").textContent = `${t.emoji} ${t.title}`; $("#albT").style.fontFamily = t.font;
  $("#albSub").textContent = t.sub;
  $("#albSite").hidden = t.site === "./"; $("#albSite").href = t.site;
  $("#albGrid").innerHTML = "";
  const mine = t.id === OWN;
  $("#albAdd").hidden = !mine; $("#albRo").hidden = mine;
  $("#hub").hidden = true; a.hidden = false; scrollTo(0, 0);
  state("Ouverture de l'album…", true);
  try { key = await tripKey(t); }
  catch (e) { if (trip === t) state("Album indisponible pour l'instant (pas de réseau ?).", true); return; }
  if (trip !== t) return;
  if (!key) { state(""); $("#albGrid").innerHTML = `<div class="al-empty"><b>Pas encore de photos</b>Elles s'ajoutent depuis le site de ce voyage.</div>`; return; }
  let first = true;
  unsub = onSnapshot(collection(ctx.db, "albums", key, "photos"), { includeMetadataChanges: true }, snap => {
    photos = sortPhotos(snap.docs.map(d => ({ id: d.id, ...d.data() })));
    renderGrid($("#albGrid"), photos, mine ? `<div class="al-empty"><b>L'album est encore vide</b>Ajoutez la première photo : tout le monde la verra aussitôt.</div>`
      : `<div class="al-empty"><b>Pas encore de photos</b>Elles s'ajoutent depuis le site de ce voyage.</div>`);
    lb && lb.update(photos);
    if (!first && !snap.metadata.hasPendingWrites) {
      const who = new Set();
      snap.docChanges().forEach(c => { if (c.type === "added") { const b = c.doc.data().by; if (b && b !== ctx.myName()) who.add(b); } });
      if (who.size) ctx.toast(`${[...who].join(" et ")} a ajouté des photos.`);
    }
    first = false;
    const n = nb(photos.length);
    state(snap.metadata.fromCache ? `${n} · hors ligne : les nouvelles photos partiront au retour du réseau.` :
          snap.metadata.hasPendingWrites ? `${n} · envoi en cours…` : `${n} · album commun, à jour en direct.`, snap.metadata.fromCache);
  }, () => state("Album indisponible (règles Firebase à mettre à jour ?).", true));
}
function closeAlbum(silent){
  if (unsub) unsub(); unsub = null; key = null; photos = []; trip = null;
  lb && lb.close();
  const a = $("#album"); if (a) a.hidden = true;
  const h = $("#hub"); if (h) h.hidden = false;
  if (!silent) state("");
}
export const albumOpen = () => !!trip;
function state(txt, off){ const el = $("#albSync"); if (el) { el.textContent = txt; el.classList.toggle("off", !!off); } }


// ---------- Préparer une photo : redimensionnée, sans les données GPS ----------
async function loadImage(file){
  const url = URL.createObjectURL(file);
  try { const img = new Image(); img.src = url; await img.decode(); return img; }
  finally { setTimeout(() => URL.revokeObjectURL(url), 1000); }
}
// Réduction par paliers de moitié : bien plus net que d'un coup (Safari ignore imageSmoothingQuality)
function scaled(img, w, h){
  let src = img, sw = img.naturalWidth, sh = img.naturalHeight;
  while (sw / 2 >= w * 1.2) {
    const c = document.createElement("canvas"); c.width = Math.round(sw / 2); c.height = Math.round(sh / 2);
    const g = c.getContext("2d"); g.imageSmoothingQuality = "high"; g.drawImage(src, 0, 0, c.width, c.height);
    src = c; sw = c.width; sh = c.height;
  }
  const c = document.createElement("canvas"); c.width = w; c.height = h;
  const g = c.getContext("2d"); g.imageSmoothingQuality = "high"; g.drawImage(src, 0, 0, w, h);
  return c;
}
// WebP quand le navigateur sait l'écrire (Android, Chrome, Firefox) : ~30 % plus léger
// que le JPEG à qualité égale ; sinon (iPhone) JPEG. Tous les navigateurs savent l'afficher.
let webpOk = null;
function encode(c, q){
  if (webpOk !== false) {
    const w = c.toDataURL("image/webp", q);
    webpOk = w.startsWith("data:image/webp");
    if (webpOk) return w;
  }
  return c.toDataURL("image/jpeg", q);
}
// Image sous une taille limite : on baisse d'abord un peu la qualité, la taille de l'image en dernier
function jpeg(img, max, q, limit, qMin = 0.72){
  const w0 = img.naturalWidth, h0 = img.naturalHeight;
  let s = Math.min(1, max / Math.max(w0, h0)), out = "", w = 0, h = 0;
  for (let tries = 0; tries < 10; tries++) {
    w = Math.max(1, Math.round(w0 * s)); h = Math.max(1, Math.round(h0 * s));
    const c = scaled(img, w, h);
    for (let qq = q; ; qq = Math.round((qq - 0.05) * 100) / 100) {
      out = encode(c, qq);
      if (out.length <= limit || qq <= qMin) break;
    }
    if (out.length <= limit) break;
    s *= 0.88;
  }
  return { data: out, w, h };
}
const toBytes = dataUrl => { const bin = atob(dataUrl.slice(dataUrl.indexOf(",") + 1)), a = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) a[i] = bin.charCodeAt(i); return a; };
// Documents de la photo en grand : octets bruts (nouveau), ou texte si les règles Firebase n'ont pas encore été mises à jour
function fullDocs(id, dataUrl, asText){
  const out = [];
  if (asText) {
    const parts = []; for (let o = 0; o < dataUrl.length; o += CHUNK) parts.push(dataUrl.slice(o, o + CHUNK));
    parts.forEach((d, j) => out.push([j ? `${id}~${j}` : id, { data: j ? d : (parts.length > 1 ? `#${parts.length}#` : "") + d }]));
  } else {
    const bytes = toBytes(dataUrl), type = dataUrl.slice(5, dataUrl.indexOf(";")), n = Math.ceil(bytes.length / CHUNK_B);
    for (let j = 0; j < n; j++) {
      const data = Bytes.fromUint8Array(bytes.subarray(j * CHUNK_B, (j + 1) * CHUNK_B));
      out.push([j ? `${id}~${j}` : id, j ? { data } : { data, type, n }]);
    }
  }
  return out;
}
// Date de prise de vue lue dans la photo (EXIF), sinon la date du fichier
async function takenAt(file){
  try {
    const v = new DataView(await file.slice(0, 196608).arrayBuffer());
    if (v.getUint16(0) !== 0xFFD8) throw 0;
    let o = 2;
    while (o + 10 < v.byteLength) {
      const m = v.getUint16(o), len = v.getUint16(o + 2);
      if (m === 0xFFE1 && v.getUint32(o + 4) === 0x45786966) {
        const t = o + 10, le = v.getUint16(t) === 0x4949, u16 = p => v.getUint16(p, le), u32 = p => v.getUint32(p, le);
        const find = (p, tag) => { const n = u16(p); for (let i = 0; i < n; i++) { const e = p + 2 + i * 12; if (u16(e) === tag) return e; } return 0; };
        const ifd0 = t + u32(t + 4), ex = find(ifd0, 0x8769);
        let e = ex ? (find(t + u32(ex + 8), 0x9003) || find(t + u32(ex + 8), 0x9004)) : 0;
        if (!e) e = find(ifd0, 0x0132);
        if (!e) break;
        const at = t + u32(e + 8); let s = ""; for (let i = 0; i < 19; i++) s += String.fromCharCode(v.getUint8(at + i));
        const d = s.match(/(\d{4}):(\d\d):(\d\d) (\d\d):(\d\d):(\d\d)/);
        if (d) return new Date(+d[1], d[2] - 1, +d[3], +d[4], +d[5], +d[6]).getTime();
        break;
      }
      if ((m & 0xFF00) !== 0xFF00) break;
      o += 2 + len;
    }
  } catch (e) {}
  const t = file.lastModified || Date.now();
  return t > Date.now() + 86400000 ? Date.now() : t;
}

// ---------- Ajouter des photos ----------
function openPicker(files){
  pendingFiles = files.map(f => ({ file: f, url: URL.createObjectURL(f) }));
  $("#mPhT").textContent = (files.length > 1 ? `Ajouter ${files.length} photos` : "Ajouter une photo") + (trip ? ` · ${trip.title}` : "");
  $("#mPhL").innerHTML = pendingFiles.map((p, i) => `<div class="phup"><img src="${p.url}" alt=""><input data-cap="${i}" type="text" maxlength="300" placeholder="Légende (facultatif)" enterkeyhint="done"></div>`).join("");
  $("#mPhS").textContent = ""; $("#mPhOk").disabled = false; $("#mPhNo").disabled = false;
  $("#mPh").hidden = false;
}
function closePicker(){
  pendingFiles.forEach(p => URL.revokeObjectURL(p.url)); pendingFiles = [];
  $("#mPh").hidden = true; $("#mPhL").innerHTML = "";
}
async function upload(){
  if (!key || !trip || trip.id !== OWN) { ctx.toast("L'album n'est pas encore prêt : réessayez dans un instant."); return; }
  const k = key;
  const items = pendingFiles.map((p, i) => ({ file: p.file, cap: ($(`[data-cap="${i}"]`).value || "").trim().slice(0, 300) }));
  $("#mPhOk").disabled = true; $("#mPhNo").disabled = true;
  let ok = 0, bad = 0;
  for (let i = 0; i < items.length; i++) {
    $("#mPhS").textContent = `Préparation de la photo ${i + 1} sur ${items.length}…`;
    try {
      const it = items[i], img = await loadImage(it.file);
      // grand : 2048 px ; petite : 800 px pour la grille
      const thumb = jpeg(img, 800, 0.82, 148000, 0.62), full = jpeg(img, 2048, 0.86, 5000000, 0.78);
      const id = Date.now().toString(36) + rid(6);
      const meta = { thumb: thumb.data, cap: it.cap, by: ctx.myName().slice(0, 20), taken: await takenAt(it.file), t: Date.now(), w: thumb.w, h: thumb.h };
      const send = asText => {
        const b = writeBatch(ctx.db);
        fullDocs(id, full.data, asText).forEach(([d, v]) => b.set(doc(ctx.db, "albums", k, "full", d), v));
        b.set(doc(ctx.db, "albums", k, "photos", id), meta);
        return b.commit();
      };
      send(false).catch(e => (e && e.code === "permission-denied" ? send(true) : Promise.reject(e)))
        .catch(() => ctx.toast("Une photo n'a pas pu être envoyée."));
      ok++;
    } catch (e) { bad++; }
  }
  closePicker();
  if (ok) ctx.toast(`${ok > 1 ? ok + " photos ajoutées" : "Photo ajoutée"} aux souvenirs.${bad ? ` ${bad} n'a pas pu être lue.` : ""}`);
  else ctx.toast("Ces photos n'ont pas pu être lues (format non pris en charge ?).");
}

// ---------- Partager l'album ----------
// Le lien ouvre l'album de ce voyage ; « Tous nos albums » y montre aussi ceux des autres voyages, en consultation
async function share(){
  if (!key || !trip) { ctx.toast("L'album n'est pas encore prêt : réessayez dans un instant."); return; }
  const all = await Promise.all(TRIPS.map(x => tripKey(x).then(k => k ? `&${x.id}=${k}` : "", () => "")));
  const url = new URL(`album.html#t=${trip.id}${all.join("")}`, location.href).href;
  const data = { title: trip.share, text: trip.shareText, url };
  try { if (navigator.share) { await navigator.share(data); return; } } catch (e) { if (e && e.name === "AbortError") return; }
  try { await navigator.clipboard.writeText(url); ctx.toast("Lien de l'album copié : collez-le dans la conversation du groupe."); }
  catch (e) { prompt("Copiez ce lien :", url); }
}

function wire(){
  wired = true;
  lb = lightbox({
    getFull: id => { const k = key; return readFull(async d => { const s = await getDoc(doc(ctx.db, "albums", k, "full", d)); return s.exists() ? s.data() : null; }, id); },
    actions: () => trip && trip.id === OWN ? `<button data-act="cap">Modifier la légende</button><button data-act="del">Supprimer</button>` : "",
    onAction: async (act, p) => {
      if (!key || !trip || trip.id !== OWN) return;
      if (act === "cap") {
        const c = prompt("Légende de la photo :", p.cap || ""); if (c == null) return;
        updateDoc(doc(ctx.db, "albums", key, "photos", p.id), { cap: c.trim().slice(0, 300) }).catch(() => ctx.toast("La légende n'a pas pu être enregistrée."));
      }
      if (act === "del") {
        if (!confirm("Supprimer cette photo de l'album, pour tout le monde ?")) return;
        const b = writeBatch(ctx.db);
        b.delete(doc(ctx.db, "albums", key, "photos", p.id)); for (let j = 0; j < FULL_PARTS; j++) b.delete(doc(ctx.db, "albums", key, "full", j ? `${p.id}~${j}` : p.id));
        b.commit().catch(() => ctx.toast("La photo n'a pas pu être supprimée."));
      }
    },
  });
  wireGrid($("#albGrid"), () => photos, lb);
  $("#trips").addEventListener("click", e => { const b = e.target.closest("[data-trip]"); if (b) openAlbum(b.dataset.trip); });
  $("#albBack").addEventListener("click", () => { if (history.state && history.state.alb) history.back(); else closeAlbum(); });
  addEventListener("popstate", e => { const a = e.state && e.state.alb; if (a) { if (!trip || trip.id !== a) openAlbum(a, false); } else if (trip) closeAlbum(); });
  $("#albFile").addEventListener("change", e => { const f = [...e.target.files]; e.target.value = ""; if (f.length) openPicker(f.slice(0, 30)); });
  $("#albShare").addEventListener("click", share);
  $("#mPhOk").addEventListener("click", upload);
  $("#mPhNo").addEventListener("click", closePicker);
  $("#mPhL").addEventListener("keydown", e => { if (e.key === "Enter") e.target.blur(); });
}
