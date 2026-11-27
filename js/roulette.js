"use strict";
/* ==========================================================================
   ROULETTE GAÏA — l'écran de la roue et la vente de parties
   --------------------------------------------------------------------------
   - La roue est dessinée à partir de la liste CASES (js/lots.js).
   - Le tirage se fait AVANT l'animation, et il est enregistré tout de suite :
     la roue ne décide de rien, elle montre le résultat. Recharger la page
     pendant que la roue tourne ne change donc pas le résultat.
   - Les parties vendues et les tirages vont dans la caisse (js/caisse.js) :
     ils comptent dans la cagnotte totale et le bilan.
   ========================================================================== */

// Icônes au trait (bibliothèque libre Lucide), dessinées dans un carré de 24 × 24
const ICONES = {
  "cup-soda": '<path d="m6 8 1.75 12.28a2 2 0 0 0 2 1.72h4.54a2 2 0 0 0 2-1.72L18 8"/><path d="M5 8h14"/><path d="M7 15a6.47 6.47 0 0 1 5 0 6.47 6.47 0 0 0 5 0"/><path d="m12 8 1-6h2"/>',
  "ticket-percent": '<path d="M2 9a3 3 0 1 1 0 6v2a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-2a3 3 0 1 1 0-6V7a2 2 0 0 0-2-2H4a2 2 0 0 0-2 2Z"/><path d="M9 9h.01"/><path d="m15 9-6 6"/><path d="M15 15h.01"/>',
  "candy": '<path d="m9.5 7.5-2 2a4.95 4.95 0 1 0 7 7l2-2a4.95 4.95 0 1 0-7-7Z"/><path d="M14 6.5v10"/><path d="M10 7.5v10"/><path d="m16 7 1-5 1.37.68A3 3 0 0 0 19.7 3H21v1.3c0 .46.1.92.32 1.33L22 7l-5 1"/><path d="m8 17-1 5-1.37-.68A3 3 0 0 0 4.3 21H3v-1.3a3 3 0 0 0-.32-1.33L2 17l5-1"/>',
  "rotate-cw": '<path d="M21 12a9 9 0 1 1-9-9c2.52 0 4.93 1 6.74 2.74L21 8"/><path d="M21 3v5h-5"/>',
  "x": '<path d="M18 6 6 18"/><path d="m6 6 12 12"/>'
};
const icone = (nom, classe) => `<svg class="${classe || "ic"}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICONES[nom]}</svg>`;
const couleurPastille = k => Array.isArray(LOTS[k].couleur) ? LOTS[k].couleur[1] : LOTS[k].couleur;
const animationsReduites = () => !!(window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches);

let rotation = 0;         // angle actuel de la roue (degrés)
let enRotation = false;   // la roue est en train de tourner
let afficheId = null;     // tirage montré dans la carte « Dernier tirage »
let formR = { qty: 1, pay: "cash", given: "" };   // formulaire « Vendre des parties »
let aValider = null;      // tirage dont le gain attend la décision du stand
const AVEC_GAIN = ["gaia", "bon", "bonbons"];      // lots qui demandent une validation

/* ---------- Dessin de la roue ---------- */

