"use strict";
/* ==========================================================================
   CAISSE GAÏA — caisse des bouteilles + finances de la roulette
   --------------------------------------------------------------------------
   Ce fichier :
   - garde tous les enregistrements : ventes de bouteilles, ventes de parties
     de roue et tirages ;
   - les sauvegarde dans le navigateur, et sur le Mac quand le site est ouvert
     avec « Lancer la caisse » (le Mac et l'iPad partagent alors les ventes) ;
   - calcule les totaux, l'historique, le bilan et les exports Excel.
   L'écran de la roue et la vente de parties sont dans js/roulette.js,
   la liste des lots dans js/lots.js.
   ========================================================================== */

/* ---------- 1. Réglages et état ---------- */

const DAYS = ["Vendredi", "Samedi"];
const LS = "gaia_caisse_v1";        // nom de la sauvegarde dans le navigateur (inchangé : on retrouve les anciennes ventes)
const CODE_LS = "gaia_caisse_code"; // code de la caisse retenu par cet appareil
const ROLE_LS = "gaia_caisse_role"; // rôle de cet appareil en mode sans lien : tout / roulette / bouteilles

// Réglages par défaut (modifiables dans Bilan > Réglages)
const DEF = {
  price: 4,          // prix d'une bouteille (CHF)
  coupon: 1,         // réduction d'un coupon (CHF)
  couponsTotal: 20,  // coupons imprimés
  produced: 308,     // bouteilles produites
  breakeven: 145,    // seuil de rentabilité (bouteilles)
  cost: 580,         // coûts totaux à couvrir (CHF)
  partie: 1,         // prix d'une partie de roue (CHF)
  bonVal: 2,         // valeur d'un bon gagné à la roue (CHF)
  bonbon: 0.219,     // prix d'un paquet de bonbons (CHF)
  fond: { Vendredi: "", Samedi: "" },   // fond de caisse au départ
  compte: { Vendredi: "", Samedi: "" }, // cash compté à la fin
  updatedAt: 0
};

let cfg = copie(DEF);
const sales = new Map();   // tous les enregistrements, rangés par identifiant
let day = DAYS[0];         // jour choisi en haut
let mode = "bouteilles";   // « bouteilles » ou « roulette »
let role = "tout";         // mode sans lien : « tout » (normal), « roulette » ou « bouteilles » (+ report de la roulette)
try { const r = localStorage.getItem(ROLE_LS); if (r === "roulette" || r === "bouteilles") role = r; } catch (e) {}
let tab = "vente";         // onglet affiché
let lastId = null;         // dernière vente de bouteilles (carte « Dernière vente »)
let hAll = false;          // historique : les deux jours
let form = { qty: 1, coupons: 0, bons: 0, pay: "cash", given: "" };
let pending = new Set();   // enregistrements pas encore envoyés au Mac
let cfgDirty = false;      // réglages pas encore envoyés au Mac

const $ = id => document.getElementById(id);
// Souris ou trackpad : on peut placer le curseur tout seul. Sur iPad, on évite
// (sinon le clavier s'ouvre et cache la moitié de l'écran).
const pointeurFin = !!(window.matchMedia && matchMedia("(pointer: fine)").matches);

/* ---------- 2. Petits outils ---------- */

function copie(o) { return JSON.parse(JSON.stringify(o)); }
const r2 = x => Math.round((x + Number.EPSILON) * 100) / 100;           // arrondi aux centimes
const money = x => (x < 0 ? "−" : "") + Math.abs(r2(x)).toFixed(2);     // 4 → « 4.00 »
const chf = x => money(x) + " CHF";
const court = x => Number.isInteger(r2(x)) ? String(r2(x)) : money(x);  // 2 → « 2 », 0.5 → « 0.50 »
const pluriel = (n, mot) => n + " " + mot + (n > 1 ? "s" : "");
function parseAmt(s) {  // lit un montant tapé (« 5 », « 5.50 », « 5,50 ») ; null si ce n'est pas un montant
  if (s === null || s === undefined) return null;
  s = String(s).trim().replace(",", ".").replace(/\s/g, "");
  if (s === "" || s === "." || !/^\d*\.?\d*$/.test(s)) return null;
  return r2(Number(s));
}
function toast(t, duree) {   // petit message en bas de l'écran
  const e = $("toast");
  e.textContent = t; e.classList.remove("hidden");
  clearTimeout(toast.t); toast.t = setTimeout(() => e.classList.add("hidden"), duree || 3000);
}
function hhmm(ts) { try { return new Date(ts).toLocaleTimeString("fr-CH", { hour: "2-digit", minute: "2-digit" }); } catch (e) { return ""; } }
function newId(prefixe) { return prefixe + Date.now().toString(36) + Math.random().toString(36).slice(2, 6); }
function focusSiSouris(el) { if (pointeurFin && el) el.focus({ preventScroll: true }); }
function lotNom(k) { return k === "bon" ? `Bon de ${court(cfg.bonVal)} CHF` : (LOTS[k] ? LOTS[k].nom : k); }

/* ---------- 3. Nettoyage des données ----------
   Chaque enregistrement lu (appareil, Mac, fichier de sauvegarde) passe ici :
   on ne garde que des valeurs propres. L'identifiant est vérifié car il est
   placé dans la page : un fichier modifié ne peut pas y glisser de code. */

const ID_OK = /^[A-Za-z0-9_-]{1,60}$/;
function cleanSale(o) {
  if (!o || typeof o !== "object") return null;
  if (!DAYS.includes(o.day) || typeof o.id !== "string" || !ID_OK.test(o.id)) return null;
  const num = v => Number.isFinite(Number(v)) ? Number(v) : 0;
  const ent = v => Math.max(0, Math.round(num(v)));
  const base = { id: o.id, ts: num(o.ts), day: o.day, n: ent(o.n), void: o.void === true, voidTs: o.voidTs ? num(o.voidTs) : null };
  const kind = ["parties", "tirage", "report"].includes(o.kind) ? o.kind : "bouteille";

  if (kind === "report") {   // résultats de la roulette recopiés à la main (mode sans lien)
    return Object.assign(base, { kind, parties: ent(o.parties), cash: Math.max(0, r2(num(o.cash))), twint: Math.max(0, r2(num(o.twint))),
      gaia: ent(o.gaia), bons: ent(o.bons), packs: ent(o.packs) });
  }

  if (kind === "tirage") {
    if (!Object.prototype.hasOwnProperty.call(LOTS, o.lot)) return null;
    // statut du gain : « attente » (pas encore validé), « valide » ou « refuse » (anciens tirages : validés)
    const statut = ["attente", "valide", "refuse"].includes(o.statut) ? o.statut : "valide";
    return Object.assign(base, { kind, lot: o.lot, caseIdx: ent(o.caseIdx) % CASES.length, statut,
      packs: o.lot === "bonbons" ? Math.min(2, Math.max(1, ent(o.packs) || 1)) : 0 });
  }
  const pay = o.pay === "twint" ? "twint" : "cash";
  const argent = { pay, total: r2(num(o.total)),
    given: pay === "cash" && o.given !== null && o.given !== undefined ? r2(num(o.given)) : null,
    change: pay === "cash" && o.change !== null && o.change !== undefined ? r2(num(o.change)) : null };
  if (kind === "parties") return Object.assign(base, { kind, qty: ent(o.qty), price: num(o.price) || null }, argent);
  return Object.assign(base, { kind, qty: ent(o.qty), coupons: ent(o.coupons), bons: ent(o.bons),
    price: num(o.price) || null, couponVal: num(o.couponVal) || null, bonVal: num(o.bonVal) || null }, argent);
}
function mergeCfg(src) {
  src = src && typeof src === "object" ? src : {};
  const c = Object.assign(copie(DEF), src, { fond: Object.assign({}, DEF.fond, src.fond), compte: Object.assign({}, DEF.compte, src.compte) });
  for (const k of ["price", "coupon", "couponsTotal", "produced", "breakeven", "cost", "partie", "bonVal", "bonbon", "updatedAt"]) {
    const v = Number(c[k]); c[k] = Number.isFinite(v) && v >= 0 ? v : DEF[k];
  }
  return c;
}

