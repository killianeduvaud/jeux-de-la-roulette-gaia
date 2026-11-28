"use strict";
/* ==========================================================================
   CAISSE GAÏA — une seule caisse pour les bouteilles et les parties de roue
   --------------------------------------------------------------------------
   Ce fichier :
   - garde tous les enregistrements dans le navigateur de l'appareil
     (marche sans internet) ;
   - une vente peut contenir des bouteilles, des parties de roue, ou les deux ;
   - le bouton « Gaïa gagnée » enregistre une bouteille offerte par la roue
     (elle sort du stock, sans argent) ;
   - calcule les totaux, l'historique, le bilan et les exports Excel.
   L'écran de la roue est dans js/roulette.js, la liste des lots dans js/lots.js.
   ========================================================================== */

/* ---------- 1. Réglages et état ---------- */

const DAYS = ["Vendredi", "Samedi"];
const LS = "gaia_caisse_v1";   // nom de la sauvegarde dans le navigateur (inchangé : on retrouve les anciennes ventes)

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
  fond: { Vendredi: "", Samedi: "" },   // fond de caisse au départ
  compte: { Vendredi: "", Samedi: "" }  // cash compté à la fin
};

let cfg = copie(DEF);
const sales = new Map();   // tous les enregistrements, rangés par identifiant
let day = DAYS[0];         // jour choisi en haut
let tab = "vente";         // onglet affiché
let lastId = null;         // dernier enregistrement (carte « Dernière vente »)
let hAll = false;          // historique : les deux jours
const FORM_VIDE = { qty: 1, parties: 0, coupons: 0, bons: 0, don: "", pay: "cash", given: "" };   // don : texte tapé (montant libre)
let form = copie(FORM_VIDE);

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
function deuxAppuis(b, texte, action) {   // 1er appui : « Confirmer ? », 2e appui : on fait l'action (évite les erreurs)
  if (b.dataset.armed !== "1") {
    b.dataset.avant = b.textContent;
    b.dataset.armed = "1"; b.textContent = texte;
    setTimeout(() => { if (b.isConnected && b.dataset.armed === "1") { b.dataset.armed = ""; b.textContent = b.dataset.avant; } }, 3500);
    return;
  }
  b.dataset.armed = ""; b.textContent = b.dataset.avant; action();
}

/* ---------- 3. Nettoyage des données ----------
   Chaque enregistrement lu (appareil ou fichier de sauvegarde) passe ici :
   on ne garde que des valeurs propres. L'identifiant est vérifié car il est
   placé dans la page : un fichier modifié ne peut pas y glisser de code.
   Deux sortes d'enregistrements :
   - « bouteille » : une vente (bouteilles, parties de roue et/ou don de soutien) ;
   - « gaia » : une Gaïa gagnée à la roue, remise au client.
   Les enregistrements de l'ancienne version (roue séparée) sont ignorés. */

const ID_OK = /^[A-Za-z0-9_-]{1,60}$/;
function cleanSale(o) {
  if (!o || typeof o !== "object") return null;
  if (!DAYS.includes(o.day) || typeof o.id !== "string" || !ID_OK.test(o.id)) return null;
  const num = v => Number.isFinite(Number(v)) ? Number(v) : 0;
  const ent = v => Math.max(0, Math.round(num(v)));
  const base = { id: o.id, ts: num(o.ts), day: o.day, n: ent(o.n), void: o.void === true, voidTs: o.voidTs ? num(o.voidTs) : null };
  if (o.kind === "gaia") return Object.assign(base, { kind: "gaia" });
  if (o.kind !== undefined && o.kind !== "bouteille") return null;
  const pay = o.pay === "twint" ? "twint" : "cash";
  return Object.assign(base, { kind: "bouteille", qty: ent(o.qty), parties: ent(o.parties), coupons: ent(o.coupons), bons: ent(o.bons), don: Math.max(0, r2(num(o.don))),
    pay, total: r2(num(o.total)),
    given: pay === "cash" && o.given !== null && o.given !== undefined ? r2(num(o.given)) : null,
    change: pay === "cash" && o.change !== null && o.change !== undefined ? r2(num(o.change)) : null,
    price: num(o.price) || null, couponVal: num(o.couponVal) || null, bonVal: num(o.bonVal) || null, partieVal: num(o.partieVal) || null });
}
function mergeCfg(src) {
  src = src && typeof src === "object" ? src : {};
  const c = Object.assign(copie(DEF), src, { fond: Object.assign({}, DEF.fond, src.fond), compte: Object.assign({}, DEF.compte, src.compte) });
  for (const k of ["price", "coupon", "couponsTotal", "produced", "breakeven", "cost", "partie", "bonVal"]) {
    const v = Number(c[k]); c[k] = Number.isFinite(v) && v >= 0 ? v : DEF[k];
  }
  return c;
}

