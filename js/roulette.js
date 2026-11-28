"use strict";
/* ==========================================================================
   ROULETTE GAÏA — l'écran de la roue
   --------------------------------------------------------------------------
   - La roue est dessinée à partir de la liste CASES (js/lots.js).
   - Le tirage se fait AVANT l'animation : la roue ne décide de rien,
     elle montre le résultat.
   - La roue se lance autant qu'on veut et n'enregistre rien : les parties
     s'encaissent dans l'onglet Caisse, et une Gaïa gagnée s'enregistre
     avec le bouton « Gaïa gagnée » de la caisse.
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
let dernier = null;       // dernier tirage de cet écran : { lot, ts } (gardé seulement en mémoire)

/* ---------- Dessin de la roue ---------- */

function dessinerRoue() {
  const NS = "http://www.w3.org/2000/svg", N = CASES.length, pas = 360 / N, R = 98;
  const point = (angle, r) => [+(r * Math.sin(angle * Math.PI / 180)).toFixed(2), +(-r * Math.cos(angle * Math.PI / 180)).toFixed(2)];
  const faces = $("wFaces"); faces.textContent = "";
  // Description pour les lecteurs d'écran, calculée depuis les cases
  faces.setAttribute("aria-label", `Roue de ${N} cases : ` + chancesParLot().map(l => `${l.cases} ${lotNom(l.lot)}`).join(", "));
  // 1. On regroupe en blocs les cases « perdu » qui se suivent (la roue fait le tour :
  //    la dernière case touche la première). Les autres lots restent case par case.
  const meme = (i, j) => CASES[i] === "perdu" && CASES[j] === "perdu";
  let depart = 0;
  while (depart < N && meme((depart - 1 + N) % N, depart)) depart++;   // début d'un bloc
  if (depart === N) depart = 0;                                         // (roue entièrement « perdu »)
  const blocs = [];
  for (let n = 0; n < N; n++) {
    const i = (depart + n) % N, dernier = blocs[blocs.length - 1];
    if (dernier && n > 0 && meme((i - 1 + N) % N, i)) dernier.taille++;
    else blocs.push({ debut: i, taille: 1, lot: CASES[i] });
  }
  // 2. On dessine chaque bloc : une part de la roue, avec une seule icône en son milieu
  let perdus = 0;
  blocs.forEach(bl => {
    const lot = LOTS[bl.lot];
    const a1 = bl.debut * pas - pas / 2, a2 = a1 + bl.taille * pas, milieu = (a1 + a2) / 2;
    const [x1, y1] = point(a1, R), [x2, y2] = point(a2, R);
    const p = document.createElementNS(NS, "path");
    p.setAttribute("d", `M0 0L${x1} ${y1}A${R} ${R} 0 ${a2 - a1 > 180 ? 1 : 0} 1 ${x2} ${y2}Z`);
    p.setAttribute("fill", Array.isArray(lot.couleur) ? lot.couleur[perdus++ % lot.couleur.length] : lot.couleur);
    p.setAttribute("stroke", "#FFFFFF"); p.setAttribute("stroke-width", "1.2");
    faces.appendChild(p);
    // Icône au milieu du bloc, tournée avec lui (droite quand le bloc arrive en haut)
    const g = document.createElementNS(NS, "g");
    g.setAttribute("transform", `rotate(${milieu}) translate(0 -68) scale(.62) translate(-12 -12)`);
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
  if (enRotation) return;
  // 1. Tirage au sort honnête (js/lots.js)
  const idx = tirerCase(), lot = CASES[idx];
  // 2. La roue tourne jusqu'à la case tirée (6 tours + l'angle qui manque).
  //    La flèche tombe n'importe où dans la case (± 7°), pas toujours au centre.
  const pas = 360 / CASES.length;
  const ecart = (hasardEntier(1401) - 700) / 100;
  const cible = (((-idx * pas + ecart) % 360) + 360) % 360;
  const actuel = ((rotation % 360) + 360) % 360;
  rotation += 360 * 6 + ((cible - actuel + 360) % 360);
  const duree = animationsReduites() ? 900 : 5200;
  enRotation = true; renderRoue();
  $("wheel").classList.add("spinning");
  poserRotation(rotation, duree);
  // 3. À l'arrêt : on montre le résultat
  let fini = false;
  const finir = () => {
    if (fini) return; fini = true;
    $("wheel").classList.remove("spinning");
    enRotation = false; dernier = { lot, ts: Date.now() };
    renderRoue(); feter(lot);
  };
  $("rotor").addEventListener("transitionend", finir, { once: true });
  setTimeout(finir, duree + 400);   // au cas où l'animation ne prévient pas
}
function feter(lot) {
  const roue = $("wheel").getBoundingClientRect();
  const centre = { x: roue.left + roue.width / 2, y: roue.top + roue.height / 2 };
  if (lot === "gaia") {
    confettis(170, null); confettis(90, { x: innerWidth / 2, y: innerHeight * 0.45 });
    setTimeout(() => confettis(120, null), 1100);
    ouvrirGrosLot();
  } else if (lot === "bon" || lot === "bonbons") confettis(80, centre);
  else if (lot === "relance") confettis(30, centre);
}

/* ---------- Écran du gros lot (Gaïa) ---------- */

let focusAvant = null;
function ouvrirGrosLot() {
  focusAvant = document.activeElement;
  const chance = CASES.filter(c => c === "gaia").length;
  $("winInfo").textContent = `${chance} chance${chance > 1 ? "s" : ""} sur ${CASES.length} · ${hhmm(Date.now())}`;
  $("win").classList.remove("hidden");
  document.body.classList.add("no-scroll");
  $("winOk").focus();
}
function fermerGrosLot() {
  $("win").classList.add("hidden");
  document.body.classList.remove("no-scroll");
  if (focusAvant && focusAvant.focus && focusAvant.isConnected) focusAvant.focus({ preventScroll: true });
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
function renderRoue() {
  document.querySelectorAll("[data-prix-partie]").forEach(e => { e.textContent = court(cfg.partie); });   // prix réglé dans Bilan > Réglages
  const b = $("spinBtn");
  b.disabled = enRotation;
  b.textContent = enRotation ? "La roue tourne…" : dernier && dernier.lot === "relance" ? "Relancer gratuitement" : "Lancer la roue";

  // Carte « Dernier tirage » (redessinée seulement si elle change, pour ne pas répéter l'annonce vocale)
  let html, classe;
  if (!dernier) { classe = "result empty"; html = `<div class="t">Dernier tirage</div><div class="s">Aucun tirage pour l'instant. Bonne chance !</div>`; }
  else {
    const textes = {
      gaia: ["Gaïa offerte !", "Bravo ! Montre l'écran à la caisse pour recevoir ta bouteille."],
      bon: [`Bon de ${court(cfg.bonVal)} CHF !`, `${court(cfg.bonVal)} CHF de moins sur une bouteille, à la caisse.`],
      bonbons: ["Bonbons !", "Des bonbons pour toi, demande-les au stand."],
      relance: ["Relance gratuite !", "Tu rejoues sans payer : appuie sur « Relancer gratuitement »."],
      perdu: ["Pas cette fois !", "Merci d'avoir joué. Retente ta chance !"]
    };
    const [titre, texte] = textes[dernier.lot];
    classe = "result lot-" + dernier.lot;
    html = `<div class="t">Dernier tirage · ${hhmm(dernier.ts)}</div><div class="v">${icone(LOTS[dernier.lot].icone)}<span>${titre}</span></div><div class="s">${texte}</div>`;
  }
  const carte = $("rLast");
  if (classe + html !== derniereCarte) { derniereCarte = classe + html; carte.className = classe; carte.innerHTML = html; }

  // Tableau des chances, calculé à partir des cases de la roue
  $("pBody").innerHTML = chancesParLot().map(l => `<tr><td><span class="sw" style="background:${couleurPastille(l.lot)}"></span>${lotNom(l.lot)}</td><td class="num">${l.cases} / ${CASES.length}</td><td class="num"><strong>${court(l.pourcent)} %</strong></td></tr>`).join("");
}

/* ---------- Plein écran et chances cachées ----------
   Plein écran : on cache l'en-tête, les onglets et le pied de page (classe roue-plein),
   et on demande au navigateur de passer en plein écran quand il le permet.
   Sur l'iPad ouvert depuis l'icône, il n'y a déjà plus de barre de navigateur. */

function pleinEcranNavigateur(entrer) {
  const d = document, el = d.documentElement;
  try {
    if (entrer) { const f = el.requestFullscreen || el.webkitRequestFullscreen; if (f) { const p = f.call(el); if (p && p.catch) p.catch(() => {}); } }
    else if (d.fullscreenElement || d.webkitFullscreenElement) { const f = d.exitFullscreen || d.webkitExitFullscreen; if (f) { const p = f.call(d); if (p && p.catch) p.catch(() => {}); } }
  } catch (e) {}   // pas de plein écran possible : la roue s'agrandit quand même dans la page
}
function setPleinEcran(entrer) {
  document.body.classList.toggle("roue-plein", entrer);
  $("pleinBtn").setAttribute("aria-pressed", entrer);
  $("pleinTxt").textContent = entrer ? "Revenir" : "Plein écran";
  $("pleinBtn").setAttribute("aria-label", entrer ? "Quitter le plein écran et revenir à la caisse" : "Mettre la roue en plein écran");
  pleinEcranNavigateur(entrer);
  window.scrollTo({ top: 0 });
}
function montrerChances(oui) {
  $("chancesCard").classList.toggle("hidden", !oui);
  $("chancesBtn").setAttribute("aria-expanded", oui);
}

/* ---------- Démarrage (appelé par init() dans caisse.js) ---------- */

function initRoulette() {
  dessinerRoue();
  poserRotation(rotation, 0);
  $("spinBtn").addEventListener("click", lancer);
  $("winOk").addEventListener("click", fermerGrosLot);
  $("pleinBtn").addEventListener("click", () => setPleinEcran(!document.body.classList.contains("roue-plein")));
  $("chancesBtn").addEventListener("click", () => montrerChances($("chancesCard").classList.contains("hidden")));
  $("chancesFermer").addEventListener("click", () => montrerChances(false));
  // Échap : ferme d'abord le gros lot, puis les chances, puis le plein écran
  document.addEventListener("keydown", e => {
    if (e.key !== "Escape") return;
    if (!$("win").classList.contains("hidden")) fermerGrosLot();
    else if (!$("chancesCard").classList.contains("hidden")) montrerChances(false);
    else if (document.body.classList.contains("roue-plein")) setPleinEcran(false);
  });
  // Plein écran du navigateur quitté autrement (geste, touche) : on remet la page normale
  const sortie = () => { if (!(document.fullscreenElement || document.webkitFullscreenElement) && document.body.classList.contains("roue-plein")) setPleinEcran(false); };
  document.addEventListener("fullscreenchange", sortie); document.addEventListener("webkitfullscreenchange", sortie);
  window.addEventListener("resize", () => { if (!confetti.actif) return; const c = $("confetti"); c.width = innerWidth * confetti.dpr; c.height = innerHeight * confetti.dpr; });
}