function dessinerRoue() {
  const NS = "http://www.w3.org/2000/svg", N = CASES.length, pas = 360 / N, R = 98;
  const point = (angle, r) => [+(r * Math.sin(angle * Math.PI / 180)).toFixed(2), +(-r * Math.cos(angle * Math.PI / 180)).toFixed(2)];
  const faces = $("wFaces"); faces.textContent = "";
  let perdus = 0;
  CASES.forEach((k, i) => {
    const lot = LOTS[k], a = i * pas;
    const [x1, y1] = point(a - pas / 2, R), [x2, y2] = point(a + pas / 2, R);
    const p = document.createElementNS(NS, "path");
    p.setAttribute("d", `M0 0L${x1} ${y1}A${R} ${R} 0 0 1 ${x2} ${y2}Z`);
    p.setAttribute("fill", Array.isArray(lot.couleur) ? lot.couleur[perdus++ % lot.couleur.length] : lot.couleur);
    p.setAttribute("stroke", "#FFFFFF"); p.setAttribute("stroke-width", "1.2");
    faces.appendChild(p);
    // Icône au milieu de la case, tournée avec elle (droite quand la case arrive en haut)
    const g = document.createElementNS(NS, "g");
    g.setAttribute("transform", `rotate(${a}) translate(0 -68) scale(.62) translate(-12 -12)`);
    g.setAttribute("fill", "none"); g.setAttribute("stroke", lot.trait); g.setAttribute("stroke-width", "2.3");
    g.setAttribute("stroke-linecap", "round"); g.setAttribute("stroke-linejoin", "round");
    g.innerHTML = ICONES[lot.icone];
    faces.appendChild(g);
  });
  // Jante orange et petites lumières (elles clignotent quand la roue tourne)
  let jante = '<circle r="109" fill="#C42800"/><circle r="107" fill="#FD3400"/>';
  for (let i = 0; i < N; i++) {
    const [x, y] = point(i * pas + pas / 2, 103.5);
    jante += `<circle class="w-light${i % 2 ? " b" : ""}" cx="${x}" cy="${y}" r="2.6"/>`;
  }
  $("wRim").innerHTML = jante;
}
function poserRotation(angle, duree) {
  const rotor = $("rotor");
  rotor.style.transition = duree ? `transform ${duree}ms cubic-bezier(.12,.62,.1,1)` : "none";
  rotor.style.transform = `rotate(${angle}deg)`;
}

/* ---------- Lancer la roue ---------- */

function lancer() {
  if (enRotation || aValider || credits() <= 0) return;
  // 1. Tirage au sort honnête (js/lots.js), enregistré tout de suite
  const idx = tirerCase(), lot = CASES[idx];
  // Un gain (Gaïa, bon, bonbons) reste « en attente » : il ne compte qu'une fois validé par le stand
  const t = { id: newId("t"), ts: Date.now(), day, n: nextN(day, "tirage"), kind: "tirage", lot, caseIdx: idx,
    statut: AVEC_GAIN.includes(lot) ? "attente" : "valide", packs: lot === "bonbons" ? 1 : 0, void: false };
  sales.set(t.id, t); pushSale(t);
  // 2. La roue tourne jusqu'à la case tirée (6 tours + l'angle qui manque).
  //    La flèche tombe n'importe où dans la case (± 7°), pas toujours au centre.
  const pas = 360 / CASES.length;
  const ecart = (hasardEntier(1401) - 700) / 100;
  const cible = (((-idx * pas + ecart) % 360) + 360) % 360;
  const actuel = ((rotation % 360) + 360) % 360;
  rotation += 360 * 6 + ((cible - actuel + 360) % 360);
  const duree = animationsReduites() ? 900 : 5200;
  enRotation = true; renderAll();
  $("wheel").classList.add("spinning");
  poserRotation(rotation, duree);
  // 3. À l'arrêt : on montre le résultat
  let fini = false;
  const finir = () => {
    if (fini) return; fini = true;
    $("wheel").classList.remove("spinning");
    enRotation = false; afficheId = t.id;
    renderAll(); feter(t);
  };
  $("rotor").addEventListener("transitionend", finir, { once: true });
  setTimeout(finir, duree + 400);   // au cas où l'animation ne prévient pas
}
function feter(t) {
  const roue = $("wheel").getBoundingClientRect();
  const centre = { x: roue.left + roue.width / 2, y: roue.top + roue.height / 2 };
  if (t.lot === "gaia") {
    confettis(170, null); confettis(90, { x: innerWidth / 2, y: innerHeight * 0.45 });
    setTimeout(() => confettis(120, null), 1100);
  } else if (t.lot === "bon" || t.lot === "bonbons") confettis(80, centre);
  else if (t.lot === "relance") confettis(30, centre);
  if (t.statut === "attente") ouvrirValidation(t);
}

/* ---------- Valider un gain ----------
   Gaïa : grand écran de fête. Bon et bonbons : petite fenêtre.
   Trois choix : valider (le gain compte), le client refuse (partie jouée, rien ne compte),
   lancé par erreur (tirage annulé, la partie est rendue). */

