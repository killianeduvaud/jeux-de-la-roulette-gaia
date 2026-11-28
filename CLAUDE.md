# jeux de la roulette gaia

Type de projet : Site web.

## Consignes pour Claude
- Réponds en français, avec des explications simples.
- Garde une structure de fichiers claire et commente le code en français.
- Tout ce qui est confidentiel (identifiants, mots de passe, clés d’API, adresses privées) va dans `.env`, jamais dans le code : le code lit ces valeurs. `.env` n’est jamais envoyé sur GitHub.

## Projet
Roue du hasard pour la boisson Gaia (Gaia vendue 4 €, lancer de roue 1 €). Projet d'école, hors de France (cadre validé par l'utilisateur). Lots : Gaia, bon de réduction 2 €, bonbons, relance, perdu. Les probabilités affichées doivent être les vraies (calculées depuis la même liste que la roue). Design définitif à venir (site de référence pas encore reçu).

## Caisse existante
- Monnaie : CHF (bouteille 4 CHF, coupon 1 CHF, partie de roue 1 CHF, bon roulette 2 CHF).
- Source : « Vibe coding — Ressources/jeux-de-la-roulette-gaia/conversations/…/Gaia_caisse/ » (index.html unique, assets : polices Ackbar/Dustismo/Caveat, logos SVG, texture pêche, xlsx).
- Le projet = cette caisse + un mode Roulette ; tout l'argent va dans la même cagnotte.
- Maquette : LayoutFlow, projet « Caisse Gaïa — Roulette » (pages Roue, Caisse roulette, Gros lot).

## Structure
- index.html (onglets Caisse, Roue, Historique, Bilan), css/style.css, js/lots.js (lots + tirage), js/caisse.js (données, totaux, bilan, Excel), js/roulette.js (roue, confettis, gros lot), sw.js (hors ligne, seulement sur github.io), test.html (simulation).
- Une seule caisse : `sales` avec `kind` bouteille (bouteilles + parties de roue) ou gaia (Gaïa gagnée). La roue n'enregistre rien.
- Plus de serveur ni de mode Wi-Fi (supprimés le 28/11) : seulement la version hors ligne.

## Plan en cours
- Version « une seule caisse » faite et testée dans le navigateur (28/11) : roue sans limite qui n'enregistre rien, caisse unique (0 bouteille possible), bouton « Gaïa gagnée ».
- Site : https://killianeduvaud.github.io/jeux-de-la-roulette-gaia/ (GitHub : compte killianeduvaud, PAS businessakr64-cloud ; vérifier `gh auth status` avant tout push). Changer CACHE dans sw.js à chaque nouvelle version.
- Règles confirmées : une réduction par bouteille, une seule caisse cash.
- Roue : 3 relances (20 cases), cases « perdu » voisines dessinées en un bloc. Don de soutien en ligne. Roue plein écran + chances derrière « ⋯ » en ligne. Étiquette « 1 CHF la partie » en ligne ; en plein écran couché elle passe à droite (en ligne). Correction tactile des boutons en ligne (28/11). Prochaine action : essai au doigt sur l'iPad.
- Détail : voir PLAN.md.
