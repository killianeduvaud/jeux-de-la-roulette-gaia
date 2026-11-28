# Plan — Caisse Gaïa + mode Roulette

## Étapes
- [x] Valider le cadre (projet d'école, hors de France : validé)
- [x] Valider les probabilités (Gaïa 1, bon 2 CHF 2, bonbons 3, relance 3, perdu 11 sur 20 cases ; avant le 28/11 : relance 2, perdu 12)
- [x] Lire le site de caisse existant (design, code, données)
- [x] Maquette LayoutFlow : écran Roue, onglet Caisse roulette, écran Gros lot
- [x] Copier le site de caisse dans le projet et le découper en fichiers clairs
- [x] Corriger les bugs de la caisse actuelle
- [x] Ajouter le sélecteur de mode Bouteilles / Roulette
- [x] Onglet Caisse roulette : vendre des parties (1 CHF), cash ou Twint
- [x] Écran Roue : roue SVG, tirage honnête, animation, résultat
- [x] Animations : confettis du gros lot, petite fête pour bon et bonbons
- [x] Bon roulette de 2 CHF utilisable à la caisse Bouteilles
- [x] Bilan et cagnotte totale : bouteilles + roulette − bonbons
- [x] Historique et export Excel avec la roulette
- [x] Page de vérification : 100 000 tirages simulés (test.html)
- [x] Ouverture sur iPad + Mac : serveur local, partage des ventes, code, icône d'app
- [x] Tests dans le navigateur (ordinateur, tablette, téléphone) et mise à jour du LISEZ-MOI
- [x] Fenêtre « Valider le gain » (Gaïa, bon, bonbons) : valider / le client refuse / lancé par erreur
- [x] Version « full local » sans lien : rôles, carte « À reporter », onglet « Report roulette », bons sans blocage, AirDrop
- [x] iPad sans le Mac : version hors ligne publiée sur GitHub Pages (compte killianeduvaud)
- [x] Règles confirmées : une réduction par bouteille, une seule caisse cash (même fond)
- [x] Retours iPad (28/11) : seulement la version hors ligne, roue sans limite qui n'enregistre rien
- [x] Une seule caisse : bouteilles + parties de roue dans la même vente (0 bouteille possible)
- [x] Bouton spécial « Gaïa gagnée à la roue » dans la caisse
- [x] Envoyé sur GitHub (commit f8804ba, site en ligne vérifié)
- [x] Roue : 3e case relance (à la place d'un perdu) et cases « perdu » voisines dessinées en un seul bloc
- [x] Don de soutien dans la caisse (montant libre, seul ou avec un achat)
- [x] Don de soutien envoyé sur GitHub
- [x] Roue en plein écran (bouton « Plein écran » / « Revenir ») et chances cachées derrière « ⋯ »
- [x] Plein écran et chances cachées envoyés sur GitHub
- [x] Étiquette « 1 CHF la partie » sur la roue (normal et plein écran)
- [x] Étiquette de prix envoyée sur GitHub
- [x] Plein écran couché : étiquette de prix à droite (sous le logo), roue plus grande à gauche
- [x] Envoyé sur GitHub (étiquette à droite en plein écran)
- [x] Boutons de la roue fiables au doigt (iPad) + plus de plein écran du navigateur
- [x] Correction tactile envoyée sur GitHub
- [ ] Nouvel essai sur le vrai iPad par l'utilisateur

---

## Le projet en une phrase
On reprend la **caisse Gaïa existante** (vente de bouteilles à 4 CHF, cash ou Twint, cagnotte, bilan) et on y ajoute un **mode Roulette** : on vend des parties à 1 CHF, on lance la roue, et tout l'argent finit dans la même cagnotte.

Source : `Vibe coding — Ressources/jeux-de-la-roulette-gaia/conversations/…/Gaia_caisse/` (index.html, assets, LISEZ-MOI.txt).

## Maquette (LayoutFlow, projet « Caisse Gaïa — Roulette »)
- **Roue** : en-tête Gaïa avec le nouveau sélecteur **Bouteilles / Roulette**, la roue à 20 cases (icône par lot, déesse au centre), compteur « 2 parties payées à jouer », bouton « Lancer la roue », dernier tirage, tableau « Les chances, en vrai ».
- **Caisse roulette** : vendre des parties (compteur, total, cash/Twint, monnaie à rendre), chiffres de la roulette du jour, **cagnotte totale** (bouteilles + roulette − bonbons), derniers tirages.
- **Gros lot** : plein écran orange avec confettis, « GAGNÉ ! », consigne pour recevoir la bouteille.
- Polices de la maquette : remplaçantes (Baloo 2, Nunito, Caveat). Le vrai site garde les polices de la marque : Ackbar, Dustismo, Caveat.

## La roue (inchangée)
| Lot | Cases | Chance par lancer | Coût |
|---|---|---|---|
| 🥤 Gaïa offerte | 1 | 5 % | 1 bouteille du stock (4 CHF) |
| 🎟️ Bon de 2 CHF | 2 | 10 % | 2 CHF au plus, quand il est utilisé |
| 🍬 Bonbons | 3 | 15 % | 1 ou 2 paquets à 0,219 CHF |
| 🔁 Relance gratuite | 2 | 10 % | 0 |
| ❌ Perdu | 12 | 60 % | 0 |

Sur 50 parties (50 CHF) : environ 24 à 26 CHF de bénéfice en moyenne ; 9 fois sur 10 entre 12 et 38 CHF.

## Fichiers du projet
| Fichier | Rôle |
|---|---|
| `index.html` | Structure : en-tête (logo, mode, jour, onglets) et toutes les vues (Vente, Roue, Caisse roulette, Historique, Bilan) |
| `css/style.css` | Le design Gaïa repris du site actuel (couleurs, polices, cartes), plus la roue et les confettis |
| `js/caisse.js` | Le code de la caisse actuelle, corrigé et commenté en français |
| `js/roulette.js` | Les 20 cases, le tirage, le dessin de la roue, l'animation, les confettis, la vente de parties |
| `assets/` | Copié tel quel : polices, logos, texture pêche, module Excel |
| `test.html` | Simule 100 000 tirages et compare aux chances affichées |
| `LISEZ-MOI.txt` | Mode d'emploi mis à jour (mode Roulette, bons de 2 CHF) |

## Comment la roulette rejoint la caisse
- **Sélecteur de mode** dans l'en-tête. Mode Bouteilles : onglets Vente, Historique, Bilan (comme aujourd'hui). Mode Roulette : onglets Roue, Caisse roulette, Historique, Bilan. Historique et Bilan sont communs aux deux modes.
- **Vendre des parties** : 1 CHF la partie, cash ou Twint, monnaie à rendre. Chaque partie payée ajoute 1 au compteur de la roue.
- **Lancer** : possible seulement s'il reste une partie payée. Une relance gratuite rend la partie sans paiement.
- **Résultat enregistré** pour chaque tirage (numéro, heure, jour, lot). Pour les bonbons, la caisse choisit 1 ou 2 paquets.
- **Gaïa gagnée** : sort du stock (« bouteilles restantes » baisse) sans entrer d'argent.
- **Bon de 2 CHF** : nouveau compteur « Bons roulette (−2 CHF) » dans la vente de bouteilles, à côté des coupons de 1 CHF déjà présents. On suit les bons donnés et les bons utilisés.
- **Cagnotte totale et Bilan** : ventes de bouteilles + parties de roulette − coût des bonbons. Le tableau « Ventes » reçoit une ligne Roulette, la rentabilité tient compte de tout.
- **Réglages** (onglet Bilan) : prix d'une partie (1 CHF), valeur du bon roulette (2 CHF), prix d'un paquet de bonbons (0,219 CHF).
- **Sauvegardes** : même enregistrement sur l'appareil, étendu aux parties et tirages. Les anciennes sauvegardes restent importables. L'export Excel reçoit une feuille « Roulette ».

## Bugs repérés en lisant la caisse actuelle (à confirmer en testant)
1. Prix d'une bouteille mis à 0 dans Réglages → le Bilan affiche « Encore environ Infinity bouteilles » (division par zéro).
2. « Bouteilles restantes » peut devenir négatif si les ventes dépassent la production.
3. Si les coupons couvrent tout le prix (total 0 CHF) en cash, il faut taper « 0 » pour valider. Le bon de 2 CHF rendra ce cas plus fréquent.
4. Après une vente, le curseur va dans « Montant donné » même en Twint (le test regarde le mauvais élément).
5. Import de sauvegarde : l'identifiant d'une vente est inséré dans la page sans protection. Un fichier modifié pourrait y glisser du code. À sécuriser.
6. L'heure d'annulation d'une vente est perdue au rechargement (le nettoyage des données l'oublie).
7. Les jours sont fixes (Vendredi, Samedi) et choisis à la main : si on oublie de changer de jour, les ventes vont dans le mauvais jour. Proposition : afficher un rappel si le jour choisi ne correspond pas au jour réel.
→ L'utilisateur peut aussi indiquer les bugs qu'il a vus lui-même.