let focusAvant = null;
function ouvrirValidation(t) {
  if (aValider === t.id) return;
  if (aValider) fermerValidation();
  aValider = t.id; afficheId = t.id;
  focusAvant = document.activeElement;
  const info = `partie n°${t.n} (${t.day})`;
  if (t.lot === "gaia") {
    const chance = CASES.filter(c => c === "gaia").length;
    $("winInfo").textContent = `Partie n°${t.n} · ${chance} chance${chance > 1 ? "s" : ""} sur ${CASES.length}`;
    $("win").classList.remove("hidden");
    $("winOk").focus();
  } else {
    const bon = t.lot === "bon";
    $("gainTop").style.background = LOTS[t.lot].couleur; $("gainTop").style.color = LOTS[t.lot].trait;
    $("gainIcone").innerHTML = icone(LOTS[t.lot].icone);
    $("gainInfo").textContent = info;
    $("gainTitre").textContent = bon ? `Bon de ${court(cfg.bonVal)} CHF !` : "Bonbons !";
    $("gainTexte").textContent = bon
      ? `Une fois validé, le bon pourra être utilisé à la caisse Bouteilles : ${court(cfg.bonVal)} CHF de moins sur une bouteille. S'il n'est jamais utilisé, il ne coûte rien.`
      : "Combien de paquets le stand donne-t-il ? Le coût est compté une fois le gain validé.";
    $("gainPacks").classList.toggle("hidden", bon);
    majPacks(t);
    $("gainOk").textContent = bon ? "Bon donné · valider" : "Bonbons remis · valider";
    $("gain").classList.remove("hidden");
    $("gainOk").focus();
  }
  document.body.classList.add("no-scroll");
}
function majPacks(t) {
  document.querySelectorAll("#gainPacks [data-packs]").forEach(b => b.setAttribute("aria-pressed", Number(b.dataset.packs) === t.packs));
}
function fermerValidation() {
  $("win").classList.add("hidden"); $("gain").classList.add("hidden");
  document.body.classList.remove("no-scroll");
  aValider = null;
  if (focusAvant && focusAvant.focus && focusAvant.isConnected) focusAvant.focus({ preventScroll: true });
}
function deciderGain(choix) {   // « valide », « refuse » ou « erreur »
  const t = sales.get(aValider);
  fermerValidation();
  if (!t || t.void || t.statut !== "attente") return;   // déjà décidé sur un autre appareil
  if (choix === "erreur") { t.void = true; t.voidTs = Date.now(); toast("Lancé par erreur : le tirage est annulé, la partie est rendue"); }
  else if (choix === "refuse") { t.statut = "refuse"; toast("Gain refusé : il n'est pas compté"); }
  else { t.statut = "valide"; toast(t.lot === "gaia" ? "Gaïa offerte : sortie du stock" : t.lot === "bon" ? "Bon validé : utilisable à la caisse Bouteilles" : `Bonbons validés : ${pluriel(t.packs, "paquet")}`); }
  pushSale(t); renderAll();
}
function gainEnAttente() {   // dernier gain pas encore décidé (sur cet appareil ou un autre)
  return [...sales.values()].filter(s => s.kind === "tirage" && !s.void && s.statut === "attente").sort((a, b) => b.ts - a.ts)[0];
}

/* ---------- Confettis (dessinés dans un calque transparent) ---------- */

