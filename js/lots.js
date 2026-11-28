"use strict";
/* ==========================================================================
   LES LOTS DE LA ROUE GAÏA
   --------------------------------------------------------------------------
   C'est le seul fichier à modifier pour changer ce que la roue peut donner.
   La roue, le tirage au sort et le tableau « Les chances, en vrai » sont tous
   calculés à partir de la liste CASES ci-dessous : ils ne peuvent donc jamais
   se contredire. Ce qu'on affiche est forcément ce qui se passe.
   ========================================================================== */

// Les 5 lots possibles : nom affiché, couleur de la case, couleur de l'icône, icône.
// « perdu » a deux couleurs qui alternent autour de la roue.
const LOTS = {
  gaia:    { nom: "Gaïa offerte",     couleur: "#FD3400",              trait: "#FFFFFF", icone: "cup-soda" },
  bon:     { nom: "Bon de réduction", couleur: "#FCB530",              trait: "#2B140B", icone: "ticket-percent" },
  bonbons: { nom: "Bonbons",          couleur: "#97CA5D",              trait: "#2B140B", icone: "candy" },
  relance: { nom: "Relance gratuite", couleur: "#F37441",              trait: "#2B140B", icone: "rotate-cw" },
  perdu:   { nom: "Perdu",            couleur: ["#FFFFFF", "#FFE7DA"], trait: "#7A5546", icone: "x" }
};

// Les 20 cases de la roue, dans l'ordre, en partant du haut et dans le sens
// des aiguilles d'une montre. Chaque case a exactement 1 chance sur 20.
// Gaïa 1 case (5 %) · Bon 2 cases (10 %) · Bonbons 3 cases (15 %)
// Relance 3 cases (15 %) · Perdu 11 cases (55 %)
// Sur la roue, les cases « perdu » côte à côte sont dessinées en un seul bloc
// (plus lisible), mais chacune compte toujours pour 1 chance sur 20.
const CASES = [
  "gaia",  "relance", "bonbons", "perdu", "perdu",
  "bon",   "perdu", "relance", "perdu", "bonbons",
  "perdu", "perdu", "bon",     "perdu", "relance",
  "perdu", "bonbons", "perdu", "perdu", "perdu"
];

/* Nombre entier au hasard entre 0 et max − 1, tous également probables.
   On utilise le générateur sécurisé du navigateur (crypto), et on rejette
   les valeurs « en trop » pour ne favoriser aucune case. */
function hasardEntier(max) {
  const c = window.crypto || window.msCrypto;
  if (!c || !c.getRandomValues) return Math.floor(Math.random() * max); // très vieux navigateur seulement
  const limite = Math.floor(4294967296 / max) * max;
  const tab = new Uint32Array(1);
  do { c.getRandomValues(tab); } while (tab[0] >= limite);
  return tab[0] % max;
}

// Tire une case de la roue : renvoie son numéro (0 à 19).
function tirerCase() {
  return hasardEntier(CASES.length);
}

// Les chances de chaque lot, calculées à partir des cases (pour le tableau).
function chancesParLot() {
  return Object.keys(LOTS).map(k => {
    const cases = CASES.filter(c => c === k).length;
    return { lot: k, cases, pourcent: cases / CASES.length * 100 };
  }).filter(l => l.cases > 0);
}