/* ---------- 4. Sauvegarde : cet appareil, puis le Mac ---------- */

function saveLocal() {
  try { localStorage.setItem(LS, JSON.stringify({ cfg, sales: [...sales.values()], day, mode, lastId, pending: [...pending] })); } catch (e) {}
}
function loadLocal() {
  try {
    const raw = localStorage.getItem(LS); if (!raw) return;
    const s = JSON.parse(raw);
    if (s.cfg) cfg = mergeCfg(s.cfg);
    (s.sales || []).forEach(o => { const c = cleanSale(o); if (c) sales.set(c.id, c); });
    if (DAYS.includes(s.day)) day = s.day;
    if (s.mode === "roulette") mode = "roulette";
    lastId = typeof s.lastId === "string" ? s.lastId : null;
    (s.pending || []).forEach(id => { if (sales.has(id)) pending.add(id); });
  } catch (e) {}
}

/* Connexion au Mac (serveur.py, lancé par « Lancer la caisse »).
   - Sur le Mac lui-même, pas besoin de code.
   - Sur l'iPad, le code de la caisse est demandé une fois (il est affiché dans
     la fenêtre du Terminal sur le Mac, et rangé dans le fichier .env).
   Ouvert sans serveur (double-clic sur index.html), le site marche seul sur l'appareil. */
const mac = { actif: false, ok: false, besoinCode: false, erreur: false, code: "", signature: "" };
// Version publiée sur GitHub = version hors ligne de l'iPad (jamais reliée au Mac)
const horsLigne = /\.github\.io$/.test(location.hostname);
try { mac.code = localStorage.getItem(CODE_LS) || ""; } catch (e) {}

async function appelMac(methode, chemin, corps) {
  const r = await fetch(chemin, { method: methode, cache: "no-store",
    headers: { "Content-Type": "application/json", "X-Caisse-Code": mac.code },
    body: corps ? JSON.stringify(corps) : undefined });
  if (!r.ok) { const e = new Error("HTTP " + r.status); e.status = r.status; throw e; }
  return r.json();
}
function erreurMac(e) {
  if (e && e.status === 401) { mac.besoinCode = true; mac.ok = false; }
  else if (e && e.status === 404) { mac.actif = false; }   // serveur sans caisse : on reste sur l'appareil
  else { mac.ok = false; mac.erreur = true; }                // Mac en veille, Wi-Fi coupé… on réessaiera
}
async function pushSale(sale) {
  pending.add(sale.id); saveLocal(); syncUI();
  if (!mac.actif || !mac.ok) return;
  try { await appelMac("POST", "api/sales", sale); pending.delete(sale.id); } catch (e) { erreurMac(e); }
  saveLocal(); syncUI();
}
let cfgTimer = null;
function pushCfg() {           // un réglage a changé ici
  cfg.updatedAt = Date.now(); cfgDirty = true; saveLocal();
  clearTimeout(cfgTimer); cfgTimer = setTimeout(envoyerCfg, 700);
}
async function envoyerCfg() {
  if (!mac.actif || !mac.ok) return;
  try { await appelMac("POST", "api/config", cfg); cfgDirty = false; } catch (e) { erreurMac(e); }
  syncUI();
}
let envoiEnCours = false;
async function envoyerEnAttente() {
  if (envoiEnCours || !mac.ok) return;
  envoiEnCours = true;
  for (const id of [...pending]) {
    const s = sales.get(id);
    if (!s) { pending.delete(id); continue; }
    try { await appelMac("POST", "api/sales", s); pending.delete(id); } catch (e) { erreurMac(e); break; }
  }
  if (cfgDirty) await envoyerCfg();
  envoiEnCours = false; saveLocal(); syncUI();
}
let lectureEnCours = false;
async function lireMac() {     // récupère les ventes de tous les appareils (toutes les 3 secondes)
  if (!mac.actif || lectureEnCours) return;
  lectureEnCours = true;
  try {
    const etat = await appelMac("GET", "api/etat");
    mac.ok = true; mac.besoinCode = false; mac.erreur = false;
    const ids = new Set();
    (Array.isArray(etat.sales) ? etat.sales : []).forEach(o => {
      const c = cleanSale(o); if (!c) return;
      ids.add(c.id);
      const loc = sales.get(c.id);
      if (loc && loc.void && !c.void) { pending.add(loc.id); return; }  // une annulation faite ici gagne
      if (loc && pending.has(c.id)) return;                             // modification d'ici pas encore envoyée
      sales.set(c.id, c);
    });
    sales.forEach(s => { if (!ids.has(s.id)) pending.add(s.id); });     // faites ici hors connexion : à envoyer
    const tsMac = Number(etat.config && etat.config.updatedAt) || 0;
    if (etat.config && tsMac > cfg.updatedAt && !cfgDirty) { cfg = mergeCfg(etat.config); fillInputs(false); }
    else if (cfg.updatedAt > tsMac) cfgDirty = true;
    const sig = JSON.stringify(etat);
    if (sig !== mac.signature) { mac.signature = sig; saveLocal(); renderAll(); }  // on ne redessine que si quelque chose a changé
    envoyerEnAttente();
  } catch (e) { erreurMac(e); }
  lectureEnCours = false; syncUI();
}
function syncUI() {
  const dot = $("syncDot"), t = $("syncTxt"), n = pending.size + (cfgDirty ? 1 : 0);
  $("codeBox").classList.toggle("hidden", !(mac.actif && mac.besoinCode));
  if (horsLigne) { dot.className = "dot off"; t.textContent = "Version hors ligne : les ventes restent sur cet appareil (pas de lien avec le Mac). Le soir, exportez une sauvegarde (onglet Bilan)."; }
  else if (!mac.actif) { dot.className = "dot off"; t.textContent = "Sauvegardé sur cet appareil. Le soir, exportez une sauvegarde (onglet Bilan)."; }
  else if (mac.besoinCode) { dot.className = "dot off"; t.textContent = "Pour partager les ventes avec le Mac, tapez le code de la caisse (affiché sur le Mac)."; }
  else if (!mac.ok) { dot.className = "dot off"; t.textContent = `Mac injoignable : tout reste sur cet appareil` + (n ? ` (${n} à envoyer dès que possible)` : "") + "."; }
  else if (n > 0) { dot.className = "dot off"; t.textContent = `Envoi au Mac… (${n} en attente)`; }
  else { dot.className = "dot"; t.textContent = "Partagé avec le Mac : tout est enregistré sur le Mac et sur cet appareil."; }
}
function initHorsLigne() {   // repère « hors ligne » + copie de la caisse dans l'iPad
  if (!horsLigne) return;
  document.title = "Gaïa hors ligne";
  const meta = document.querySelector('meta[name="apple-mobile-web-app-title"]'); if (meta) meta.content = "Gaïa hors ligne";
  document.querySelector(".brand small").textContent = "Caisse du PO · hors ligne";
  if ("serviceWorker" in navigator) navigator.serviceWorker.register("sw.js").catch(() => {});
}
async function initMac() {
  if (horsLigne) { syncUI(); return; }   // version GitHub : jamais reliée au Mac
  if (location.protocol !== "http:" && location.protocol !== "https:") { syncUI(); return; } // ouvert par double-clic
  mac.actif = true;
  await lireMac();
  // Toutes les 3 secondes (sauf si le code manque : on attend qu'il soit tapé)
  setInterval(() => { if (document.visibilityState !== "hidden" && !mac.besoinCode) lireMac(); }, 3000);
  document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible" && !mac.besoinCode) lireMac(); });
}
function validerCode() {
  const v = $("codeInp").value.replace(/\s/g, "");
  if (!v) return;
  mac.code = v; try { localStorage.setItem(CODE_LS, v); } catch (e) {}
  mac.besoinCode = false; mac.signature = "";
  lireMac().then(() => { if (mac.besoinCode) toast("Code incorrect : regardez la fenêtre du Terminal sur le Mac."); else if (mac.ok) toast("Connecté au Mac : les ventes sont partagées."); });
}