const confetti = { parts: [], actif: false, ctx: null, dpr: 1 };
function confettis(nombre, depuis) {   // depuis = {x, y} : explosion ; null = pluie depuis le haut
  if (animationsReduites()) return;
  const c = $("confetti");
  confetti.dpr = Math.min(2, window.devicePixelRatio || 1);
  c.width = innerWidth * confetti.dpr; c.height = innerHeight * confetti.dpr;
  confetti.ctx = c.getContext("2d");
  const couleurs = ["#FFFFFF", "#FCB530", "#97CA5D", "#FFE7DA", "#FD3400", "#F37441"];
  for (let i = 0; i < nombre; i++) {
    const angle = depuis ? -Math.PI / 2 + (Math.random() - 0.5) * Math.PI * 1.2 : Math.PI / 2;
    const vitesse = depuis ? 5 + Math.random() * 9 : 1 + Math.random() * 3;
    confetti.parts.push({
      x: depuis ? depuis.x : Math.random() * innerWidth, y: depuis ? depuis.y : -20 - Math.random() * innerHeight * 0.4,
      vx: Math.cos(angle) * vitesse + (depuis ? 0 : (Math.random() - 0.5) * 2), vy: Math.sin(angle) * vitesse,
      r: Math.random() * Math.PI, vr: (Math.random() - 0.5) * 0.3, w: 6 + Math.random() * 7, h: 3 + Math.random() * 4,
      c: couleurs[i % couleurs.length], rond: Math.random() < 0.3, t: Math.random() * 100, age: 0
    });
  }
  if (!confetti.actif) { confetti.actif = true; requestAnimationFrame(animerConfettis); }
}
function animerConfettis() {
  const ctx = confetti.ctx, d = confetti.dpr;
  ctx.setTransform(d, 0, 0, d, 0, 0);
  ctx.clearRect(0, 0, innerWidth, innerHeight);
  confetti.parts.forEach(p => {
    p.vy = Math.min(p.vy + 0.17, 5.5); p.vx *= 0.985; p.t++; p.age++;
    p.x += p.vx + Math.sin(p.t / 9) * 0.7; p.y += p.vy; p.r += p.vr;
    ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.r); ctx.fillStyle = p.c;
    if (p.rond) { ctx.beginPath(); ctx.arc(0, 0, p.h, 0, Math.PI * 2); ctx.fill(); } else ctx.fillRect(-p.w / 2, -p.h / 2, p.w, p.h);
    ctx.restore();
  });
  confetti.parts = confetti.parts.filter(p => p.y < innerHeight + 40 && p.age < 600);
  if (confetti.parts.length) requestAnimationFrame(animerConfettis);
  else { confetti.actif = false; ctx.clearRect(0, 0, innerWidth, innerHeight); }
}

/* ---------- Affichage de l'onglet Roue ---------- */

