#!/usr/bin/env bash
# Fabrique le raccourci Apple « Envoyer au Cockpit » (l'AirDrop maison, iPhone ET Mac) avec l'adresse du Cockpit,
# compilé par Cherri et signé par HubSign.
#   fabriquer.sh <COCKPIT_URL> [dossier de sortie]
# Sortie (par défaut $COCKPIT_DATA/raccourcis) : « Envoyer au Cockpit.shortcut », servi par le serveur dictée :
# <COCKPIT_URL>/dictee/raccourci (à ouvrir sur l'iPhone ou le Mac).
set -euo pipefail
ICI="$(cd "$(dirname "$0")" && pwd)"
URL="${1:-${COCKPIT_URL:-}}"
URL="${URL%/}"
if [[ ! "$URL" =~ ^https://[A-Za-z0-9.-]+(:[0-9]+)?$ ]]; then
  echo "Donne l'adresse du Cockpit, ex. : $0 https://ma-machine.tail1234.ts.net" >&2; exit 1
fi
SORTIE="${2:-${COCKPIT_DATA:-/var/lib/cockpit}/raccourcis}"
mkdir -p "$SORTIE"

# --- Cherri v2.3.0 (compilateur de raccourcis) : binaire Linux de la release officielle, vérifié par son empreinte
VERSION=v2.3.0
CHERRI="$ICI/bin/cherri"
if [ ! -x "$CHERRI" ]; then
  case "$(uname -m)" in
    x86_64) ARCH=linux-x86_64; SHA=7ab2c384b7b26e7c72a30a8dfa56f89dae12c4068b7951bc1e3193f3698edbe9 ;;
    aarch64|arm64) ARCH=linux-arm64; SHA=05f81502a73fc25b913f9548500e121f39d2bd4ccccd46c56c0453b37f28cc48 ;;
    *) echo "Processeur $(uname -m) non prévu par Cherri" >&2; exit 1 ;;
  esac
  T="$(mktemp -d)"
  echo "Téléchargement de Cherri $VERSION ($ARCH)…"
  curl -fsSL -o "$T/cherri.zip" "https://github.com/electrikmilk/cherri/releases/download/$VERSION/cherri_$ARCH.zip"
  echo "$SHA  $T/cherri.zip" | sha256sum -c --quiet - || { echo "Empreinte de Cherri incorrecte, arrêt." >&2; rm -rf "$T"; exit 1; }
  mkdir -p "$ICI/bin"
  python3 -c "import zipfile,sys; zipfile.ZipFile(sys.argv[1]).extract('cherri', sys.argv[2])" "$T/cherri.zip" "$ICI/bin"
  chmod +x "$CHERRI"; rm -rf "$T"
fi

# --- compilation (sans signer) puis signature HubSign par signer.py (corrige au passage l'action brute d'envoi)
TRAVAIL="$(mktemp -d)"
trap 'rm -rf "$TRAVAIL"' EXIT
fabriquer() {  # <source.cherri> <nom du raccourci>
  local src="$1" nom="$2"
  sed "s#__COCKPIT_URL__#$URL#g" "$ICI/$src" > "$TRAVAIL/$src"
  (cd "$TRAVAIL" && "$CHERRI" "$src" --skip-sign --no-ansi -d > "$TRAVAIL/$src.log" 2>&1) || {
    echo "Cherri n'a pas compilé $src :" >&2; tail -15 "$TRAVAIL/$src.log" >&2; exit 1; }
  [ -f "$TRAVAIL/$nom.plist" ] || { echo "Cherri n'a pas écrit « $nom.plist »" >&2; exit 1; }
  python3 "$ICI/signer.py" "$TRAVAIL/$nom.plist" "$SORTIE/$nom.shortcut" "$nom"
  [ "$(head -c 4 "$SORTIE/$nom.shortcut")" = "AEA1" ] || { echo "« $nom.shortcut » n'est pas signé" >&2; exit 1; }
}
fabriquer envoyer.cherri "Envoyer au Cockpit"
echo "Raccourci « Envoyer au Cockpit » prêt dans $SORTIE (adresse : $URL)"