/* ---------- 5. Calculs ---------- */

const live = kind => [...sales.values()].filter(s => !s.void && s.kind === kind);
const somme = (a, f) => r2(a.reduce((t, s) => t + f(s), 0));

function stats(d) {     // bouteilles (d = un jour, ou rien pour les deux jours)
  const a = live("bouteille").filter(s => !d || s.day === d);
  return { n: a.length, qty: somme(a, s => s.qty), cpn: somme(a, s => s.coupons), bons: somme(a, s => s.bons),
    money: somme(a, s => s.total), twint: somme(a, s => s.pay === "twint" ? s.total : 0), cash: somme(a, s => s.pay === "cash" ? s.total : 0) };
}
function statsR(d) {    // roulette
  const v = live("parties").filter(s => !d || s.day === d);
  const t = live("tirage").filter(s => !d || s.day === d);
  const rep = live("report").filter(s => !d || s.day === d);  // reports manuels (mode sans lien)
  const valides = t.filter(s => s.statut === "valide");   // seuls les gains validés comptent (stock, bons, bonbons)
  const lots = {}; Object.keys(LOTS).forEach(k => { lots[k] = 0; }); valides.forEach(s => { lots[s.lot]++; });
  lots.gaia += somme(rep, s => s.gaia); lots.bon += somme(rep, s => s.bons);
  const packs = r2(somme(valides, s => s.packs) + somme(rep, s => s.packs));
  const twint = r2(somme(v, s => s.pay === "twint" ? s.total : 0) + somme(rep, s => s.twint));
  const cash = r2(somme(v, s => s.pay === "cash" ? s.total : 0) + somme(rep, s => s.cash));
  return { ventes: v.length, parties: r2(somme(v, s => s.qty) + somme(rep, s => s.parties)), money: r2(twint + cash), twint, cash,
    tirages: t.length, refus: t.filter(s => s.statut === "refuse").length, attente: t.filter(s => s.statut === "attente").length,
    reports: rep.length, lots, packs, coutBonbons: r2(packs * cfg.bonbon) };
}
const totalFor = (q, c, b) => Math.max(0, r2(q * cfg.price - c * cfg.coupon - b * cfg.bonVal));
const couponsLeft = () => cfg.couponsTotal - stats().cpn;
const bonsLeft = () => statsR().lots.bon - stats().bons;                 // bons gagnés pas encore utilisés
const bottlesLeft = () => cfg.produced - stats().qty - statsR().lots.gaia; // les Gaïa gagnées sortent du stock
function credits() {   // parties payées sur CET appareil pas encore jouées (une relance rend la partie ; les reports ne comptent pas)
  const t = live("tirage");
  return Math.max(0, somme(live("parties"), s => s.qty) + t.filter(s => s.lot === "relance").length - t.length);
}
const nextN = (d, kind) => 1 + [...sales.values()].filter(s => s.day === d && s.kind === kind).reduce((m, s) => Math.max(m, s.n), 0);
function cagnotte() {
  const b = stats(), r = statsR();
  return { bouteilles: b.money, roulette: r.money, bonbons: r.coutBonbons, total: r2(b.money + r.money - r.coutBonbons) };
}

/* ---------- 6. Onglet Vente (bouteilles) ---------- */