let derniereCarte = "";
function dernierTirage() {
  return [...sales.values()].filter(s => s.kind === "tirage").sort((a, b) => b.ts - a.ts)[0];
}
function renderRoue() {
  // Appareil qui vient de recevoir les tirages du Mac : on montre le dernier, roue arrêtée sur sa case
  if (!afficheId && !enRotation) {
    const d = dernierTirage();
    if (d) { afficheId = d.id; rotation = -d.caseIdx * (360 / CASES.length); poserRotation(rotation, 0); }
  }
  // Gain décidé sur un autre appareil : on ferme la fenêtre. Gain pas encore décidé
  // (page rechargée, ou tirage fait ailleurs) : on rouvre la fenêtre sur l'onglet Roue.
  if (aValider) { const v = sales.get(aValider); if (!v || v.void || v.statut !== "attente") fermerValidation(); }
  if (!aValider && !enRotation && tab === "roue") { const p = gainEnAttente(); if (p) ouvrirValidation(p); }
  const n = credits(), t = sales.get(afficheId);
  const relance = t && !t.void && t.lot === "relance";
  const c = $("credits");
  c.lastChild.textContent = n > 0 ? `${n} partie${n > 1 ? "s" : ""} payée${n > 1 ? "s" : ""} à jouer` : "Aucune partie à jouer";
  c.classList.toggle("zero", n === 0);
  const b = $("spinBtn");
  b.disabled = enRotation || n <= 0;
  b.textContent = enRotation ? "La roue tourne…" : n <= 0 ? "Encaisse d'abord une partie" : relance ? "Relancer gratuitement" : "Lancer la roue";
  $("spinHelp").classList.toggle("hidden", enRotation || n > 0);

  // Carte « Dernier tirage » (redessinée seulement si elle change, pour ne pas répéter l'annonce vocale)
  let html, classe;
  if (!t) { classe = "result empty"; html = `<div class="t">Dernier tirage</div><div class="s">Aucun tirage pour l'instant. Bonne chance !</div>`; }
  else if (t.void) { classe = "result empty"; html = `<div class="t">Dernier tirage · partie n°${t.n} (${t.day})</div><div class="s">Ce tirage a été annulé : la partie a été rendue.</div>`; }
  else if (t.statut === "refuse") {
    classe = "result lot-refuse";
    html = `<div class="t">Dernier tirage · partie n°${t.n} (${t.day})</div><div class="v">${icone(LOTS[t.lot].icone)}<span>${lotNom(t.lot)} : refusé</span></div><div class="s">Le client n'a pas pris ce gain : il n'est pas compté.</div>`;
  }
  else {
    const textes = {
      gaia: ["Gaïa offerte !", "Bravo ! Profite bien de ta bouteille."],
      bon: [`Bon de ${court(cfg.bonVal)} CHF !`, `À utiliser à la caisse Bouteilles : ${court(cfg.bonVal)} CHF de moins sur une bouteille.`],
      bonbons: ["Bonbons !", `${pluriel(t.packs, "paquet")} de bonbons pour toi.`],
      relance: ["Relance gratuite !", "Tu rejoues sans payer : appuie sur « Relancer gratuitement »."],
      perdu: ["Pas cette fois !", "Merci d'avoir joué. Retente ta chance !"]
    };
    let [titre, texte] = textes[t.lot];
    if (t.statut === "attente") texte = "Gain à valider par le stand.";
    classe = "result lot-" + t.lot;
    html = `<div class="t">Dernier tirage · partie n°${t.n} (${t.day})</div><div class="v">${icone(LOTS[t.lot].icone)}<span>${titre}</span></div><div class="s">${texte}</div>`;
    if (t.lot === "bonbons" && t.statut === "valide") html += `<div class="packs" role="group" aria-label="Paquets de bonbons donnés">`
      + [1, 2].map(p => `<button type="button" data-packs="${p}" aria-pressed="${t.packs === p}">${pluriel(p, "paquet")}</button>`).join("") + `</div>`;
  }
  const carte = $("rLast");
  if (classe + html !== derniereCarte) { derniereCarte = classe + html; carte.className = classe; carte.innerHTML = html; }

  // Tableau des chances, calculé à partir des cases de la roue
  $("pBody").innerHTML = chancesParLot().map(l => `<tr><td><span class="sw" style="background:${couleurPastille(l.lot)}"></span>${lotNom(l.lot)}</td><td class="num">${l.cases} / ${CASES.length}</td><td class="num"><strong>${court(l.pourcent)} %</strong></td></tr>`).join("");
}

/* ---------- Onglet Caisse roulette : vendre des parties ---------- */