/* ---------- 4. Sauvegarde sur cet appareil ---------- */

function saveLocal() {
  try { localStorage.setItem(LS, JSON.stringify({ cfg, sales: [...sales.values()], day, lastId })); } catch (e) {}
}
function loadLocal() {
  try {
    const raw = localStorage.getItem(LS); if (!raw) return;
    const s = JSON.parse(raw);
    if (s.cfg) cfg = mergeCfg(s.cfg);
    (s.sales || []).forEach(o => { const c = cleanSale(o); if (c) sales.set(c.id, c); });
    if (DAYS.includes(s.day)) day = s.day;
    lastId = typeof s.lastId === "string" ? s.lastId : null;
  } catch (e) {}
}
function ajouter(s) { sales.set(s.id, s); lastId = s.id; saveLocal(); }

/* ---------- 5. Calculs ---------- */

const live = kind => [...sales.values()].filter(s => !s.void && s.kind === kind);
const somme = (a, f) => r2(a.reduce((t, s) => t + f(s), 0));
const argentRoue = s => r2(s.parties * (s.partieVal || cfg.partie));   // part de la vente qui vient de la roue

function stats(d) {     // d = un jour, ou rien pour les deux jours
  const a = live("bouteille").filter(s => !d || s.day === d);
  const money = somme(a, s => s.total), roue = somme(a, argentRoue), dons = somme(a, s => s.don);
  return { n: a.length, qty: somme(a, s => s.qty), parties: somme(a, s => s.parties), cpn: somme(a, s => s.coupons), bons: somme(a, s => s.bons),
    money, roue, dons, bouteilles: r2(money - roue - dons),
    twint: somme(a, s => s.pay === "twint" ? s.total : 0), cash: somme(a, s => s.pay === "cash" ? s.total : 0),
    gaia: live("gaia").filter(s => !d || s.day === d).length };
}
// Bouteilles : prix − réductions (jamais négatif) ; puis on ajoute les parties de roue et le don
const totalFor = (q, p, c, b, don) => r2(Math.max(0, r2(q * cfg.price - c * cfg.coupon - b * cfg.bonVal)) + p * cfg.partie + (don || 0));
const couponsLeft = () => cfg.couponsTotal - stats().cpn;
const bottlesLeft = () => { const s = stats(); return cfg.produced - s.qty - s.gaia; };   // les Gaïa gagnées sortent du stock
const nextN = (d, kind) => 1 + [...sales.values()].filter(s => s.day === d && s.kind === kind).reduce((m, s) => Math.max(m, s.n), 0);

/* ---------- 6. Onglet Caisse ---------- */

