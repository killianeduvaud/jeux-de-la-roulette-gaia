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
- index.html, css/style.css, js/lots.js (lots + tirage), js/caisse.js (données, sync Mac, totaux, bilan), js/roulette.js (roue, confettis, vente de parties), test.html (simulation).
- serveur.py + « Lancer la caisse.command » : serveur local port 8000, ventes dans donnees/caisse.json, code CAISSE_CODE dans .env. Option --sans-navigateur pour les tests.
- Tous les enregistrements sont dans une seule liste `sales` avec `kind` : bouteille / parties / tirage.

## Plan en cours
- Construction terminée et testée dans le navigateur, avec la fenêtre « Valider le gain » (statut des tirages : attente / valide / refuse).
- Version « full local » faite : rôle d'appareil (localStorage gaia_caisse_role), carte « À reporter », onglet « Report roulette » (kind report). Pas de GitHub (refusé par l'utilisateur : il copie le dossier à la main).
- Version hors ligne publiée : https://killianeduvaud.github.io/jeux-de-la-roulette-gaia/ (GitHub : compte killianeduvaud, PAS businessakr64-cloud ; vérifier `gh auth status` avant tout push). sw.js = mode hors ligne, actif seulement sur github.io.
- Règles confirmées : une réduction par bouteille, une seule caisse cash.
- Prochaine action : essai par l'utilisateur sur le vrai iPad, puis retours.
- Détail : voir PLAN.md.