function formState() {
  const total = totalFor(form.qty, form.coupons, form.bons);
  const g = parseAmt(form.given), left = couponsLeft(), bLeft = bonsLeft();
  let hint = "", bonHint = "", ok = true;
  if (form.coupons + form.bons > form.qty) { ok = false; hint = "Une réduction par bouteille : pas plus de coupons et de bons que de bouteilles."; }
  else if (form.coupons > left) { ok = false; hint = `Il ne reste que ${Math.max(0, left)} coupon(s).`; }
  if (form.bons > bLeft) {
    const msg = bLeft > 0 ? `Seulement ${bLeft} bon(s) gagné(s) à la roue pas encore utilisé(s).` : "Aucun bon gagné à la roue pour l'instant.";
    // Mode sans lien : cet appareil ne voit pas la roue, on prévient sans bloquer
    if (role === "bouteilles") bonHint = msg + " Vérifiez le bon du client (la roue est sur un autre appareil).";
    else { ok = false; bonHint = msg; }
  }
  // Rien à payer (réductions = prix) : pas besoin de taper un montant
  if (form.pay === "cash" && total > 0 && (g === null || g < total)) ok = false;
  return { total, g, left, bLeft, hint, bonHint, ok };
}
function renderVente() {
  const f = formState();
  $("qty").textContent = form.qty; $("cpn").textContent = form.coupons; $("bon").textContent = form.bons;
  $("cpnVal").textContent = money(cfg.coupon); $("bonVal").textContent = money(cfg.bonVal);
  $("total").textContent = chf(f.total);
  $("totalSub").textContent = `${form.qty} × ${money(cfg.price)}`
    + (form.coupons ? ` − ${pluriel(form.coupons, "coupon")} × ${money(cfg.coupon)}` : "")
    + (form.bons ? ` − ${pluriel(form.bons, "bon")} × ${money(cfg.bonVal)}` : "");
  const ch = $("cpnHint"); ch.textContent = f.hint || `${Math.max(0, f.left)} coupon(s) restant(s) sur ${cfg.couponsTotal}`; ch.className = "hint" + (f.hint ? " bad" : "");
  const bh = $("bonHint"); bh.textContent = f.bonHint || `${Math.max(0, f.bLeft)} bon(s) gagné(s) à la roue, pas encore utilisé(s)`; bh.className = "hint" + (f.bonHint ? " bad" : "");
  $("payCash").setAttribute("aria-pressed", form.pay === "cash"); $("payTwint").setAttribute("aria-pressed", form.pay === "twint");
  $("cashBox").classList.toggle("hidden", form.pay !== "cash");
  const box = $("change"), t = $("chT"), v = $("chV");
  if (f.total === 0) { box.className = "change ok"; t.textContent = "Réductions = prix"; v.textContent = "Rien à payer"; }
  else if (f.g === null) { box.className = "change"; t.textContent = "Tapez le montant donné"; v.textContent = "–"; }
  else if (f.g >= f.total) { box.className = "change ok"; t.textContent = f.g === f.total ? "Compte juste" : "À rendre au client"; v.textContent = f.g === f.total ? "Rien à rendre" : chf(f.g - f.total); }
  else { box.className = "change bad"; t.textContent = "Pas assez : il manque"; v.textContent = chf(f.total - f.g); }
  const okb = $("okBtn"); okb.disabled = !f.ok;
  okb.textContent = form.pay === "twint" ? `Valider · Twint ${chf(f.total)}` : "Valider la vente";
  $("okHint").textContent = !f.ok && form.pay === "cash" && f.total > 0 && f.g === null && !f.hint && !f.bonHint ? "Entrée valide la vente une fois le montant tapé." : "";
}
function buildQuick(hote, montants, total, regler) {  // boutons de montants rapides : Exact, 5, 10…
  hote.textContent = "";
  const mk = (txt, fn) => { const b = document.createElement("button"); b.type = "button"; b.className = "chip"; b.textContent = txt; b.addEventListener("click", fn); hote.appendChild(b); };
  mk("Exact", () => regler(String(total())));
  montants.forEach(n => mk(String(n), () => regler(String(n))));
}
function syncGiven() { $("given").value = form.given; renderVente(); }
function resetForm() { form = { qty: 1, coupons: 0, bons: 0, pay: "cash", given: "" }; syncGiven(); }
function submitSale() {
  const f = formState(); if (!f.ok) return;
  const cash = form.pay === "cash", donne = f.total === 0 ? 0 : f.g;
  const sale = { id: newId("s"), ts: Date.now(), day, n: nextN(day, "bouteille"), kind: "bouteille",
    qty: form.qty, coupons: form.coupons, bons: form.bons, pay: form.pay, total: f.total,
    given: cash ? donne : null, change: cash ? r2(donne - f.total) : null, void: false,
    price: cfg.price, couponVal: cfg.coupon, bonVal: cfg.bonVal };
  sales.set(sale.id, sale); lastId = sale.id; pushSale(sale);
  resetForm(); renderAll();
  focusSiSouris($("given"));
}
function renderLast() {
  const e = $("last"), s = sales.get(lastId);
  if (!s || s.void) {
    e.className = "last empty";
    e.innerHTML = '<div class="t">Dernière vente</div><div class="s">' + (s && s.void ? "La dernière vente a été annulée." : "Aucune vente pour l'instant.") + "</div>";
    return;
  }
  e.className = "last";
  const principal = s.pay === "cash"
    ? (s.change > 0 ? `<div class="t">Rendre au client</div><div class="v num">${chf(s.change)}</div>` : `<div class="t">Cash</div><div class="v num">${s.total === 0 ? "Rien à payer" : "Compte juste"}</div>`)
    : `<div class="t">Twint</div><div class="v num">${chf(s.total)}</div>`;
  e.innerHTML = principal + `<div class="s">Vente n°${s.n} (${s.day}) · ${pluriel(s.qty, "bouteille")}`
    + (s.coupons ? ` · ${pluriel(s.coupons, "coupon")}` : "") + (s.bons ? ` · ${pluriel(s.bons, "bon")} roulette` : "")
    + ` · total ${chf(s.total)}` + (s.pay === "cash" ? ` · donné ${chf(s.given)}` : "") + "</div>";
}
function renderSummary() {
  const s = stats(day), r = statsR(day);
  $("sumDay").textContent = day;
  $("tB").textContent = s.qty;
  $("tM").textContent = chf(s.money);
  const fond = parseAmt(cfg.fond[day]);
  $("tC").textContent = fond === null ? "Fond de caisse à régler dans Bilan" : chf(fond + s.cash + r.cash);
  $("tC").classList.toggle("petit", fond === null);
  $("tT").textContent = chf(s.twint + r.twint);
  const reste = bottlesLeft();
  $("tL").textContent = reste < 0 ? `0 (dépassé de ${-reste})` : reste;
  $("tK").textContent = Math.max(0, couponsLeft());
  $("tBon").textContent = Math.max(0, bonsLeft());
  $("tG").textContent = statsR().lots.gaia;
}

/* ---------- 7. Historique ---------- */

const STATUTS = { attente: "à valider", valide: "validé", refuse: "refusé par le client" };
function detailTirage(s) {   // « Bonbons · 2 paquets », « Bon de 2 CHF · refusé par le client »…
  const gain = s.lot === "gaia" || s.lot === "bon" || s.lot === "bonbons";
  return lotNom(s.lot) + (s.lot === "bonbons" && s.statut === "valide" ? " · " + pluriel(s.packs, "paquet") : "")
    + (gain && s.statut !== "valide" ? " · " + STATUTS[s.statut] : "");
}
function boutonAnnuler(s) {
  return s.void ? (s.kind === "report" || s.kind === "tirage" ? "annulé" : "annulée") : `<button class="mini danger" type="button" data-void="${s.id}">Annuler</button>`;
}
function renderHisto() {
  const roul = mode === "roulette";
  $("hTitle").textContent = (roul ? "Historique roulette" : "Historique bouteilles") + (hAll ? " · les deux jours" : " · " + day);
  $("hBottles").classList.toggle("hidden", roul); $("hRoul").classList.toggle("hidden", !roul);
  $("hNote").textContent = roul
    ? "Annuler une vente de parties retire ses parties. Annuler un tirage rend la partie. Tout reste dans la liste (barré) pour le contrôle."
    : "Une vente annulée reste dans la liste (barrée) mais ne compte plus dans les totaux : tout est gardé pour le contrôle.";
  const ordre = (a, b) => (DAYS.indexOf(a.day) - DAYS.indexOf(b.day)) || (b.ts - a.ts);
  const jour = s => (hAll ? s.day.slice(0, 3) + " " : "") + s.n;
  const tous = [...sales.values()].filter(s => hAll || s.day === day).sort(ordre);
  const vide = cols => `<tr><td colspan="${cols}" class="empty-row">Rien d'enregistré pour l'instant.</td></tr>`;
  if (!roul) {
    const rows = tous.filter(s => s.kind === "bouteille");
    $("hBody").innerHTML = rows.length ? rows.map(s => `<tr class="${s.void ? "void" : ""}"><td>${jour(s)}</td><td>${hhmm(s.ts)}</td><td class="num">${s.qty}</td><td class="num">${s.coupons}</td><td class="num">${s.bons}</td><td>${s.pay === "cash" ? "Cash" : "Twint"}</td><td class="num">${money(s.total)}</td><td class="num">${s.given === null ? "–" : money(s.given)}</td><td class="num">${s.change === null ? "–" : money(s.change)}</td><td>${boutonAnnuler(s)}</td></tr>`).join("") : vide(10);
  } else {
    const rows = tous.filter(s => s.kind === "parties" || s.kind === "tirage");
    $("hRBody").innerHTML = rows.length ? rows.map(s => s.kind === "parties"
      ? `<tr class="${s.void ? "void" : ""}"><td>${jour(s)}</td><td>${hhmm(s.ts)}</td><td>Vente</td><td>${pluriel(s.qty, "partie")}</td><td>${s.pay === "cash" ? "Cash" : "Twint"}</td><td class="num">${money(s.total)}</td><td class="num">${s.given === null ? "–" : money(s.given)}</td><td class="num">${s.change === null ? "–" : money(s.change)}</td><td>${boutonAnnuler(s)}</td></tr>`
      : `<tr class="${s.void ? "void" : ""}"><td>${jour(s)}</td><td>${hhmm(s.ts)}</td><td>Tirage</td><td>${detailTirage(s)}</td><td>–</td><td class="num">–</td><td class="num">–</td><td class="num">–</td><td>${boutonAnnuler(s)}</td></tr>`).join("") : vide(9);
  }
}
function clicAnnuler(e) {   // deux appuis pour annuler (évite les erreurs)
  const b = e.target.closest("[data-void]"); if (!b) return;
  if (b.dataset.armed !== "1") {
    b.dataset.armed = "1"; b.textContent = "Confirmer ?";
    setTimeout(() => { if (b.isConnected) { b.dataset.armed = ""; b.textContent = "Annuler"; } }, 3500);
    return;
  }
  const s = sales.get(b.dataset.void); if (!s) return;
  s.void = true; s.voidTs = Date.now(); pushSale(s); renderAll();
  toast(s.kind === "tirage" ? `Tirage n°${s.n} annulé : la partie est rendue` : s.kind === "report" ? `Report n°${s.n} annulé` : `Vente n°${s.n} annulée`);
}