function formState() {
  const donLu = form.don.trim() === "" ? 0 : parseAmt(form.don);   // null = pas un montant
  const don = donLu === null ? 0 : donLu;
  const total = totalFor(form.qty, form.parties, form.coupons, form.bons, don);
  const g = parseAmt(form.given), left = couponsLeft();
  let hint = "", ok = true;
  if (donLu === null) { ok = false; hint = "Le don n'est pas un montant : tapez par exemple 2 ou 2.50."; }
  else if (form.qty + form.parties === 0 && don === 0) { ok = false; hint = "Ajoutez une bouteille, une partie de roue ou un don."; }
  else if (form.coupons + form.bons > form.qty) { ok = false; hint = "Une réduction par bouteille : pas plus de coupons et de bons que de bouteilles."; }
  else if (form.coupons > left) { ok = false; hint = `Il ne reste que ${Math.max(0, left)} coupon(s).`; }
  // Rien à payer (réductions = prix) : pas besoin de taper un montant
  if (form.pay === "cash" && total > 0 && (g === null || g < total)) ok = false;
  return { total, g, left, hint, ok, don, donLu };
}
function renderVente() {
  const f = formState();
  $("qty").textContent = form.qty; $("parties").textContent = form.parties;
  $("cpn").textContent = form.coupons; $("bon").textContent = form.bons;
  $("bPrix").textContent = money(cfg.price); $("rPrix").textContent = money(cfg.partie);
  $("cpnVal").textContent = money(cfg.coupon); $("bonVal").textContent = money(cfg.bonVal);
  $("reducBox").classList.toggle("hidden", form.qty === 0); $("reducOff").classList.toggle("hidden", form.qty > 0);
  $("total").textContent = chf(f.total);
  const morceaux = [];
  if (form.qty) morceaux.push(`${pluriel(form.qty, "bouteille")} × ${money(cfg.price)}`
    + (form.coupons ? ` − ${pluriel(form.coupons, "coupon")} × ${money(cfg.coupon)}` : "")
    + (form.bons ? ` − ${pluriel(form.bons, "bon")} × ${money(cfg.bonVal)}` : ""));
  if (form.parties) morceaux.push(`${pluriel(form.parties, "partie")} × ${money(cfg.partie)}`);
  if (f.don) morceaux.push(`don ${money(f.don)}`);
  const dh = $("donHint");
  dh.textContent = f.donLu === null ? "Ce n'est pas un montant : tapez par exemple 2 ou 2.50." : "Le client donne ce qu'il veut, en plus de son achat ou tout seul.";
  dh.className = "hint" + (f.donLu === null ? " bad" : "");
  document.querySelectorAll("#donQuick .chip").forEach(b => b.setAttribute("aria-pressed", Number(b.dataset.don) === f.don && f.donLu !== null));
  $("totalSub").textContent = morceaux.join(" + ");
  const ch = $("cpnHint"); ch.textContent = `${Math.max(0, f.left)} coupon(s) restant(s) sur ${cfg.couponsTotal}`; ch.className = "hint";
  $("payCash").setAttribute("aria-pressed", form.pay === "cash"); $("payTwint").setAttribute("aria-pressed", form.pay === "twint");
  $("cashBox").classList.toggle("hidden", form.pay !== "cash");
  const box = $("change"), t = $("chT"), v = $("chV");
  if (f.total === 0) { box.className = "change ok"; t.textContent = "Réductions = prix"; v.textContent = "Rien à payer"; }
  else if (f.g === null) { box.className = "change"; t.textContent = "Tapez le montant donné"; v.textContent = "–"; }
  else if (f.g >= f.total) { box.className = "change ok"; t.textContent = f.g === f.total ? "Compte juste" : "À rendre au client"; v.textContent = f.g === f.total ? "Rien à rendre" : chf(f.g - f.total); }
  else { box.className = "change bad"; t.textContent = "Pas assez : il manque"; v.textContent = chf(f.total - f.g); }
  const okb = $("okBtn"); okb.disabled = !f.ok;
  okb.textContent = form.pay === "twint" ? `Valider · Twint ${chf(f.total)}` : "Valider la vente";
  const oh = $("okHint");
  if (f.hint) { oh.textContent = f.hint; oh.className = "hint center bad"; }
  else { oh.textContent = !f.ok && form.pay === "cash" && f.g === null ? "Entrée valide la vente une fois le montant tapé." : ""; oh.className = "hint center"; }
}
function buildQuick(hote, montants, total, regler) {  // boutons de montants rapides : Exact, 5, 10…
  hote.textContent = "";
  const mk = (txt, fn) => { const b = document.createElement("button"); b.type = "button"; b.className = "chip"; b.textContent = txt; b.addEventListener("click", fn); hote.appendChild(b); };
  mk("Exact", () => regler(String(total())));
  montants.forEach(n => mk(String(n), () => regler(String(n))));
}
function syncGiven() { $("given").value = form.given; $("don").value = form.don; renderVente(); }
function resetForm() { form = copie(FORM_VIDE); syncGiven(); }
function submitSale() {
  const f = formState(); if (!f.ok) return;
  const cash = form.pay === "cash", donne = f.total === 0 ? 0 : f.g;
  ajouter({ id: newId("s"), ts: Date.now(), day, n: nextN(day, "bouteille"), kind: "bouteille",
    qty: form.qty, parties: form.parties, coupons: form.coupons, bons: form.bons, don: f.don, pay: form.pay, total: f.total,
    given: cash ? donne : null, change: cash ? r2(donne - f.total) : null, void: false,
    price: cfg.price, couponVal: cfg.coupon, bonVal: cfg.bonVal, partieVal: cfg.partie });
  resetForm(); renderAll();
  focusSiSouris($("given"));
}
function gaiaGagnee() {   // bouton spécial : une Gaïa gagnée à la roue est remise au client
  ajouter({ id: newId("g"), ts: Date.now(), day, n: nextN(day, "gaia"), kind: "gaia", void: false });
  toast("Gaïa gagnée enregistrée : 1 bouteille sortie du stock");
  renderAll();
}
function contenu(s) {   // « 2 bouteilles · 1 partie »
  return [s.qty ? pluriel(s.qty, "bouteille") : "", s.parties ? pluriel(s.parties, "partie") + " de roue" : "", s.don ? "don " + chf(s.don) : ""].filter(Boolean).join(" · ");
}
function renderLast() {
  const e = $("last"), s = sales.get(lastId);
  if (!s || s.void) {
    e.className = "last empty";
    e.innerHTML = '<div class="t">Dernière vente</div><div class="s">' + (s && s.void ? "La dernière vente a été annulée." : "Aucune vente pour l'instant.") + "</div>";
    return;
  }
  e.className = "last";
  if (s.kind === "gaia") {
    e.innerHTML = `<div class="t">Gaïa gagnée à la roue</div><div class="v">Bouteille offerte</div><div class="s">G${s.n} (${s.day}) · ${hhmm(s.ts)} · rien à encaisser</div>`;
    return;
  }
  const principal = s.pay === "cash"
    ? (s.change > 0 ? `<div class="t">Rendre au client</div><div class="v num">${chf(s.change)}</div>` : `<div class="t">Cash</div><div class="v num">${s.total === 0 ? "Rien à payer" : "Compte juste"}</div>`)
    : `<div class="t">Twint</div><div class="v num">${chf(s.total)}</div>`;
  e.innerHTML = principal + `<div class="s">Vente n°${s.n} (${s.day}) · ${contenu(s)}`
    + (s.coupons ? ` · ${pluriel(s.coupons, "coupon")}` : "") + (s.bons ? ` · ${pluriel(s.bons, "bon")} roulette` : "")
    + ` · total ${chf(s.total)}` + (s.pay === "cash" ? ` · donné ${chf(s.given)}` : "") + "</div>";
}
function renderSummary() {
  const s = stats(day);
  $("sumDay").textContent = day;
  $("tB").textContent = s.qty; $("tP").textContent = s.parties;
  $("tM").textContent = chf(s.money);
  const fond = parseAmt(cfg.fond[day]);
  $("tC").textContent = fond === null ? "Fond de caisse à régler dans Bilan" : chf(fond + s.cash);
  $("tC").classList.toggle("petit", fond === null);
  $("tT").textContent = chf(s.twint);
  $("tG").textContent = s.gaia;
  $("gaiaN").textContent = s.gaia ? `${pluriel(s.gaia, "Gaïa gagnée")} ${day.toLowerCase()}` : `Aucune Gaïa gagnée ${day.toLowerCase()}`;
  const reste = bottlesLeft();
  $("tL").textContent = reste < 0 ? `0 (dépassé de ${-reste})` : reste;
  $("tK").textContent = Math.max(0, couponsLeft());
}

