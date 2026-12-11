// Appli du ski : mot de passe d'accès, menus du séjour (qui cuisine, quoi, courses, recette)
// et souvenirs de tous nos voyages. Firebase : collections « ski_repas » (un document par repas)
// et « ski_courses » (un document par article, pour cocher à plusieurs sans s'écraser).
import { startSouvenirs, stopSouvenirs } from "./souvenirs.js?v=1";
import { CONFIG, EMAILS } from "./trips.js?v=1";
import { initializeApp } from "https://www.gstatic.com/firebasejs/11.0.2/firebase-app.js";
import { getAuth, onAuthStateChanged, signInWithEmailAndPassword, signOut } from "https://www.gstatic.com/firebasejs/11.0.2/firebase-auth.js";
import { getFirestore, initializeFirestore, persistentLocalCache, collection, doc, setDoc, updateDoc, deleteDoc, onSnapshot, serverTimestamp, arrayUnion, arrayRemove } from "https://www.gstatic.com/firebasejs/11.0.2/firebase-firestore.js";

const $ = s => document.querySelector(s);
const $$ = s => [...document.querySelectorAll(s)];
const esc = s => String(s ?? "").replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
const ls = { get: (k, d) => { try { const v = localStorage.getItem("ski-" + k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } },
             set: (k, v) => { try { localStorage.setItem("ski-" + k, JSON.stringify(v)); } catch (e) {} } };
const myName = () => ls.get("name", "");
const cap1 = s => s.charAt(0).toUpperCase() + s.slice(1);

// ---------- Le séjour : du samedi 19 au jeudi 24 décembre 2026 ----------
const DAYS = [19, 20, 21, 22, 23, 24].map(n => {
  const d = new Date(2026, 11, n);
  return { id: "d" + n, n, date: d,
    long: cap1(new Intl.DateTimeFormat("fr-FR", { weekday: "long" }).format(d)),
    short: cap1(new Intl.DateTimeFormat("fr-FR", { weekday: "short" }).format(d).replace(".", "")) };
});
const SLOTS = [{ id: "midi", label: "Midi", ico: "#i-sun" }, { id: "soir", label: "Soir", ico: "#i-moon" }];
const MEALS = DAYS.flatMap(d => SLOTS.map(s => ({ id: `${d.id}-${s.id}`, day: d, slot: s })));
const mealOf = id => MEALS.find(m => m.id === id);
const mealName = id => { const m = mealOf(id); return m ? `${m.day.long} ${m.day.n} · ${m.slot.label}` : "Divers (pour tout le séjour)"; };
const todayId = () => { const t = new Date(); return t.getFullYear() === 2026 && t.getMonth() === 11 && t.getDate() >= 19 && t.getDate() <= 24 ? "d" + t.getDate() : null; };

const COLORS = ["#16406b", "#e0612a", "#1e6b52", "#7b3fc4", "#c2185b", "#0f7fa8", "#a86a00", "#4a5a6a"];
const colorOf = n => COLORS[[...String(n)].reduce((h, c) => h * 31 + c.charCodeAt(0) >>> 0, 7) % COLORS.length];
const av = n => `<i class="av" style="background:${colorOf(n)}">${esc((n || "?")[0].toUpperCase())}</i>`;

let toastT = 0;
function toast(m){ const t = $("#toast"); t.textContent = m; t.classList.add("show"); clearTimeout(toastT); toastT = setTimeout(() => t.classList.remove("show"), 4500); }

// ---------- Onglets ----------
function tab(v){
  $$(".view").forEach(s => s.hidden = s.id !== "v-" + v);
  $$("#tabs button").forEach(b => b.classList.toggle("on", b.dataset.tab === v));
  ls.set("tab", v); scrollTo(0, 0);
}
$("#tabs").addEventListener("click", e => { const b = e.target.closest("[data-tab]"); if (b) tab(b.dataset.tab); });
tab(location.hash === "#souvenirs" ? "souvenirs" : ls.get("tab", "menus"));

// ---------- Connexion ----------
const app = initializeApp(CONFIG);
const auth = getAuth(app);
let db; try { db = initializeFirestore(app, { localCache: persistentLocalCache() }); } catch (e) { db = getFirestore(app); }

$("#gName").value = myName();
$("#gate").addEventListener("submit", async e => {
  e.preventDefault();
  const name = $("#gName").value.trim().slice(0, 20), pw = $("#gPw").value;
  if (!name) { $("#gErr").textContent = "Écris ton prénom (il sert à savoir qui cuisine et qui a ajouté quoi)."; return; }
  $("#gBtn").disabled = true; $("#gErr").textContent = "";
  ls.set("name", name);
  let err = null;
  for (const email of EMAILS) {
    try { await signInWithEmailAndPassword(auth, email, pw); err = null; break; }
    catch (x) { err = x; if (x.code === "auth/network-request-failed" || x.code === "auth/too-many-requests") break; }
  }
  if (err) $("#gErr").textContent = err.code === "auth/network-request-failed" ? "Pas de réseau : réessaie dans un instant." :
    err.code === "auth/too-many-requests" ? "Trop d'essais : patiente quelques minutes." : "Mot de passe incorrect.";
  else $("#gPw").value = "";
  $("#gBtn").disabled = false;
});

let unsubs = [];
onAuthStateChanged(auth, u => {
  if (!u) {
    document.documentElement.classList.add("lock"); ls.set("ok", false);
    unsubs.forEach(f => f()); unsubs = []; stopSouvenirs(); return;
  }
  document.documentElement.classList.remove("lock"); ls.set("ok", true);
  if (!myName()) { const n = (prompt("Ton prénom ?") || "").trim().slice(0, 20); if (n) ls.set("name", n); }
  $("#meBtn").innerHTML = av(myName()) + `<span>${esc(myName() || "Moi")}</span>`;
  listen();
  startSouvenirs(db, { myName, toast, ls });
});

// ---------- Profil ----------
$("#meBtn").addEventListener("click", () => { $("#mMeName").value = myName(); $("#mMe").hidden = false; });
$("#mMeNo").addEventListener("click", () => { $("#mMe").hidden = true; });
$("#mMeOk").addEventListener("click", () => {
  const n = $("#mMeName").value.trim().slice(0, 20); if (!n) return;
  ls.set("name", n); $("#meBtn").innerHTML = av(n) + `<span>${esc(n)}</span>`; $("#mMe").hidden = true; render();
});
$("#mMeOut").addEventListener("click", async () => { if (!confirm("Te déconnecter de l'appli ?")) return; $("#mMe").hidden = true; await signOut(auth); });

// ---------- Données en direct ----------
const meals = new Map();   // id -> { who, dish, recipe, link, n, off, by }
let items = [];            // { id, meal, text, qty, ok, o, by }
let ready = { m: false, c: false };

function listen(){
  if (unsubs.length) return;
  sync("Connexion aux menus…", true);
  let firstM = true, firstC = true;
  unsubs.push(onSnapshot(collection(db, "ski_repas"), { includeMetadataChanges: true }, snap => {
    meals.clear(); snap.forEach(d => meals.set(d.id, d.data()));
    ready.m = true; render(); syncState(snap);
    if (!firstM && !snap.metadata.hasPendingWrites) notify(snap, "les menus");
    firstM = false;
  }, () => sync("Menus indisponibles (règles Firebase à mettre à jour ?).", true)));
  unsubs.push(onSnapshot(collection(db, "ski_courses"), { includeMetadataChanges: true }, snap => {
    items = snap.docs.map(d => ({ id: d.id, ...d.data() })).sort((a, b) => (a.o || 0) - (b.o || 0) || (a.id < b.id ? -1 : 1));
    ready.c = true; render(); syncState(snap);
    if (!firstC && !snap.metadata.hasPendingWrites) notify(snap, "les courses");
    firstC = false;
  }, () => sync("Courses indisponibles (règles Firebase à mettre à jour ?).", true)));
}
function notify(snap, what){
  const who = new Set();
  snap.docChanges().forEach(c => { if (c.type !== "removed") { const b = c.doc.data().by; if (b && b !== myName()) who.add(b); } });
  if (who.size) toast(`${[...who].join(" et ")} a modifié ${what}.`);
}
function syncState(snap){
  sync(snap.metadata.fromCache ? "Hors ligne : tes changements partiront dès le retour du réseau." :
       snap.metadata.hasPendingWrites ? "Envoi en cours…" : "Menus communs, à jour en direct.", snap.metadata.fromCache);
}
function sync(txt, off){ $$(".sync.menus").forEach(el => { el.textContent = txt; el.classList.toggle("off", !!off); }); }

const saveMeal = (id, patch) => setDoc(doc(db, "ski_repas", id), { ...patch, by: myName().slice(0, 20), t: serverTimestamp() }, { merge: true })
  .catch(() => toast("Le changement n'a pas pu être enregistré."));
function addItem(meal, text, qty){
  text = text.trim().slice(0, 120); qty = (qty || "").trim().slice(0, 30);
  if (!text) return false;
  setDoc(doc(collection(db, "ski_courses")), { meal, text, qty, ok: false, o: Date.now(), by: myName().slice(0, 20) })
    .catch(() => toast("L'article n'a pas pu être ajouté."));
  return true;
}
const tickItem = (id, ok) => updateDoc(doc(db, "ski_courses", id), { ok, by: myName().slice(0, 20) }).catch(() => toast("Pas enregistré."));
const delItem = id => deleteDoc(doc(db, "ski_courses", id)).catch(() => toast("Pas supprimé."));

// Prénoms connus : ceux qui cuisinent déjà, ceux qui ont ajouté quelque chose, et moi
function people(){
  const s = new Set([myName()].filter(Boolean));
  meals.forEach(m => { (m.who || []).forEach(n => s.add(n)); m.by && s.add(m.by); });
  items.forEach(i => i.by && s.add(i.by));
  return [...s].sort((a, b) => a.localeCompare(b, "fr"));
}

// ---------- Onglet Menus ----------
function render(){ renderSummary(); renderMeals(); renderShop(); if (openId) renderEditor(); }

function renderSummary(){
  const on = MEALS.filter(m => !(meals.get(m.id) || {}).off);
  const cooks = on.filter(m => ((meals.get(m.id) || {}).who || []).length).length;
  const dishes = on.filter(m => (meals.get(m.id) || {}).dish).length;
  const left = items.filter(i => !i.ok).length;
  $("#sum").innerHTML = `<div><b>${cooks}<small>/${on.length}</small></b><span>repas avec un cuisinier</span></div>
    <div><b>${dishes}<small>/${on.length}</small></b><span>menus choisis</span></div>
    <div><b>${left}</b><span>article${left > 1 ? "s" : ""} à acheter</span></div>`;
  const tId = todayId();
  $("#days").innerHTML = DAYS.map(d => `<a href="#day-${d.id}" class="${d.id === tId ? "today" : ""}"><small>${d.short}</small><b>${d.n}</b></a>`).join("");
}

function card(m){
  const v = meals.get(m.id) || {}, its = items.filter(i => i.meal === m.id), done = its.filter(i => i.ok).length;
  const who = v.who || [];
  if (v.off) return `<button class="meal off" data-meal="${m.id}"><span class="slot"><svg><use href="${m.slot.ico}"/></svg>${m.slot.label}</span>
    <b class="dish">${esc(v.dish || "Pas de repas à préparer")}</b><span class="who none">Resto, trajet ou repas libre</span></button>`;
  return `<button class="meal${who.length && v.dish ? " ok" : ""}" data-meal="${m.id}">
    <span class="slot"><svg><use href="${m.slot.ico}"/></svg>${m.slot.label}${v.n ? `<em>${v.n} pers.</em>` : ""}</span>
    <b class="dish${v.dish ? "" : " none"}">${esc(v.dish || "Menu à définir")}</b>
    <span class="who${who.length ? "" : " none"}">${who.length ? `<span class="avs">${who.map(av).join("")}</span>${esc(who.join(", "))}` : "Personne en cuisine pour l'instant"}</span>
    <span class="meta">${its.length ? `<span class="${done === its.length ? "full" : ""}"><svg><use href="#i-cart"/></svg>${done}/${its.length}</span>` : ""}${v.recipe || v.link ? `<span><svg><use href="#i-book"/></svg>Recette</span>` : ""}</span>
  </button>`;
}
function renderMeals(){
  const tId = todayId();
  $("#meals").innerHTML = DAYS.map(d => `<section class="day" id="day-${d.id}">
    <h2>${d.long} <span>${d.n} décembre</span>${d.id === tId ? `<em class="badge">Aujourd'hui</em>` : ""}</h2>
    <div class="mgrid">${SLOTS.map(s => card(mealOf(`${d.id}-${s.id}`))).join("")}</div></section>`).join("");
}
$("#meals").addEventListener("click", e => { const b = e.target.closest("[data-meal]"); if (b) openMeal(b.dataset.meal); });

// ---------- Fiche d'un repas ----------
let openId = null;
const timers = {};
function openMeal(id){
  openId = id; const m = mealOf(id);
  $("#mMealT").innerHTML = `<svg><use href="${m.slot.ico}"/></svg>${m.day.long} ${m.day.n} · ${m.slot.label}`;
  const v = meals.get(id) || {};
  $("#fDish").value = v.dish || ""; $("#fRecipe").value = v.recipe || ""; $("#fLink").value = v.link || "";
  $("#fNew").value = ""; $("#fItem").value = ""; $("#fQty").value = "";
  renderEditor();
  $("#mMeal").hidden = false; document.documentElement.classList.add("modal-open");
  $("#mMeal .sheet").scrollTop = 0;
  history.pushState({ meal: id }, "");
}
function closeMeal(fromPop){
  if (!openId) return;
  flush(); openId = null; $("#mMeal").hidden = true; document.documentElement.classList.remove("modal-open");
  if (!fromPop && history.state && history.state.meal) history.back();
}
addEventListener("popstate", () => { if (openId) closeMeal(true); });
$("#mMealX").addEventListener("click", () => closeMeal());
$("#mMeal").addEventListener("click", e => { if (e.target.id === "mMeal") closeMeal(); });

function renderEditor(){
  const id = openId, v = meals.get(id) || {}, who = v.who || [];
  $("#fOff").checked = !!v.off;
  $("#mMeal").classList.toggle("is-off", !!v.off);
  // les champs ne bougent pas sous les doigts de celui qui écrit
  [["fDish", "dish"], ["fRecipe", "recipe"], ["fLink", "link"]].forEach(([f, k]) => {
    const el = $("#" + f); if (document.activeElement !== el && !timers[k]) el.value = v[k] || "";
  });
  $("#fN").textContent = v.n ? `${v.n}` : "–";
  const all = [...new Set([...people(), ...who])].sort((a, b) => a.localeCompare(b, "fr"));
  $("#fWho").innerHTML = all.map(n => `<button class="chip${who.includes(n) ? " sel" : ""}" data-who="${esc(n)}">${av(n)}${esc(n)}</button>`).join("")
    || `<span class="small">Personne pour l'instant.</span>`;
  const its = items.filter(i => i.meal === id);
  $("#fItems").innerHTML = its.map(itemRow).join("") || `<li class="empty">Rien pour l'instant : ajoute ce qu'il faut acheter.</li>`;
}
function itemRow(i){
  return `<li class="it${i.ok ? " ok" : ""}"><label><input type="checkbox" data-tick="${i.id}"${i.ok ? " checked" : ""}><span>${esc(i.text)}${i.qty ? ` <em>${esc(i.qty)}</em>` : ""}</span></label>
    <button class="x" data-del="${i.id}" aria-label="Retirer ${esc(i.text)}">✕</button></li>`;
}

// Écriture des champs texte : un peu après la dernière touche
function later(k, val){
  clearTimeout(timers[k]);
  timers[k] = setTimeout(() => { delete timers[k]; if (openId) saveMeal(openId, { [k]: val }); }, 700);
}
function flush(){
  [["fDish", "dish"], ["fRecipe", "recipe"], ["fLink", "link"]].forEach(([f, k]) => {
    if (timers[k]) { clearTimeout(timers[k]); delete timers[k]; saveMeal(openId, { [k]: $("#" + f).value.trim().slice(0, k === "recipe" ? 5000 : k === "link" ? 400 : 120) }); }
  });
}
$("#fDish").addEventListener("input", e => later("dish", e.target.value.trim().slice(0, 120)));
$("#fRecipe").addEventListener("input", e => later("recipe", e.target.value.slice(0, 5000)));
$("#fLink").addEventListener("input", e => later("link", e.target.value.trim().slice(0, 400)));
$("#fOff").addEventListener("change", e => saveMeal(openId, { off: e.target.checked }));
$("#fMinus").addEventListener("click", () => { const n = (meals.get(openId) || {}).n || 0; saveMeal(openId, { n: Math.max(0, n - 1) }); });
$("#fPlus").addEventListener("click", () => { const n = (meals.get(openId) || {}).n || 0; saveMeal(openId, { n: Math.min(40, (n || 0) + 1) }); });
$("#fWho").addEventListener("click", e => {
  const b = e.target.closest("[data-who]"); if (!b) return;
  const n = b.dataset.who, on = ((meals.get(openId) || {}).who || []).includes(n);
  saveMeal(openId, { who: on ? arrayRemove(n) : arrayUnion(n) });
});
$("#fAddWho").addEventListener("submit", e => {
  e.preventDefault();
  const n = $("#fNew").value.trim().slice(0, 20); if (!n) return;
  saveMeal(openId, { who: arrayUnion(n) }); $("#fNew").value = "";
});
$("#fAddItem").addEventListener("submit", e => {
  e.preventDefault();
  if (addItem(openId, $("#fItem").value, $("#fQty").value)) { $("#fItem").value = ""; $("#fQty").value = ""; $("#fItem").focus(); }
});
function wireItems(el){
  el.addEventListener("change", e => { const c = e.target.closest("[data-tick]"); if (c) tickItem(c.dataset.tick, c.checked); });
  el.addEventListener("click", e => { const b = e.target.closest("[data-del]"); if (b) { const i = items.find(x => x.id === b.dataset.del); if (i && confirm(`Retirer « ${i.text} » de la liste ?`)) delItem(i.id); } });
}
wireItems($("#fItems"));
$("#fCopy").addEventListener("click", () => {
  const v = meals.get(openId) || {}, its = items.filter(i => i.meal === openId);
  const txt = [`${mealName(openId)}${v.dish ? " : " + v.dish : ""}`, v.who && v.who.length ? `En cuisine : ${v.who.join(", ")}` : "",
    its.length ? "\nCourses :\n" + its.map(i => `${i.ok ? "☑" : "☐"} ${i.text}${i.qty ? " (" + i.qty + ")" : ""}`).join("\n") : "",
    v.recipe ? "\nRecette :\n" + v.recipe : "", v.link || ""].filter(Boolean).join("\n");
  shareText(`Repas du ${mealName(openId)}`, txt);
});

// ---------- Onglet Courses ----------
const hideDone = () => ls.get("hideDone", false);
function renderShop(){
  const groups = [...MEALS.map(m => m.id), "divers"].map(id => ({ id, its: items.filter(i => i.meal === id && (!hideDone() || !i.ok)), all: items.filter(i => i.meal === id) }))
    .filter(g => g.all.length);
  const left = items.filter(i => !i.ok).length;
  $("#shopN").textContent = items.length ? `${left} à acheter sur ${items.length}` : "";
  $("#fHide").checked = hideDone();
  $("#shop").innerHTML = groups.map(g => {
    const v = meals.get(g.id) || {}, done = g.all.filter(i => i.ok).length;
    const head = g.id === "divers" ? `<b>Divers</b><small>Pour tout le séjour : petit-déj, café, apéro…</small>`
      : `<b>${esc(mealName(g.id))}</b><small>${esc([v.dish, v.who && v.who.length ? "par " + v.who.join(", ") : ""].filter(Boolean).join(" · ") || "Menu à définir")}</small>`;
    return `<section class="grp${done === g.all.length ? " done" : ""}"><header>${head}<span class="cnt">${done}/${g.all.length}</span></header>
      <ul class="items">${g.its.map(itemRow).join("") || `<li class="empty">Tout est acheté 🎉</li>`}</ul></section>`;
  }).join("") || `<div class="emptybig"><b>La liste est vide</b>Ajoute des articles ici, ou depuis la fiche d'un repas dans l'onglet Menus.</div>`;
  // choix du repas pour un nouvel article
  const sel = $("#sMeal"), keep = sel.value || ls.get("shopMeal", "divers");
  sel.innerHTML = `<option value="divers">Divers (tout le séjour)</option>` + DAYS.map(d => `<optgroup label="${d.long} ${d.n}">${SLOTS.map(s => {
    const id = `${d.id}-${s.id}`, v = meals.get(id) || {};
    return `<option value="${id}">${d.short} ${d.n} · ${s.label}${v.dish ? " · " + esc(v.dish.slice(0, 30)) : ""}</option>`; }).join("")}</optgroup>`).join("");
  sel.value = keep;
}
wireItems($("#shop"));
$("#fHide").addEventListener("change", e => { ls.set("hideDone", e.target.checked); renderShop(); });
$("#sMeal").addEventListener("change", e => ls.set("shopMeal", e.target.value));
$("#sAdd").addEventListener("submit", e => {
  e.preventDefault();
  if (addItem($("#sMeal").value, $("#sItem").value, $("#sQty").value)) { $("#sItem").value = ""; $("#sQty").value = ""; $("#sItem").focus(); }
});
$("#sCopy").addEventListener("click", () => {
  const left = items.filter(i => !i.ok);
  if (!left.length) { toast("Tout est déjà acheté !"); return; }
  const by = {}; left.forEach(i => (by[i.meal] = by[i.meal] || []).push(i));
  const txt = "🛒 Courses du ski\n" + [...MEALS.map(m => m.id), "divers"].filter(id => by[id]).map(id =>
    `\n${id === "divers" ? "Divers" : mealName(id) + ((meals.get(id) || {}).dish ? " (" + meals.get(id).dish + ")" : "")}\n` +
    by[id].map(i => `☐ ${i.text}${i.qty ? " (" + i.qty + ")" : ""}`).join("\n")).join("\n");
  shareText("Courses du ski", txt);
});

async function shareText(title, text){
  try { if (navigator.share) { await navigator.share({ title, text }); return; } } catch (e) { if (e && e.name === "AbortError") return; }
  try { await navigator.clipboard.writeText(text); toast("Copié : colle-le dans la conversation du groupe."); }
  catch (e) { prompt("Copie ce texte :", text); }
}

render();

// Hors ligne : le site s'ouvre même sans réseau au chalet
if ("serviceWorker" in navigator) addEventListener("load", () => navigator.serviceWorker.register("sw.js").catch(() => {}));