/* ---------- Mode sans lien : report manuel de la roulette ----------
   Quand le Mac et l'iPad ne sont pas reliés, l'appareil des bouteilles recopie
   ici les chiffres affichés dans la carte « À reporter » de l'appareil de la roulette. */

const CHAMPS_REPORT = [["rpParties", "parties", false], ["rpCash", "cash", true], ["rpTwint", "twint", true],
  ["rpGaia", "gaia", false], ["rpBons", "bons", false], ["rpPacks", "packs", false]];
function lireReport() {
  const v = {}; let erreur = false;
  CHAMPS_REPORT.forEach(([id, k, decimal]) => {
    const brut = $(id).value.trim();
    const n = brut === "" ? 0 : parseAmt(brut);
    if (n === null || n < 0) erreur = true;
    v[k] = n === null ? 0 : (decimal ? n : Math.round(n));
  });
  return { v, erreur, vide: CHAMPS_REPORT.every(([, k]) => !v[k]) };
}
function renderReport() {
  if (!$("vReport")) return;
  $("rpDay").textContent = day; $("rpBonVal").textContent = court(cfg.bonVal);
  const { v, erreur, vide } = lireReport();
  const h = $("rpHint"), attendu = r2(v.parties * cfg.partie), recu = r2(v.cash + v.twint);
  if (erreur) { h.className = "hint bad"; h.textContent = "Un des montants n'est pas un nombre."; }
  else if (!vide && v.parties > 0 && attendu !== recu) { h.className = "hint bad"; h.textContent = `Attention : ${v.parties} × ${money(cfg.partie)} = ${chf(attendu)}, mais ${chf(recu)} reportés. Vérifiez (vous pouvez quand même ajouter).`; }
  else { h.className = "hint"; h.textContent = "Recopiez les chiffres de la carte « À reporter » de l'appareil de la roulette."; }
  $("rpOk").disabled = erreur || vide;
  $("rpOk").textContent = `Ajouter ce report (${day})`;
  const reps = [...sales.values()].filter(s => s.kind === "report" && s.day === day).sort((a, b) => b.ts - a.ts);
  $("rpList").innerHTML = reps.length ? reps.map(s => `<li class="${s.void ? "void" : ""}"><span class="info">n°${s.n} · ${hhmm(s.ts)}</span><span class="lot">${pluriel(s.parties, "partie")} · ${chf(s.cash + s.twint)} · ${s.gaia} Gaïa · ${pluriel(s.bons, "bon")} · ${pluriel(s.packs, "paquet")}</span>${boutonAnnuler(s)}</li>`).join("")
    : `<li class="empty-row">Aucun report aujourd'hui.</li>`;
  const r = live("report").filter(s => s.day === day);
  $("rpTotal").textContent = r.length ? `Total reporté (${day}) : ${pluriel(somme(r, s => s.parties), "partie")} · ${chf(somme(r, s => s.cash + s.twint))} · ${somme(r, s => s.gaia)} Gaïa · ${pluriel(somme(r, s => s.bons), "bon")} · ${pluriel(somme(r, s => s.packs), "paquet")}` : "";
}
function ajouterReport() {
  const { v, erreur, vide } = lireReport();
  if (erreur || vide) return;
  const rep = Object.assign({ id: newId("r"), ts: Date.now(), day, n: nextN(day, "report"), kind: "report", void: false }, v);
  sales.set(rep.id, rep); pushSale(rep);
  CHAMPS_REPORT.forEach(([id]) => { $(id).value = ""; });
  toast(`Report ajouté : ${pluriel(rep.parties, "partie")}, ${chf(rep.cash + rep.twint)}`);
  renderAll();
}
function setRole(r) {   // rôle de CET appareil (gardé sur l'appareil, pas partagé)
  role = r === "roulette" || r === "bouteilles" ? r : "tout";
  try { localStorage.setItem(ROLE_LS, role); } catch (e) {}
  document.querySelectorAll("[data-role-btn]").forEach(b => b.setAttribute("aria-pressed", b.dataset.roleBtn === role));
  $("modePills").classList.toggle("hidden", role !== "tout");
  $("cardReport").classList.toggle("hidden", role !== "roulette");
  setMode(role === "tout" ? mode : role);
}

/* ---------- 8. Bilan ---------- */

