#!/usr/bin/env python3
"""Serveur local de la caisse Gaïa.

Lancez-le en double-cliquant sur « Lancer la caisse.command ».
- Il sert le site au Mac et à l'iPad (connectés au même Wi-Fi).
- Il garde une copie de toutes les ventes sur le Mac, dans donnees/caisse.json :
  le Mac et l'iPad voient alors les mêmes ventes et la même cagnotte.
- L'iPad doit taper une fois le code de la caisse (rangé dans le fichier .env,
  et affiché dans cette fenêtre). Le Mac lui-même n'en a pas besoin.
"""
import http.server
import json
import os
import re
import secrets
import subprocess
import sys
import threading
import webbrowser
from urllib.parse import unquote, urlparse

PORT = 8000
DOSSIER = os.path.dirname(os.path.abspath(__file__))
FICHIER_ENV = os.path.join(DOSSIER, ".env")
DOSSIER_DONNEES = os.path.join(DOSSIER, "donnees")
FICHIER_DONNEES = os.path.join(DOSSIER_DONNEES, "caisse.json")
ID_OK = re.compile(r"^[A-Za-z0-9_-]{1,60}$")
TAILLE_MAX = 64 * 1024       # taille maximale d'un envoi (octets)
NOMBRE_MAX = 50000           # nombre maximal d'enregistrements gardés
verrou = threading.Lock()


def lire_code():
    """Lit CAISSE_CODE dans .env. S'il n'existe pas, en crée un (6 chiffres)."""
    texte = ""
    if os.path.exists(FICHIER_ENV):
        with open(FICHIER_ENV, encoding="utf-8") as f:
            texte = f.read()
        for ligne in texte.splitlines():
            ligne = ligne.strip()
            if ligne.startswith("CAISSE_CODE="):
                code = ligne.split("=", 1)[1].strip().strip('"').strip("'")
                if code:
                    return code
    code = f"{secrets.randbelow(1000000):06d}"
    with open(FICHIER_ENV, "a", encoding="utf-8") as f:
        if texte and not texte.endswith("\n"):
            f.write("\n")
        f.write("# Code demandé par l'iPad pour partager les ventes de la caisse Gaïa\n")
        f.write(f"CAISSE_CODE={code}\n")
    return code


def charger():
    """Relit les ventes gardées sur le Mac."""
    try:
        with open(FICHIER_DONNEES, encoding="utf-8") as f:
            d = json.load(f)
        if isinstance(d, dict):
            ventes = d.get("sales") if isinstance(d.get("sales"), dict) else {}
            config = d.get("config") if isinstance(d.get("config"), dict) else None
            return {"sales": ventes, "config": config}
    except FileNotFoundError:
        pass
    except (ValueError, OSError):
        # Fichier abîmé : on le met de côté au lieu de l'écraser
        os.replace(FICHIER_DONNEES, FICHIER_DONNEES + ".abime")
        print("Attention : donnees/caisse.json était abîmé, il a été renommé en caisse.json.abime")
    return {"sales": {}, "config": None}


def enregistrer():
    """Écrit les ventes sur le disque (d'abord dans un fichier temporaire : jamais de fichier à moitié écrit)."""
    os.makedirs(DOSSIER_DONNEES, exist_ok=True)
    temporaire = FICHIER_DONNEES + ".tmp"
    with open(temporaire, "w", encoding="utf-8") as f:
        json.dump(donnees, f, ensure_ascii=False)
    os.replace(temporaire, FICHIER_DONNEES)


def nombre(valeur):
    try:
        return float(valeur)
    except (TypeError, ValueError):
        return 0.0