## Choix techniques et pourquoi
- **On garde HTML, CSS, JavaScript simples, sans outil** : comme la caisse actuelle, tout marche hors ligne en ouvrant `index.html`.
- **On découpe le fichier unique en plusieurs fichiers** (structure, design, caisse, roulette) : plus lisible, et la roulette ne risque pas de casser la caisse.
- **Tirage d'abord, animation ensuite**, avec le générateur de hasard sécurisé du navigateur (`crypto.getRandomValues`).
- **Une seule liste de 20 cases** pour dessiner la roue, tirer au sort et remplir le tableau des chances.
- **Roue en SVG**, rotation en CSS (4 à 5 s, ralentissement final), confettis faits main, animations réduites si l'appareil le demande.

## Ouverture sur iPad + Mac (ajouté pendant la construction)
- `Lancer la caisse.command` (double-clic) démarre `serveur.py` : le site est servi au Mac (http://localhost:8000) et à l'iPad (http://MacBook-Pro-de-Killian.local:8000, même Wi-Fi).
- Le serveur garde toutes les ventes dans `donnees/caisse.json` (ignoré par git) : le Mac et l'iPad partagent ventes, roulette et cagnotte (lecture toutes les 3 s). Hors connexion, chaque appareil continue seul et renvoie ses ventes plus tard.
- Sécurité : code de la caisse (6 chiffres) dans `.env` (`CAISSE_CODE`), demandé une fois par l'iPad ; le Mac (localhost) n'en a pas besoin. Le serveur ne montre jamais `.env`, les dossiers cachés, `donnees/`, les `.py`, `.command`, `.md` ; il refuse les envois qui ne sont pas du JSON (protège contre un autre site ouvert dans le navigateur).
- iPad : icône d'app (déesse) et affichage plein écran via « Sur l'écran d'accueil ».

## Résultats des tests (navigateur, 27/11/2026)
- Roue : la case sous la flèche correspond toujours au tirage enregistré ; la carte ne dévoile rien pendant la rotation.
- test.html : chances conformes (écart < 0,2 point) ; 50 parties → 24 à 26 CHF de bénéfice moyen, perte 0,06 à 0,2 %.
- Bugs corrigés et vérifiés : total à 0 CHF validable, plus d'« Infinity », stock jamais négatif, identifiants vérifiés à l'import, heure d'annulation gardée, clavier de l'iPad qui ne s'ouvre plus tout seul, rappel si le jour choisi ne correspond pas au jour réel.
- Polices : le point « · » était un symbole bizarre (Ackbar) ou vide (Dustismo) → remplacé par la police système.

## Valider le gain (ajouté le 27/11/2026)
- Chaque tirage a un statut : « attente », « valide » ou « refuse ». Gaïa, bon et bonbons commencent « en attente » ; perdu et relance sont validés tout seuls.
- Seuls les gains validés comptent : stock (Gaïa), bons utilisables, coût des bonbons. Un gain refusé reste dans l'historique et le bilan (colonne « Refusés »).
- « Lancé par erreur » annule le tirage : la partie est rendue.
- La fenêtre revient si la page est rechargée, ou sur un autre appareil (onglet Roue), tant que personne n'a décidé ; elle se ferme si le gain est décidé ailleurs.
- Testé : refus, bonbons 2 paquets validés, Gaïa lancée par erreur (partie rendue), rechargement avec gain en attente.

## Version « full local » (construite le 27/11/2026, sans GitHub)
- Bilan > « Mode sans lien » : rôle de CET appareil (gardé sur l'appareil) : Tout / Roulette seule / Bouteilles + report.
- Roulette seule : sélecteur de mode caché, carte « À reporter » dans Caisse roulette (depuis le dernier « Marquer comme reporté », par jour, gains validés seulement ; prévient s'il reste des gains à valider).
- Bouteilles + report : onglet « Report roulette » (parties, cash, Twint, Gaïa, bons, paquets) → enregistrement `kind: "report"`, compté dans statsR (cagnotte, caisse cash/Twint, bilan, Excel), annulable. Avertissement si argent ≠ parties × prix (non bloquant).
- Bons de 2 CHF : avertissement au lieu de blocage sur l'appareil « Bouteilles + report ».
- AirDrop : export/import de sauvegarde ; alerte si la roulette importée a aussi été reportée à la main le même jour.
- Testé : deux appareils non reliés (ouverts par double-clic), report, cagnotte 3,56 CHF juste, import AirDrop + annulation du report en double.
- Limite : un iPad ne peut pas ouvrir la caisse depuis un dossier de fichiers. Sans le Mac, l'iPad a besoin d'une solution à choisir (voir ci-dessous).

## iPad sans le Mac : options proposées à l'utilisateur
1. Partage de connexion d'un iPhone : Mac + iPad dessus → version reliée (rien à construire).
2. Installation locale sécurisée : le Mac crée un certificat, envoyé par AirDrop et approuvé dans les Réglages de l'iPad ; après une première ouverture, la caisse marche sur l'iPad sans Mac ni réseau (mode hors ligne).
3. Tout sur le Mac (roulette + bouteilles sur le même écran).

## Version hors ligne (publiée le 28/11/2026)
- Adresse : https://killianeduvaud.github.io/jeux-de-la-roulette-gaia/ (dépôt public killianeduvaud/jeux-de-la-roulette-gaia).
- sw.js garde une copie des 18 fichiers (internet d'abord, copie si pas de réseau) ; activé seulement sur *.github.io.
- Sur github.io : en-tête « Caisse du PO · hors ligne », icône « Gaïa hors ligne », jamais de lien avec le Mac.
- Testé : rechargement sans internet OK (police, Excel, vente, tirage). `.env` absent du site.
- Après une modification : commit + push, puis changer `CACHE` dans sw.js si besoin de forcer une copie neuve.

## Version « une seule caisse » (28/11/2026, après l'essai sur iPad)
- Demandes : utiliser seulement la version hors ligne ; roue lançable sans limite, qui n'envoie rien à la caisse ; caisse bouteilles et caisse roulette fusionnées ; pouvoir encaisser seulement des parties ; bouton spécial quand quelqu'un gagne une Gaïa.
- Onglets : Caisse, Roue, Historique, Bilan (plus de sélecteur Bouteilles / Roulette).
- Enregistrements : `kind: "bouteille"` (qty, parties, coupons, bons, prix de chaque chose) et `kind: "gaia"` (Gaïa gagnée, numérotée G1, G2…). Les anciens enregistrements parties / tirage / report sont ignorés (c'était des données d'essai).
- Supprimé : serveur.py, « Lancer la caisse.command », code de la caisse, rôles d'appareil, report, fenêtre « Valider le gain », coût des bonbons (la roue n'enregistre plus les bonbons). Le bon de 2 CHF n'est plus vérifié par la roue : le caissier regarde le bon du client.
- sw.js : CACHE = "gaia-caisse-v2" pour que l'iPad prenne la nouvelle version.
- Testé dans le navigateur : parties seules (2 CHF, rendu 3 CHF), vente vide refusée, vente mixte Twint 8 CHF (2 bout. − coupon − bon + 3 parties), Gaïa gagnée (stock −1, double appui), annulation, bilan (cagnotte 10 CHF = 5 + 5), roue lancée deux fois sans rien enregistrer, écran gros lot, rechargement, aucune erreur.

## Roue : 3e relance et blocs « perdu » (28/11/2026)
- La case 2 (perdu) devient relance : 20 cases, Gaïa 5 %, bon 10 %, bonbons 15 %, relance 15 %, perdu 55 %.
- dessinerRoue (js/roulette.js) regroupe les cases « perdu » qui se suivent (y compris par-dessus la fin et le début de la roue) en une seule part avec une seule icône. Le tirage reste fait case par case (1 chance sur 20 chacune).
- Testé : 60 positions (20 cases × centre et bords ± 7°) → la flèche tombe toujours sur la couleur du lot tiré. sw.js : CACHE = "gaia-caisse-v3".

## Don de soutien (28/11/2026)
- Champ « Don de soutien » dans Nouvelle vente : montant tapé ou boutons 1 / 2 / 5 / 10 CHF (réappuyer enlève le don). Ajouté au total ; un don seul est possible ; un montant invalide bloque la vente.
- Enregistré dans la vente (`don`), compté dans la cagnotte (ligne « Dons de soutien »), le Bilan (colonne Dons), l'historique (colonne Don) et l'Excel. sw.js : CACHE = "gaia-caisse-v4".
- Testé : bouteille + don 2 → 6 CHF, rendu 4 sur 10 ; don seul 3,50 en Twint ; « abc » bloqué ; cagnotte 9,50 = 4 + 5,50.

## Roue plein écran + chances cachées (28/11/2026)
- Bouton « Plein écran » dans la carte de la roue : classe `roue-plein` sur body (cache en-tête, onglets, pied de page, aide) + plein écran du navigateur quand il le permet (requestFullscreen / webkit). Roue agrandie à la hauteur de l'écran ; logo Gaïa au-dessus du dernier tirage (paysage). Bouton « Revenir » fixe dans le coin ; Échap ou sortie du plein écran du navigateur → retour normal.
- Tableau « Les chances, en vrai » caché par défaut ; bouton « ⋯ » pour l'ouvrir (fenêtre dans le coin en plein écran), « Fermer » pour le cacher. Les chances affichées restent calculées depuis CASES.
- Petit écran : les boutons passent au-dessus du titre. sw.js : CACHE = "gaia-caisse-v5".
- Testé : iPad couché (roue 630 px, sans défilement), debout, téléphone, lancer en plein écran, retour sur l'onglet Roue.

## Étiquette « 1 CHF la partie » (28/11/2026)
- Sous « Tente ta chance ! », étiquette jaune (couleur sun) légèrement penchée ; le chiffre vient de cfg.partie (Réglages). Plus grande en plein écran ; la taille de la roue en plein écran laisse sa place (100dvh − 260 px couché, − 410 px debout).
- Petits boutons (Plein écran, ⋯) désormais sur leur propre ligne au-dessus du titre (ils collaient au titre sur iPad). sw.js : CACHE = "gaia-caisse-v6".
- Testé : écart étiquette / flèche 16 px (normal) et 13 px (plein écran), pas de défilement en plein écran, boutons jamais sur le titre.

## Étiquette de prix à droite en plein écran (28/11/2026)
- Demande : la roue ne tenait pas bien à gauche avec l'étiquette au-dessus. En plein écran couché, l'étiquette `.prix-roue` est cachée et une copie `.prix-cote` s'affiche dans la colonne de droite sous le logo (plus grande). La roue reprend 100dvh − 190 px (630 px sur iPad couché). Debout : étiquette au-dessus de la roue, comme avant.
- Boutons Revenir / ⋯ : marge de 12 px avec le bord de l'écran. sw.js : CACHE = "gaia-caisse-v7".

## Correction tactile (28/11/2026)
- Retour : « le bouton de la roue ne marche pas en tactile ». Rien ne recouvre les boutons (vérifié). Cause probable : l'appel au plein écran du navigateur (requestFullscreen), mal géré par Safari iPad.
- Corrigé : plus d'appel au plein écran du navigateur (le plein écran reste en CSS, classe roue-plein). Fonction toucher() (js/roulette.js) : action dès que le doigt se lève sur le bouton (pointerup touch, ignoré si le doigt est levé en dehors), clic suivant ignoré 800 ms ; souris et clavier inchangés. Utilisée pour Lancer, Fermer (gros lot), Plein écran/Revenir, ⋯, Fermer (chances) et le bouton « Gaïa remise au client ». sw.js : CACHE = "gaia-caisse-v8".
- Testé (écran tactile simulé, iPad couché) : chaque bouton agit une seule fois, doigt levé dehors ignoré, roue lancée, Gaïa en 2 appuis, souris OK, aucune erreur.

## Prochaine action
En ligne (28/11). L'utilisateur fait la mise à jour de l'iPad (ouvrir l'icône avec internet, fermer, rouvrir) et vérifier au doigt sur le vrai iPad.