function buildCaisses() {
  const hote = $("caisses");
  DAYS.forEach(d => {
    const c = document.createElement("div"); c.className = "card"; c.id = "cs" + d;
    c.innerHTML = `<h2>Caisse · ${d}</h2>
    <div class="kv"><label class="l" for="fond${d}">Fond de caisse au départ (CHF)</label><input class="inp sm num" id="fond${d}" inputmode="decimal" autocomplete="off"></div>
    <div class="kv"><span class="l">Plus : cash des bouteilles</span><span class="r num" id="cv${d}">–</span></div>
    <div class="kv"><span class="l">Plus : cash de la roulette</span><span class="r num" id="cr${d}">–</span></div>
    <div class="kv"><span class="l">Cash qui devrait être en caisse</span><span class="r num" id="ca${d}">–</span></div>
    <div class="kv"><label class="l" for="cpt${d}">Cash compté à la fin (CHF)</label><input class="inp sm num" id="cpt${d}" inputmode="decimal" autocomplete="off"></div>
    <div class="kv"><span class="l">Écart (doit être 0.00)</span><span class="r num" id="ce${d}">–</span></div>
    <div class="kv"><span class="l">Résultat</span><span class="pill" id="cres${d}">à remplir à la fin</span></div>
    <div class="kv"><span class="l">Twint à comparer avec l'app Twint</span><span class="r num" id="ct${d}">–</span></div>`;
    hote.appendChild(c);
    $("fond" + d).addEventListener("input", e => { cfg.fond[d] = e.target.value; pushCfg(); renderBilan(); renderSummary(); });
    $("cpt" + d).addEventListener("input", e => { cfg.compte[d] = e.target.value; pushCfg(); renderBilan(); });
  });
}
function renderCagnotte(hote) {   // carte « Cagnotte totale » (Caisse roulette et Bilan)
  const c = cagnotte();
  hote.innerHTML = `<div class="kv"><span class="l">Ventes de bouteilles</span><span class="r num">${chf(c.bouteilles)}</span></div>
    <div class="kv"><span class="l">Parties de roulette</span><span class="r num plus">+ ${chf(c.roulette)}</span></div>
    <div class="kv"><span class="l">Bonbons offerts par la roue</span><span class="r num moins">− ${chf(c.bonbons)}</span></div>
    <div class="net"><span>Total dans la cagnotte</span><strong class="num">${chf(c.total)}</strong></div>
    <p class="hint">Bouteilles et roulette réunies, les deux jours. Les Gaïa gagnées sortent du stock comme une bouteille vendue ; un bon de ${court(cfg.bonVal)} CHF est déduit quand il est utilisé à la caisse Bouteilles.</p>`;
}
function renderBilan() {
  const rows = DAYS.map(d => [d, stats(d)]).concat([["Total", stats()]]);
  $("bBody").innerHTML = rows.map(([n, s]) => `<tr class="${n === "Total" ? "tot" : ""}"><td>${n}</td><td class="num">${s.n}</td><td class="num">${s.qty}</td><td class="num">${s.cpn}</td><td class="num">${s.bons}</td><td class="num">${money(s.money)}</td><td class="num">${money(s.twint)}</td><td class="num">${money(s.cash)}</td></tr>`).join("");
  const rowsR = DAYS.map(d => [d, statsR(d)]).concat([["Total", statsR()]]);
  $("bRBody").innerHTML = rowsR.map(([n, r]) => `<tr class="${n === "Total" ? "tot" : ""}"><td>${n}</td><td class="num">${r.parties}</td><td class="num">${money(r.money)}</td><td class="num">${money(r.twint)}</td><td class="num">${money(r.cash)}</td><td class="num">${r.tirages}</td><td class="num">${r.refus}</td><td class="num">${r.lots.gaia}</td><td class="num">${r.lots.bon}</td><td class="num">${r.packs}</td><td class="num">${money(r.coutBonbons)}</td></tr>`).join("");
  DAYS.forEach(d => {
    const s = stats(d), r = statsR(d), fond = parseAmt(cfg.fond[d]) || 0, cpt = parseAmt(cfg.compte[d]);
    const attendu = r2(fond + s.cash + r.cash);
    $("cv" + d).textContent = chf(s.cash); $("cr" + d).textContent = chf(r.cash);
    $("ca" + d).textContent = chf(attendu); $("ct" + d).textContent = chf(s.twint + r.twint);
    const pill = $("cres" + d);
    if (cpt === null) { $("ce" + d).textContent = "–"; pill.className = "pill"; pill.textContent = "à remplir à la fin"; }
    else {
      const e = r2(cpt - attendu);
      $("ce" + d).textContent = (e > 0 ? "+" : "") + chf(e);
      if (e === 0) { pill.className = "pill ok"; pill.textContent = "✔ La caisse est juste"; }
      else if (e > 0) { pill.className = "pill bad"; pill.textContent = "Trop d'argent : vérifier les ventes"; }
      else { pill.className = "pill bad"; pill.textContent = "Il manque de l'argent"; }
    }
  });
  renderCagnotte($("cagB"));
  const c = cagnotte(), profit = r2(c.total - cfg.cost);
  const pr = cfg.cost > 0 ? Math.min(1, Math.max(0, c.total / cfg.cost)) : 1;
  $("rBar").style.width = Math.round(pr * 100) + "%";
  $("rProgTxt").textContent = `${money(c.total)} / ${money(cfg.cost)} CHF (${Math.round(pr * 100)}%)`;
  const st = $("rStatus");
  if (profit >= 0) { st.className = "pill ok"; st.textContent = "✔ Rentable : les coûts sont couverts"; $("rNeed").textContent = ""; }
  else {
    st.className = "pill bad"; st.textContent = "Pas encore rentable";
    // Avant : division par zéro si le prix était à 0 (« Infinity bouteilles »)
    $("rNeed").textContent = cfg.price > 0 ? `Encore environ ${Math.ceil(-profit / cfg.price)} bouteille(s) à plein tarif.` : "";
  }
  const res = $("rRes"); res.className = "res " + (profit >= 0 ? "ok" : "bad");
  res.textContent = (profit >= 0 ? "Bénéfice +" : "Perte −") + chf(Math.abs(profit));
  const all = stats(), allR = statsR(), reste = bottlesLeft();
  $("rSold").textContent = `${all.qty} / ${cfg.breakeven}`;
  $("rGaia").textContent = allR.lots.gaia;
  $("rLeft").textContent = reste < 0 ? `0 (dépassé de ${-reste})` : reste; $("rProd").textContent = cfg.produced;
  $("rCoup").textContent = Math.max(0, couponsLeft()); $("rCT").textContent = cfg.couponsTotal;
  $("rBons").textContent = `${allR.lots.bon} / ${all.bons}`;
}
const SETTINGS = [["sPrice", "price", true], ["sCoupon", "coupon", true], ["sCT", "couponsTotal", false], ["sProd", "produced", false],
  ["sBE", "breakeven", false], ["sCost", "cost", true], ["sPartie", "partie", true], ["sBon", "bonVal", true], ["sBonbon", "bonbon", true]];
function fillInputs(force) {
  SETTINGS.forEach(([id, k]) => { const e = $(id); if (force || document.activeElement !== e) e.value = cfg[k]; });
  DAYS.forEach(d => { [["fond", cfg.fond], ["cpt", cfg.compte]].forEach(([p, o]) => { const e = $(p + d); if (force || document.activeElement !== e) e.value = o[d] || ""; }); });
}
function bindSettings() {
  SETTINGS.forEach(([id, k, decimal]) => {
    $(id).addEventListener("input", e => {
      const v = parseAmt(e.target.value);
      if (v === null || v < 0) return;
      cfg[k] = decimal ? v : Math.round(v); pushCfg(); renderAll();
    });
  });
}

/* ---------- 9. Export Excel, sauvegarde, import ---------- */