class Caisse(http.server.SimpleHTTPRequestHandler):
    extensions_map = {**http.server.SimpleHTTPRequestHandler.extensions_map,
                      ".webmanifest": "application/manifest+json", ".js": "text/javascript",
                      ".svg": "image/svg+xml", ".json": "application/json"}

    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=DOSSIER, **kwargs)

    def end_headers(self):
        # L'iPad recharge toujours la dernière version des fichiers
        self.send_header("Cache-Control", "no-cache")
        super().end_headers()

    def log_message(self, *args):
        pass  # pas de message technique à chaque fichier demandé

    # --- Ce qui n'est jamais montré : .env, dossiers cachés, ventes brutes, scripts, notes ---
    def interdit(self):
        parties = [p for p in unquote(urlparse(self.path).path).split("/") if p]
        if any(p.startswith(".") for p in parties):
            return True
        if parties and parties[0] == "donnees":
            return True
        if parties and parties[-1].lower().endswith((".py", ".command", ".md")):
            return True
        return False

    def code_ok(self):
        # Sur le Mac lui-même (adresse « localhost »), pas besoin de code
        hote = (self.headers.get("Host") or "").split(":")[0].lower()
        if self.client_address[0] in ("127.0.0.1", "::1") and hote in ("localhost", "127.0.0.1"):
            return True
        recu = (self.headers.get("X-Caisse-Code") or "").encode("utf-8")
        return secrets.compare_digest(recu, CODE.encode("utf-8"))

    def repondre(self, statut, objet):
        corps = json.dumps(objet, ensure_ascii=False).encode("utf-8")
        self.send_response(statut)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(corps)))
        self.end_headers()
        self.wfile.write(corps)

    def do_GET(self):
        chemin = urlparse(self.path).path
        if chemin == "/api/etat":
            if not self.code_ok():
                return self.repondre(401, {"erreur": "code"})
            with verrou:
                etat = {"sales": list(donnees["sales"].values()), "config": donnees["config"]}
            return self.repondre(200, etat)
        if self.interdit():
            return self.send_error(404)
        if chemin.endswith("/") and not os.path.isfile(os.path.join(DOSSIER, unquote(chemin).lstrip("/"), "index.html")):
            return self.send_error(404)  # pas de liste des fichiers
        return super().do_GET()

    def do_HEAD(self):
        if self.interdit():
            return self.send_error(404)
        return super().do_HEAD()

    def do_POST(self):
        chemin = urlparse(self.path).path
        if chemin not in ("/api/sales", "/api/config"):
            return self.send_error(404)
        # Exige du JSON : un autre site ouvert dans le navigateur ne peut pas écrire ici
        if not (self.headers.get("Content-Type") or "").startswith("application/json"):
            return self.repondre(415, {"erreur": "json attendu"})
        if not self.code_ok():
            return self.repondre(401, {"erreur": "code"})
        try:
            taille = int(self.headers.get("Content-Length", "0"))
        except ValueError:
            taille = -1
        if taille <= 0 or taille > TAILLE_MAX:
            return self.repondre(400, {"erreur": "taille"})
        try:
            objet = json.loads(self.rfile.read(taille).decode("utf-8"))
        except (ValueError, UnicodeDecodeError):
            return self.repondre(400, {"erreur": "json"})
        if not isinstance(objet, dict):
            return self.repondre(400, {"erreur": "objet attendu"})

        with verrou:
            if chemin == "/api/sales":
                ident = objet.get("id")
                if not isinstance(ident, str) or not ID_OK.match(ident):
                    return self.repondre(400, {"erreur": "id"})
                ancien = donnees["sales"].get(ident)
                if ancien is None and len(donnees["sales"]) >= NOMBRE_MAX:
                    return self.repondre(507, {"erreur": "trop de ventes"})
                if ancien and ancien.get("void") is True and objet.get("void") is not True:
                    objet = ancien  # une vente annulée le reste
                donnees["sales"][ident] = objet
            else:
                ancien = donnees["config"] or {}
                if nombre(objet.get("updatedAt")) >= nombre(ancien.get("updatedAt")):
                    donnees["config"] = objet
            enregistrer()
        return self.repondre(200, {"ok": True})


def adresses():
    """Nom du Mac sur le réseau (ne change pas) et son adresse IP actuelle."""
    def commande(*args):
        try:
            return subprocess.run(args, capture_output=True, text=True, timeout=3).stdout.strip()
        except Exception:
            return ""
    nom = commande("scutil", "--get", "LocalHostName")
    ips = [ip for ip in (commande("ipconfig", "getifaddr", i) for i in ("en0", "en1")) if ip]
    return nom, ips


if __name__ == "__main__":
    CODE = lire_code()
    donnees = charger()
    try:
        serveur = http.server.ThreadingHTTPServer(("0.0.0.0", PORT), Caisse)
    except OSError:
        print("\nLa caisse est déjà lancée (ou le port 8000 est occupé).")
        print("Le navigateur s'ouvre sur la caisse déjà lancée.\n")
        webbrowser.open(f"http://localhost:{PORT}")
        input("Appuyez sur Entrée pour fermer cette fenêtre.")
        sys.exit(0)

    nom, ips = adresses()
    trait = "─" * 58
    print(f"\n{trait}\n  CAISSE GAÏA : lancée\n{trait}")
    print(f"\n  Sur ce Mac :   http://localhost:{PORT}   (s'ouvre tout seul)")
    print("\n  Sur l'iPad (même Wi-Fi), tapez dans Safari :")
    if nom:
        print(f"      http://{nom}.local:{PORT}")
    for ip in ips:
        print(f"      ou http://{ip}:{PORT}")
    print(f"\n  Code de la caisse (demandé une fois par l'iPad) :  {CODE}")
    print("\n  Laissez cette fenêtre ouverte pendant la vente.")
    print("  Pour arrêter : fermez la fenêtre, ou Ctrl + C.")
    print(f"  Les ventes sont gardées sur le Mac dans : donnees/caisse.json\n{trait}\n")
    if "--sans-navigateur" not in sys.argv:
        webbrowser.open(f"http://localhost:{PORT}")
    try:
        serveur.serve_forever()
    except KeyboardInterrupt:
        print("\nCaisse arrêtée. Les ventes restent dans donnees/caisse.json.")