/* ---------- 7. Historique ---------- */

function boutonAnnuler(s) {
  return s.void ? "annulée" : `<button class="mini danger" type="button" data-void="${s.id}">Annuler</button>`;
}
function renderHisto() {
  $("hTitle").textContent = "Historique" + (hAll ? " · les deux jours" : " · " + day);
  const ordre = (a, b) => (DAYS.indexOf(a.day) - DAYS.indexOf(b.day)) || (b.ts - a.ts);
  const jour = s => (hAll ? s.day.slice(0, 3) + " " : "") + (s.kind === "gaia" ? "G" : "") + s.n;
  const rows = [...sales.values()].filter(s => hAll || s.day === day).sort(ordre);
  $("hBody").innerHTML = rows.length ? rows.map(s => s.kind === "gaia"
    ? `<tr class="${s.void ? "void" : ""}"><td>${jour(s)}</td><td>${hhmm(s.ts)}</td><td colspan="9">Gaïa gagnée à la roue · 1 bouteille offerte</td><td>${boutonAnnuler(s)}</td></tr>`
    : `<tr class="${s.void ? "void" : ""}"><td>${jour(s)}</td><td>${hhmm(s.ts)}</td><td class="num">${s.qty}</td><td class="num">${s.parties}</td><td class="num">${s.coupons}</td><td class="num">${s.bons}</td><td class="num">${s.don ? money(s.don) : "–"}</td><td>${s.pay === "cash" ? "Cash" : "Twint"}</td><td class="num">${money(s.total)}</td><td class="num">${s.given === null ? "–" : money(s.given)}</td><td class="num">${s.change === null ? "–" : money(s.change)}</td><td>${boutonAnnuler(s)}</td></tr>`).join("")
    : `<tr><td colspan="12" class="empty-row">Rien d'enregistré pour l'instant.</td></tr>`;
}
function clicAnnuler(e) {
  const b = e.target.closest("[data-void]"); if (!b) return;
  deuxAppuis(b, "Confirmer ?", () => {
    const s = sales.get(b.dataset.void); if (!s) return;
    s.void = true; s.voidTs = Date.now(); saveLocal(); renderAll();
    toast(s.kind === "gaia" ? `Gaïa gagnée G${s.n} annulée` : `Vente n°${s.n} annulée`);
  });
}