const ordreChrono = (a, b) => (DAYS.indexOf(a.day) - DAYS.indexOf(b.day)) || (a.ts - b.ts);
function dateDe(ts) { try { return new Date(ts).toLocaleDateString("fr-CH"); } catch (e) { return ""; } }
const HEAD = ["Jour", "N°", "Date", "Heure", "Bouteilles", "Coupons", "Bons roulette", "Paiement", "Total payé (CHF)", "Cash reçu (CHF)", "Monnaie rendue (CHF)", "Statut"];
function allRows() {
  return [...sales.values()].filter(s => s.kind === "bouteille").sort(ordreChrono).map(s =>
    [s.day, s.n, dateDe(s.ts), hhmm(s.ts), s.qty, s.coupons, s.bons, s.pay === "cash" ? "Cash" : "Twint", s.total, s.given === null ? "" : s.given, s.change === null ? "" : s.change, s.void ? "Annulée" : "OK"]);
}
const HEAD_R = ["Jour", "N°", "Date", "Heure", "Type", "Parties", "Lot gagné", "Gain", "Paquets de bonbons", "Paiement", "Total payé (CHF)", "Cash reçu (CHF)", "Monnaie rendue (CHF)", "Statut"];
function allRowsR() {
  return [...sales.values()].filter(s => s.kind !== "bouteille").sort(ordreChrono).map(s => s.kind === "parties"
    ? [s.day, s.n, dateDe(s.ts), hhmm(s.ts), "Vente de parties", s.qty, "", "", "", s.pay === "cash" ? "Cash" : "Twint", s.total, s.given === null ? "" : s.given, s.change === null ? "" : s.change, s.void ? "Annulée" : "OK"]
    : s.kind === "report"
    ? [s.day, s.n, dateDe(s.ts), hhmm(s.ts), "Report manuel", s.parties, `${s.gaia} Gaïa, ${pluriel(s.bons, "bon")}`, "validé", s.packs || "", `Cash ${money(s.cash)} / Twint ${money(s.twint)}`, r2(s.cash + s.twint), s.cash, "", s.void ? "Annulé" : "OK"]
    : [s.day, s.n, dateDe(s.ts), hhmm(s.ts), "Tirage", "", lotNom(s.lot), STATUTS[s.statut], s.statut === "valide" && s.packs ? s.packs : "", "", "", "", "", s.void ? "Annulé (lancé par erreur)" : "OK"]);
}
function bilanAoa() {
  const a = [["Gaïa — Bilan des ventes"], [], ["Bouteilles", "Ventes", "Bouteilles", "Coupons", "Bons roulette", "Encaissé (CHF)", "dont Twint (CHF)", "dont Cash (CHF)"]];
  DAYS.map(d => [d, stats(d)]).concat([["Total", stats()]]).forEach(([n, s]) => a.push([n, s.n, s.qty, s.cpn, s.bons, s.money, s.twint, s.cash]));
  a.push([], ["Roulette", "Parties vendues", "Encaissé (CHF)", "dont Twint (CHF)", "dont Cash (CHF)", "Tirages", "Gains refusés", "Gaïa offertes", "Bons donnés", "Paquets de bonbons", "Coût bonbons (CHF)"]);
  DAYS.map(d => [d, statsR(d)]).concat([["Total", statsR()]]).forEach(([n, r]) => a.push([n, r.parties, r.money, r.twint, r.cash, r.tirages, r.refus, r.lots.gaia, r.lots.bon, r.packs, r.coutBonbons]));
  a.push([], ["Caisse (cash)", "Vendredi", "Samedi"]);
  const g = d => { const s = stats(d), r = statsR(d), f = parseAmt(cfg.fond[d]) || 0, c = parseAmt(cfg.compte[d]), att = r2(f + s.cash + r.cash);
    return { f, b: s.cash, r: r.cash, att, c, e: c === null ? "" : r2(c - att), t: r2(s.twint + r.twint) }; };
  const V = g("Vendredi"), S = g("Samedi");
  a.push(["Fond de caisse au départ", V.f, S.f], ["Cash des bouteilles", V.b, S.b], ["Cash de la roulette", V.r, S.r], ["Cash attendu en caisse", V.att, S.att],
    ["Cash compté à la fin", V.c === null ? "" : V.c, S.c === null ? "" : S.c], ["Écart", V.e, S.e], ["Twint (à comparer avec l'app)", V.t, S.t]);
  const c = cagnotte(), profit = r2(c.total - cfg.cost);
  a.push([], ["Cagnotte"], ["Ventes de bouteilles (CHF)", c.bouteilles], ["Parties de roulette (CHF)", c.roulette], ["Bonbons offerts (CHF)", -c.bonbons], ["Total dans la cagnotte (CHF)", c.total],
    [], ["Rentabilité"], ["Coûts totaux à couvrir (CHF)", cfg.cost], [profit >= 0 ? "Bénéfice (CHF)" : "Perte (CHF)", profit], ["Bouteilles vendues", stats().qty],
    ["Gaïa offertes par la roue", statsR().lots.gaia], ["Seuil de rentabilité (bouteilles)", cfg.breakeven], ["Bouteilles produites", cfg.produced], [],
    ["Réglages"], ["Prix d'une bouteille (CHF)", cfg.price], ["Réduction par coupon (CHF)", cfg.coupon], ["Coupons au total", cfg.couponsTotal],
    ["Prix d'une partie de roue (CHF)", cfg.partie], ["Valeur d'un bon roulette (CHF)", cfg.bonVal], ["Prix d'un paquet de bonbons (CHF)", cfg.bonbon]);
  return a;
}
function saveFile(nom, donnees, type) {   // fait télécharger un fichier (ordinateur et iPad)
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([donnees], { type })); a.download = nom;
  document.body.appendChild(a); a.click();
  setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1500);
}
const stamp = () => { const d = new Date(), p = n => String(n).padStart(2, "0"); return d.getFullYear() + "-" + p(d.getMonth() + 1) + "-" + p(d.getDate()) + "_" + p(d.getHours()) + "h" + p(d.getMinutes()); };
function exportXlsx() {
  try {
    if (!window.XLSX) {   // module Excel absent : on fait un fichier CSV
      const csv = "﻿" + [HEAD].concat(allRows(), [[]], [HEAD_R], allRowsR()).map(r => r.join(";")).join("\n");
      saveFile("Gaia_ventes.csv", csv, "text/csv"); return;
    }
    const wb = XLSX.utils.book_new();
    const ws = XLSX.utils.aoa_to_sheet([HEAD].concat(allRows())); ws["!cols"] = [10, 5, 12, 8, 11, 9, 13, 10, 16, 14, 18, 10].map(w => ({ wch: w }));
    XLSX.utils.book_append_sheet(wb, ws, "Ventes");
    const wr = XLSX.utils.aoa_to_sheet([HEAD_R].concat(allRowsR())); wr["!cols"] = [10, 5, 12, 8, 16, 8, 18, 20, 18, 10, 16, 14, 18, 22].map(w => ({ wch: w }));
    XLSX.utils.book_append_sheet(wb, wr, "Roulette");
    const wbil = XLSX.utils.aoa_to_sheet(bilanAoa()); wbil["!cols"] = [34, 16, 16, 16, 16, 16, 16, 16, 18, 18].map(w => ({ wch: w }));
    XLSX.utils.book_append_sheet(wb, wbil, "Bilan");
    saveFile("Gaia_ventes_" + stamp() + ".xlsx", XLSX.write(wb, { type: "array", bookType: "xlsx" }), "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet");
    toast("Fichier Excel prêt");
  } catch (e) { toast("Le téléchargement n'a pas fonctionné : utilisez « Copier »."); }
}
async function copyData() {
  const tsv = [HEAD].concat(allRows(), [[]], [HEAD_R], allRowsR()).map(r => r.join("\t")).join("\n");
  const ta = $("copyArea"); ta.value = tsv;
  try { await navigator.clipboard.writeText(tsv); toast("Copié : collez dans Excel ou Google Sheets"); ta.classList.add("hidden"); }
  catch (e) { ta.classList.remove("hidden"); ta.focus(); ta.select(); toast("Sélectionnez le texte et copiez-le"); }
}
function exportBackup() {
  const data = JSON.stringify({ app: "gaia-caisse", version: 2, exportedAt: new Date().toISOString(), cfg, sales: [...sales.values()] }, null, 1);
  saveFile("Gaia_sauvegarde_" + stamp() + ".json", data, "application/json");
  toast("Sauvegarde prête");
}
function importBackup(fichier) {
  const rd = new FileReader();
  rd.onload = () => {
    try {
      const o = JSON.parse(rd.result);
      if (!o || o.app !== "gaia-caisse" || !Array.isArray(o.sales)) throw new Error("format");
      let ajoutes = 0, annules = 0;
      o.sales.forEach(x => {
        const c = cleanSale(x); if (!c) return;
        const l = sales.get(c.id);
        if (!l) { sales.set(c.id, c); pushSale(c); ajoutes++; }
        else if (c.void && !l.void) { l.void = true; l.voidTs = c.voidTs; pushSale(l); annules++; }
      });
      if (o.cfg) {
        DAYS.forEach(d => {
          if (!cfg.fond[d] && o.cfg.fond && o.cfg.fond[d]) cfg.fond[d] = String(o.cfg.fond[d]);
          if (!cfg.compte[d] && o.cfg.compte && o.cfg.compte[d]) cfg.compte[d] = String(o.cfg.compte[d]);
        });
        pushCfg(); fillInputs(true);
      }
      saveLocal(); renderAll();
      // Roulette importée ET reportée à la main le même jour = comptée deux fois
      const joursRoulette = new Set(o.sales.filter(x => x && (x.kind === "parties" || x.kind === "tirage")).map(x => x.day));
      const doublon = live("report").some(r => joursRoulette.has(r.day));
      toast(`${ajoutes} enregistrement(s) ajouté(s)` + (annules ? `, ${annules} annulation(s) reprise(s)` : "")
        + (doublon ? ". Attention : la roulette de ce jour a aussi été reportée à la main. Annulez les reports (onglet Report roulette) pour ne pas la compter deux fois." : ""), doublon ? 9000 : 3000);
    } catch (e) { toast("Ce fichier n'est pas une sauvegarde Gaïa."); }
  };
  rd.readAsText(fichier);
}