function formRState() {
  const total = r2(formR.qty * cfg.partie), g = parseAmt(formR.given);
  const ok = formR.pay === "twint" || total === 0 || (g !== null && g >= total);
  return { total, g, ok };
}
function syncGivenR() { $("rGiven").value = formR.given; renderCaisseR(); }
function resetFormR() { formR = { qty: 1, pay: "cash", given: "" }; syncGivenR(); }
function submitParties() {
  const f = formRState(); if (!f.ok) return;
  const cash = formR.pay === "cash", donne = f.total === 0 ? 0 : f.g;
  const v = { id: newId("p"), ts: Date.now(), day, n: nextN(day, "parties"), kind: "parties", qty: formR.qty, pay: formR.pay,
    total: f.total, given: cash ? donne : null, change: cash ? r2(donne - f.total) : null, void: false, price: cfg.partie };
  sales.set(v.id, v); pushSale(v);
  const rendre = cash && v.change > 0 ? ` · rendre ${chf(v.change)}` : "";
  toast(`${v.qty} partie${v.qty > 1 ? "s" : ""} ajoutée${v.qty > 1 ? "s" : ""}${rendre}`, rendre ? 6000 : 3000);
  resetFormR(); setTab("roue");
}
function renderCaisseR() {
  const f = formRState();
  $("rqty").textContent = formR.qty; $("rPrix").textContent = money(cfg.partie);
  $("rTotal").textContent = chf(f.total); $("rTotalSub").textContent = `${formR.qty} × ${money(cfg.partie)}`;
  $("rPayCash").setAttribute("aria-pressed", formR.pay === "cash"); $("rPayTwint").setAttribute("aria-pressed", formR.pay === "twint");
  $("rCashBox").classList.toggle("hidden", formR.pay !== "cash");
  const box = $("rChange"), t = $("rChT"), v = $("rChV");
  if (f.g === null) { box.className = "change"; t.textContent = "Tapez le montant donné"; v.textContent = "–"; }
  else if (f.g >= f.total) { box.className = "change ok"; t.textContent = f.g === f.total ? "Compte juste" : "À rendre au client"; v.textContent = f.g === f.total ? "Rien à rendre" : chf(f.g - f.total); }
  else { box.className = "change bad"; t.textContent = "Pas assez : il manque"; v.textContent = chf(f.total - f.g); }
  const okb = $("rOkBtn"); okb.disabled = !f.ok;
  okb.textContent = formR.pay === "twint" ? `Twint ${chf(f.total)} · ajouter ${pluriel(formR.qty, "partie")}` : `Encaisser et ajouter ${pluriel(formR.qty, "partie")}`;

  // Chiffres de la roulette du jour
  const r = statsR(day), b = stats(day);
  $("rSumDay").textContent = day;
  $("rtParties").textContent = r.parties; $("rtArgent").textContent = chf(r.money);
  $("rtCredits").textContent = credits(); $("rtTirages").textContent = r.tirages;
  $("rtTiragesS").textContent = [r.refus ? `${pluriel(r.refus, "gain")} refusé${r.refus > 1 ? "s" : ""}` : "", r.attente ? `${r.attente} à valider` : ""].filter(Boolean).join(" · ");
  $("rtGaia").textContent = r.lots.gaia; $("rtBons").textContent = r.lots.bon;
  $("rtBonsS").textContent = `${pluriel(b.bons, "bon")} utilisé${b.bons > 1 ? "s" : ""} aujourd'hui`;
  $("rtPacks").textContent = r.packs; $("rtPacksS").textContent = "coût : " + chf(r.coutBonbons);
  $("rtRelances").textContent = r.lots.relance;
  renderCagnotte($("cagR"));

  // Derniers tirages du jour
  const tirages = live("tirage").filter(s => s.day === day).sort((a, c) => c.ts - a.ts).slice(0, 5);
  $("rDraws").innerHTML = tirages.length ? tirages.map(s => `<li><span class="pastille" style="background:${couleurPastille(s.lot)};color:${LOTS[s.lot].trait}">${icone(LOTS[s.lot].icone)}</span><span class="lot">${detailTirage(s)}</span><span class="info">n°${s.n} · ${hhmm(s.ts)}</span></li>`).join("")
    : `<li class="empty-row">Aucun tirage aujourd'hui.</li>`;
}
function renderRoulette() { renderRoue(); renderCaisseR(); renderAReporter(); }

/* ---------- Mode sans lien : carte « À reporter » (appareil de la roulette) ----------
   Les chiffres depuis le dernier report, à recopier sur l'appareil des bouteilles. */

