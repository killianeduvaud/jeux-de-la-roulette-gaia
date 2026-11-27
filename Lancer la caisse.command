#!/bin/bash
# Double-cliquez sur ce fichier pour lancer la caisse Gaïa.
# Le site s'ouvre sur ce Mac, et l'iPad peut l'ouvrir (même Wi-Fi).
cd "$(dirname "$0")" || exit 1
export PATH="/opt/homebrew/bin:/usr/local/bin:/usr/bin:/bin:$PATH"

if ! command -v python3 >/dev/null 2>&1; then
  echo "Python 3 n'est pas installé sur ce Mac."
  echo "Tapez « xcode-select --install » dans le Terminal, puis relancez ce fichier."
  read -r -p "Appuyez sur Entrée pour fermer."
  exit 1
fi

# caffeinate : empêche le Mac de se mettre en veille tant que la caisse est lancée
exec caffeinate -i python3 serveur.py