/* ---------- 10. Mode, onglets, jour, démarrage ---------- */

const ONGLETS = {   // onglet → [vue, mode] (null = commun aux deux modes)
  vente: ["vVenteWrap", "bouteilles"], report: ["vReport", "bouteilles"], roue: ["vRoue", "roulette"], caisseR: ["vCaisseR", "roulette"],
  histo: ["vHisto", null], bilan: ["vBilan", null]
};
function renderAll() {
  renderVente(); renderLast(); renderSummary(); renderReport();
  if (typeof renderRoulette === "function") renderRoulette();
  if (tab === "histo") renderHisto();
  if (tab === "bilan") renderBilan();
}
function setTab(t) {
  if (!ONGLETS[t]) t = mode === "roulette" ? "roue" : "vente";
  tab = t;
  Object.keys(ONGLETS).forEach(k => $(ONGLETS[k][0]).classList.toggle("hidden", k !== t));
  document.querySelectorAll(".tabs [data-tab]").forEach(b => b.setAttribute("aria-selected", b.dataset.tab === t));
  renderAll();
  if (t === "vente" && form.pay === "cash") focusSiSouris($("given"));
  window.scrollTo({ top: 0 });
}
function setMode(m) {
  if (role !== "tout") m = role;   // mode sans lien : l'appareil reste sur son rôle
  mode = m === "roulette" ? "roulette" : "bouteilles"; saveLocal();
  $("mBouteilles").setAttribute("aria-pressed", mode === "bouteilles"); $("mRoulette").setAttribute("aria-pressed", mode === "roulette");
  // L'onglet « Report roulette » n'existe que sur l'appareil des bouteilles en mode sans lien
  document.querySelectorAll(".tabs [data-mode]").forEach(b => { b.hidden = b.dataset.mode !== mode || (!!b.dataset.role && b.dataset.role !== role); });
  document.body.classList.toggle("mode-roulette", mode === "roulette");
  const t = ONGLETS[tab];
  setTab(t && t[1] && t[1] !== mode ? (mode === "roulette" ? "roue" : "vente") : tab);
}
function setDay(d) {
  day = d; saveLocal();
  DAYS.forEach(x => $("d" + x).setAttribute("aria-pressed", x === d));
  resetForm(); if (typeof resetFormR === "function") resetFormR();
  verifierJour(); renderAll();
}
function verifierJour() {   // rappel si le jour choisi ne correspond pas au jour réel (vendredi ou samedi)
  const vrai = ({ 5: "Vendredi", 6: "Samedi" })[new Date().getDay()];
  const w = $("dayWarn");
  if (!vrai || vrai === day) { w.classList.add("hidden"); return; }
  $("dayWarnTxt").textContent = `Attention : nous sommes ${vrai.toLowerCase()}, mais la caisse est réglée sur ${day}.`;
  $("dayWarnBtn").textContent = "Passer à " + vrai; $("dayWarnBtn").dataset.day = vrai;
  w.classList.remove("hidden");
}
function init() {
  loadLocal();
  buildQuick($("quick"), [5, 10, 20, 50, 100, 200], () => formState().total, v => { form.given = v; syncGiven(); focusSiSouris($("given")); });
  buildCaisses(); bindSettings(); fillInputs(true);
  DAYS.forEach(d => $("d" + d).addEventListener("click", () => setDay(d)));
  $("mBouteilles").addEventListener("click", () => setMode("bouteilles"));
  $("mRoulette").addEventListener("click", () => setMode("roulette"));
  document.querySelectorAll(".tabs [data-tab]").forEach(b => b.addEventListener("click", () => setTab(b.dataset.tab)));
  $("dayWarnBtn").addEventListener("click", e => setDay(e.target.dataset.day));
  $("hAll").addEventListener("change", e => { hAll = e.target.checked; renderHisto(); });
  $("hBody").addEventListener("click", clicAnnuler); $("hRBody").addEventListener("click", clicAnnuler);
  // Compteurs de la vente : une réduction (coupon ou bon) par bouteille au plus
  $("qMinus").addEventListener("click", () => { form.qty = Math.max(1, form.qty - 1); form.bons = Math.min(form.bons, form.qty); form.coupons = Math.min(form.coupons, form.qty - form.bons); renderVente(); });
  $("qPlus").addEventListener("click", () => { form.qty = Math.min(99, form.qty + 1); renderVente(); });
  $("cMinus").addEventListener("click", () => { form.coupons = Math.max(0, form.coupons - 1); renderVente(); });
  $("cPlus").addEventListener("click", () => { form.coupons = Math.min(form.qty - form.bons, form.coupons + 1); renderVente(); });
  $("bMinus").addEventListener("click", () => { form.bons = Math.max(0, form.bons - 1); renderVente(); });
  $("bPlus").addEventListener("click", () => { form.bons = Math.min(form.qty - form.coupons, form.bons + 1); renderVente(); });
  $("payCash").addEventListener("click", () => { form.pay = "cash"; renderVente(); focusSiSouris($("given")); });
  $("payTwint").addEventListener("click", () => { form.pay = "twint"; renderVente(); });
  $("given").addEventListener("input", e => { form.given = e.target.value; renderVente(); });
  $("okBtn").addEventListener("click", submitSale);
  // Touche Entrée : valide la vente affichée
  document.addEventListener("keydown", e => {
    if (e.key !== "Enter" || (tab !== "vente" && tab !== "caisseR")) return;
    const t = e.target, champ = tab === "vente" ? "given" : "rGiven", bouton = tab === "vente" ? "okBtn" : "rOkBtn";
    if (t && t.tagName === "BUTTON" && t.id !== bouton) return;
    if (t && (t.tagName === "INPUT" || t.tagName === "TEXTAREA") && t.id !== champ) return;
    e.preventDefault();
    if (tab === "vente") submitSale(); else if (typeof submitParties === "function") submitParties();
  });
  $("xlsBtn").addEventListener("click", exportXlsx);
  $("copyBtn").addEventListener("click", copyData);
  $("bkBtn").addEventListener("click", exportBackup);
  $("impBtn").addEventListener("click", () => $("impFile").click());
  $("impFile").addEventListener("change", e => { const f = e.target.files[0]; if (f) importBackup(f); e.target.value = ""; });
  $("codeOk").addEventListener("click", validerCode);
  $("codeInp").addEventListener("keydown", e => { if (e.key === "Enter") { e.preventDefault(); validerCode(); } });
  // Mode sans lien : rôle de l'appareil et report manuel de la roulette
  document.querySelectorAll("[data-role-btn]").forEach(b => b.addEventListener("click", () => { setRole(b.dataset.roleBtn); toast(role === "tout" ? "Cet appareil fait tout (normal)" : role === "roulette" ? "Cet appareil fait la roulette" : "Cet appareil fait les bouteilles et le report de la roulette"); }));
  CHAMPS_REPORT.forEach(([id]) => $(id).addEventListener("input", renderReport));
  $("rpOk").addEventListener("click", ajouterReport);
  $("rpList").addEventListener("click", clicAnnuler);
  if (typeof initRoulette === "function") initRoulette();
  DAYS.forEach(x => $("d" + x).setAttribute("aria-pressed", x === day));
  verifierJour();
  setRole(role);
  initHorsLigne(); syncUI(); initMac();
}