const REPORTE_LS = "gaia_caisse_reporte";   // heure du dernier « Marquer comme reporté », par jour
function dernierReport() { try { return JSON.parse(localStorage.getItem(REPORTE_LS)) || {}; } catch (e) { return {}; } }
function aReporter() {
  const depuis = Number(dernierReport()[day]) || 0;
  const v = live("parties").filter(s => s.day === day && s.ts > depuis);
  const t = live("tirage").filter(s => s.day === day && s.ts > depuis);
  const ok = t.filter(s => s.statut === "valide");
  return { depuis, parties: somme(v, s => s.qty), cash: somme(v, s => s.pay === "cash" ? s.total : 0), twint: somme(v, s => s.pay === "twint" ? s.total : 0),
    gaia: ok.filter(s => s.lot === "gaia").length, bons: ok.filter(s => s.lot === "bon").length, packs: somme(ok, s => s.packs),
    attente: t.filter(s => s.statut === "attente").length };
}
function renderAReporter() {
  if (role !== "roulette") return;
  const a = aReporter();
  $("arDepuis").textContent = a.depuis ? `Depuis le dernier report (${hhmm(a.depuis)}) · ${day}` : `Depuis le début de la journée · ${day}`;
  $("arLignes").innerHTML = [["Parties vendues", a.parties], ["Argent reçu en cash", chf(a.cash)], ["Argent reçu par Twint", chf(a.twint)],
    ["Gaïa offertes", a.gaia], [`Bons de ${court(cfg.bonVal)} CHF donnés`, a.bons], ["Paquets de bonbons", a.packs]]
    .map(([l, v]) => `<div class="kv"><span class="l">${l}</span><span class="r num">${v}</span></div>`).join("");
  $("arAttente").textContent = a.attente ? `⚠ ${a.attente} gain(s) encore à valider : décidez-les avant de reporter.` : "";
  const rien = !a.parties && !a.gaia && !a.bons && !a.packs;
  $("arOk").disabled = rien;
}
function marquerReporte(e) {   // deux appuis pour confirmer
  const b = e.currentTarget;
  if (b.dataset.armed !== "1") {
    b.dataset.armed = "1"; b.textContent = "Confirmer : c'est recopié ?";
    setTimeout(() => { if (b.isConnected) { b.dataset.armed = ""; b.textContent = "Marquer comme reporté"; } }, 4000);
    return;
  }
  b.dataset.armed = ""; b.textContent = "Marquer comme reporté";
  const d = dernierReport(); d[day] = Date.now();
  try { localStorage.setItem(REPORTE_LS, JSON.stringify(d)); } catch (err) {}
  toast("Marqué comme reporté : la carte repart de zéro");
  renderAReporter();
}

/* ---------- Démarrage (appelé par init() dans caisse.js) ---------- */

function initRoulette() {
  dessinerRoue();
  // Le dernier tirage est repris au premier affichage (voir renderRoue)
  poserRotation(rotation, 0);

  $("spinBtn").addEventListener("click", lancer);
  $("goCaisseR").addEventListener("click", () => setTab("caisseR"));
  // Boutons des fenêtres de validation (gros lot, bon, bonbons)
  document.querySelectorAll("[data-gain]").forEach(b => b.addEventListener("click", () => deciderGain(b.dataset.gain)));
  $("gainPacks").addEventListener("click", e => {
    const b = e.target.closest("[data-packs]"); const t = sales.get(aValider);
    if (!b || !t) return;
    t.packs = Number(b.dataset.packs); majPacks(t); pushSale(t);
  });
  $("rLast").addEventListener("click", e => {   // nombre de paquets de bonbons donnés
    const b = e.target.closest("[data-packs]"); if (!b) return;
    const t = sales.get(afficheId); if (!t || t.lot !== "bonbons" || t.void) return;
    t.packs = Number(b.dataset.packs); pushSale(t); renderAll();
  });

  buildQuick($("rQuick"), [2, 5, 10, 20, 50], () => formRState().total, v => { formR.given = v; syncGivenR(); focusSiSouris($("rGiven")); });
  $("rqMinus").addEventListener("click", () => { formR.qty = Math.max(1, formR.qty - 1); renderCaisseR(); });
  $("rqPlus").addEventListener("click", () => { formR.qty = Math.min(50, formR.qty + 1); renderCaisseR(); });
  $("rPayCash").addEventListener("click", () => { formR.pay = "cash"; renderCaisseR(); focusSiSouris($("rGiven")); });
  $("rPayTwint").addEventListener("click", () => { formR.pay = "twint"; renderCaisseR(); });
  $("rGiven").addEventListener("input", e => { formR.given = e.target.value; renderCaisseR(); });
  $("rOkBtn").addEventListener("click", submitParties);
  $("arOk").addEventListener("click", marquerReporte);
  window.addEventListener("resize", () => { if (!confetti.actif) return; const c = $("confetti"); c.width = innerWidth * confetti.dpr; c.height = innerHeight * confetti.dpr; });
}