/* ---------- 8. Bilan ---------- */

function pushCfg() { saveLocal(); }   // un réglage a changé
function buildCaisses() {
  const hote = $("caisses");
  DAYS.forEach(d => {
    const c = document.createElement("div"); c.className = "card"; c.id = "cs" + d;
    c.innerHTML = `<h2>Caisse · ${d}</h2>
    <div class="kv"><label class="l" for="fond${d}">Fond de caisse au départ (CHF)</label><input class="inp sm num" id="fond${d}" inputmode="decimal" autocomplete="off"></div>
    <div class="kv"><span class="l">Plus : cash encaissé</span><span class="r num" id="cv${d}">–</span></div>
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
function renderCagnotte(hote) {
  const s = stats();
  hote.innerHTML = `<div class="kv"><span class="l">Bouteilles (après coupons et bons)</span><span class="r num">${chf(s.bouteilles)}</span></div>
    <div class="kv"><span class="l">Parties de roue</span><span class="r num plus">+ ${chf(s.roue)}</span></div>
    <div class="kv"><span class="l">Dons de soutien</span><span class="r num plus">+ ${chf(s.dons)}</span></div>
    <div class="net"><span>Total dans la cagnotte</span><strong class="num">${chf(s.money)}</strong></div>
    <p class="hint">Les deux jours réunis. Les Gaïa gagnées sortent du stock sans argent ; un bon de ${court(cfg.bonVal)} CHF est déduit quand il est utilisé.</p>`;
}
function renderBilan() {
  const rows = DAYS.map(d => [d, stats(d)]).concat([["Total", stats()]]);
  $("bBody").innerHTML = rows.map(([n, s]) => `<tr class="${n === "Total" ? "tot" : ""}"><td>${n}</td><td class="num">${s.n}</td><td class="num">${s.qty}</td><td class="num">${s.parties}</td><td class="num">${s.cpn}</td><td class="num">${s.bons}</td><td class="num">${s.gaia}</td><td class="num">${money(s.dons)}</td><td class="num">${money(s.money)}</td><td class="num">${money(s.twint)}</td><td class="num">${money(s.cash)}</td></tr>`).join("");
  DAYS.forEach(d => {
    const s = stats(d), fond = parseAmt(cfg.fond[d]) || 0, cpt = parseAmt(cfg.compte[d]);
    const attendu = r2(fond + s.cash);
    $("cv" + d).textContent = chf(s.cash); $("ca" + d).textContent = chf(attendu); $("ct" + d).textContent = chf(s.twint);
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
  const all = stats(), profit = r2(all.money - cfg.cost);
  const pr = cfg.cost > 0 ? Math.min(1, Math.max(0, all.money / cfg.cost)) : 1;
  $("rBar").style.width = Math.round(pr * 100) + "%";
  $("rProgTxt").textContent = `${money(all.money)} / ${money(cfg.cost)} CHF (${Math.round(pr * 100)}%)`;
  const st = $("rStatus");
  if (profit >= 0) { st.className = "pill ok"; st.textContent = "✔ Rentable : les coûts sont couverts"; $("rNeed").textContent = ""; }
  else {
    st.className = "pill bad"; st.textContent = "Pas encore rentable";
    $("rNeed").textContent = cfg.price > 0 ? `Encore environ ${Math.ceil(-profit / cfg.price)} bouteille(s) à plein tarif.` : "";
  }
  const res = $("rRes"); res.className = "res " + (profit >= 0 ? "ok" : "bad");
  res.textContent = (profit >= 0 ? "Bénéfice +" : "Perte −") + chf(Math.abs(profit));
  const reste = bottlesLeft();
  $("rSold").textContent = `${all.qty} / ${cfg.breakeven}`;
  $("rGaia").textContent = all.gaia;
  $("rLeft").textContent = reste < 0 ? `0 (dépassé de ${-reste})` : reste; $("rProd").textContent = cfg.produced;
  $("rCoup").textContent = Math.max(0, couponsLeft()); $("rCT").textContent = cfg.couponsTotal;
  $("rBons").textContent = all.bons;
}
const SETTINGS = [["sPrice", "price", true], ["sCoupon", "coupon", true], ["sCT", "couponsTotal", false], ["sProd", "produced", false],
  ["sBE", "breakeven", false], ["sCost", "cost", true], ["sPartie", "partie", true], ["sBon", "bonVal", true]];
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
const HEAD = ["Jour", "N°", "Date", "Heure", "Type", "Bouteilles", "Parties de roue", "Coupons", "Bons roulette", "Don de soutien (CHF)", "Paiement", "Total payé (CHF)", "Cash reçu (CHF)", "Monnaie rendue (CHF)", "Statut"];
function allRows() {
  return [...sales.values()].sort(ordreChrono).map(s => s.kind === "gaia"
    ? [s.day, "G" + s.n, dateDe(s.ts), hhmm(s.ts), "Gaïa gagnée à la roue (1 bouteille offerte)", "", "", "", "", "", "", 0, "", "", s.void ? "Annulée" : "OK"]
    : [s.day, s.n, dateDe(s.ts), hhmm(s.ts), "Vente", s.qty, s.parties, s.coupons, s.bons, s.don, s.pay === "cash" ? "Cash" : "Twint", s.total, s.given === null ? "" : s.given, s.change === null ? "" : s.change, s.void ? "Annulée" : "OK"]);
}
function bilanAoa() {
  const a = [["Gaïa — Bilan des ventes"], [], ["", "Ventes", "Bouteilles", "Parties de roue", "Coupons", "Bons roulette", "Gaïa gagnées", "Dons (CHF)", "Encaissé (CHF)", "dont Twint (CHF)", "dont Cash (CHF)"]];
  DAYS.map(d => [d, stats(d)]).concat([["Total", stats()]]).forEach(([n, s]) => a.push([n, s.n, s.qty, s.parties, s.cpn, s.bons, s.gaia, s.dons, s.money, s.twint, s.cash]));
  a.push([], ["Caisse (cash)", "Vendredi", "Samedi"]);
  const g = d => { const s = stats(d), f = parseAmt(cfg.fond[d]) || 0, c = parseAmt(cfg.compte[d]), att = r2(f + s.cash);
    return { f, b: s.cash, att, c, e: c === null ? "" : r2(c - att), t: s.twint }; };
  const V = g("Vendredi"), S = g("Samedi");
  a.push(["Fond de caisse au départ", V.f, S.f], ["Cash encaissé", V.b, S.b], ["Cash attendu en caisse", V.att, S.att],
    ["Cash compté à la fin", V.c === null ? "" : V.c, S.c === null ? "" : S.c], ["Écart", V.e, S.e], ["Twint (à comparer avec l'app)", V.t, S.t]);
  const all = stats(), profit = r2(all.money - cfg.cost);
  a.push([], ["Cagnotte"], ["Bouteilles (CHF)", all.bouteilles], ["Parties de roue (CHF)", all.roue], ["Dons de soutien (CHF)", all.dons], ["Total dans la cagnotte (CHF)", all.money],
    [], ["Rentabilité"], ["Coûts totaux à couvrir (CHF)", cfg.cost], [profit >= 0 ? "Bénéfice (CHF)" : "Perte (CHF)", profit], ["Bouteilles vendues", all.qty],
    ["Gaïa gagnées à la roue", all.gaia], ["Seuil de rentabilité (bouteilles)", cfg.breakeven], ["Bouteilles produites", cfg.produced], [],
    ["Réglages"], ["Prix d'une bouteille (CHF)", cfg.price], ["Réduction par coupon (CHF)", cfg.coupon], ["Coupons au total", cfg.couponsTotal],
    ["Prix d'une partie de roue (CHF)", cfg.partie], ["Valeur d'un bon roulette (CHF)", cfg.bonVal]);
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
      const csv = "﻿" + [HEAD].concat(allRows()).map(r => r.join(";")).join("\n");
      saveFile("Gaia_ventes.csv", csv, "text/csv"); return;
    }
    const wb = XLSX.utils.book_new();
    const ws = XLSX.utils.aoa_to_sheet([HEAD].concat(allRows())); ws["!cols"] = [10, 5, 12, 8, 40, 11, 14, 9, 13, 18, 10, 16, 14, 18, 10].map(w => ({ wch: w }));
    XLSX.utils.book_append_sheet(wb, ws, "Ventes");
    const wbil = XLSX.utils.aoa_to_sheet(bilanAoa()); wbil["!cols"] = [34, 16, 16, 16, 16, 16, 16, 16, 18, 18].map(w => ({ wch: w }));
    XLSX.utils.book_append_sheet(wb, wbil, "Bilan");
    saveFile("Gaia_ventes_" + stamp() + ".xlsx", XLSX.write(wb, { type: "array", bookType: "xlsx" }), "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet");
    toast("Fichier Excel prêt");
  } catch (e) { toast("Le téléchargement n'a pas fonctionné : utilisez « Copier »."); }
}
async function copyData() {
  const tsv = [HEAD].concat(allRows()).map(r => r.join("\t")).join("\n");
  const ta = $("copyArea"); ta.value = tsv;
  try { await navigator.clipboard.writeText(tsv); toast("Copié : collez dans Excel ou Google Sheets"); ta.classList.add("hidden"); }
  catch (e) { ta.classList.remove("hidden"); ta.focus(); ta.select(); toast("Sélectionnez le texte et copiez-le"); }
}
function exportBackup() {
  const data = JSON.stringify({ app: "gaia-caisse", version: 3, exportedAt: new Date().toISOString(), cfg, sales: [...sales.values()] }, null, 1);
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
        if (!l) { sales.set(c.id, c); ajoutes++; }
        else if (c.void && !l.void) { l.void = true; l.voidTs = c.voidTs; annules++; }
      });
      if (o.cfg) {
        DAYS.forEach(d => {
          if (!cfg.fond[d] && o.cfg.fond && o.cfg.fond[d]) cfg.fond[d] = String(o.cfg.fond[d]);
          if (!cfg.compte[d] && o.cfg.compte && o.cfg.compte[d]) cfg.compte[d] = String(o.cfg.compte[d]);
        });
        fillInputs(true);
      }
      saveLocal(); renderAll();
      toast(`${ajoutes} enregistrement(s) ajouté(s)` + (annules ? `, ${annules} annulation(s) reprise(s)` : ""));
    } catch (e) { toast("Ce fichier n'est pas une sauvegarde Gaïa."); }
  };
  rd.readAsText(fichier);
}

/* ---------- 10. Onglets, jour, démarrage ---------- */

const ONGLETS = { vente: "vVenteWrap", roue: "vRoue", histo: "vHisto", bilan: "vBilan" };
function renderAll() {
  renderVente(); renderLast(); renderSummary();
  if (tab === "roue" && typeof renderRoue === "function") renderRoue();
  if (tab === "histo") renderHisto();
  if (tab === "bilan") renderBilan();
}
function setTab(t) {
  if (!ONGLETS[t]) t = "vente";
  tab = t;
  Object.keys(ONGLETS).forEach(k => $(ONGLETS[k]).classList.toggle("hidden", k !== t));
  document.querySelectorAll(".tabs [data-tab]").forEach(b => b.setAttribute("aria-selected", b.dataset.tab === t));
  renderAll();
  if (t === "vente" && form.pay === "cash") focusSiSouris($("given"));
  window.scrollTo({ top: 0 });
}
function setDay(d) {
  day = d; saveLocal();
  DAYS.forEach(x => $("d" + x).setAttribute("aria-pressed", x === d));
  resetForm(); verifierJour(); renderAll();
}
function verifierJour() {   // rappel si le jour choisi ne correspond pas au jour réel (vendredi ou samedi)
  const vrai = ({ 5: "Vendredi", 6: "Samedi" })[new Date().getDay()];
  const w = $("dayWarn");
  if (!vrai || vrai === day) { w.classList.add("hidden"); return; }
  $("dayWarnTxt").textContent = `Attention : nous sommes ${vrai.toLowerCase()}, mais la caisse est réglée sur ${day}.`;
  $("dayWarnBtn").textContent = "Passer à " + vrai; $("dayWarnBtn").dataset.day = vrai;
  w.classList.remove("hidden");
}
function compteur(moins, plus, cle, max) {   // boutons − / + d'un compteur du formulaire
  $(moins).addEventListener("click", () => { form[cle] = Math.max(0, form[cle] - 1); garderReductions(); renderVente(); });
  $(plus).addEventListener("click", () => { form[cle] = Math.min(max(), form[cle] + 1); renderVente(); });
}
function garderReductions() {   // une réduction (coupon ou bon) par bouteille au plus
  form.bons = Math.min(form.bons, form.qty); form.coupons = Math.min(form.coupons, form.qty - form.bons);
}
function init() {
  loadLocal();
  buildQuick($("quick"), [5, 10, 20, 50, 100, 200], () => formState().total, v => { form.given = v; syncGiven(); focusSiSouris($("given")); });
  buildCaisses(); bindSettings(); fillInputs(true);
  DAYS.forEach(d => $("d" + d).addEventListener("click", () => setDay(d)));
  document.querySelectorAll(".tabs [data-tab]").forEach(b => b.addEventListener("click", () => setTab(b.dataset.tab)));
  $("dayWarnBtn").addEventListener("click", e => setDay(e.target.dataset.day));
  $("hAll").addEventListener("change", e => { hAll = e.target.checked; renderHisto(); });
  $("hBody").addEventListener("click", clicAnnuler);
  compteur("qMinus", "qPlus", "qty", () => 99);
  compteur("pMinus", "pPlus", "parties", () => 50);
  compteur("cMinus", "cPlus", "coupons", () => form.qty - form.bons);
  compteur("bMinus", "bPlus", "bons", () => form.qty - form.coupons);
  $("payCash").addEventListener("click", () => { form.pay = "cash"; renderVente(); focusSiSouris($("given")); });
  $("payTwint").addEventListener("click", () => { form.pay = "twint"; renderVente(); });
  $("given").addEventListener("input", e => { form.given = e.target.value; renderVente(); });
  // Don de soutien : montant tapé, ou bouton rapide (appuyer à nouveau sur le même montant l'enlève)
  $("don").addEventListener("input", e => { form.don = e.target.value; renderVente(); });
  [1, 2, 5, 10].forEach(n => {
    const b = document.createElement("button"); b.type = "button"; b.className = "chip"; b.dataset.don = n; b.textContent = n + " CHF";
    b.addEventListener("click", () => { form.don = parseAmt(form.don) === n ? "" : String(n); syncGiven(); });
    $("donQuick").appendChild(b);
  });
  $("okBtn").addEventListener("click", submitSale);
  toucher($("gaiaBtn"), () => deuxAppuis($("gaiaBtn"), "Confirmer : bouteille remise ?", gaiaGagnee));   // toucher() : js/roulette.js
  // Touche Entrée : valide la vente affichée
  document.addEventListener("keydown", e => {
    if (e.key !== "Enter" || tab !== "vente") return;
    const t = e.target;
    if (t && t.tagName === "BUTTON" && t.id !== "okBtn") return;
    if (t && (t.tagName === "INPUT" || t.tagName === "TEXTAREA") && t.id !== "given") return;
    e.preventDefault(); submitSale();
  });
  $("xlsBtn").addEventListener("click", exportXlsx);
  $("copyBtn").addEventListener("click", copyData);
  $("bkBtn").addEventListener("click", exportBackup);
  $("impBtn").addEventListener("click", () => $("impFile").click());
  $("impFile").addEventListener("change", e => { const f = e.target.files[0]; if (f) importBackup(f); e.target.value = ""; });
  if (typeof initRoulette === "function") initRoulette();
  DAYS.forEach(x => $("d" + x).setAttribute("aria-pressed", x === day));
  verifierJour();
  setTab("vente");
  // Version publiée sur GitHub : une copie reste dans l'iPad, la caisse marche en mode avion (sw.js)
  if (/\.github\.io$/.test(location.hostname) && "serviceWorker" in navigator) navigator.serviceWorker.register("sw.js").catch(() => {});
}
