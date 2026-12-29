"""Réglages communs du Cockpit Kit : lus dans l'environnement, sinon dans /etc/cockpit/cockpit.env (secours).

Les services systemd les reçoivent par EnvironmentFile ; un script lancé à la main les retrouve ici.
Jamais de chemin en dur ailleurs : tout le monde importe kitconf.
"""
import os

FICHIER = os.environ.get("COCKPIT_ENV", "/etc/cockpit/cockpit.env")
DEFAUTS = {
    "COCKPIT_HOME": "/opt/cockpit", "COCKPIT_DATA": "/var/lib/cockpit", "COCKPIT_ESPACE": "/root/espace-claude",
    "COCKPIT_URL": "", "COCKPIT_PRENOM": "", "PORT_COCKPIT": "9131", "PORT_JETONS": "9130", "PORT_DICTEE": "9151",
    "CLAUDE_BIN": "/opt/cockpit/claude/bin/claude", "CLAUDE_VRAI": "/root/.local/bin/claude",
    "COCKPIT_FORFAIT": "pro",
    "COCKPIT_UNITE": "cockpit-claude",  # préfixe des unités systemd des tours Claude
}


def _lire_fichier(chemin):
    vals = {}
    try:
        with open(chemin, encoding="utf-8") as f:
            for l in f:
                l = l.strip()
                if not l or l.startswith("#") or "=" not in l:
                    continue
                k, v = l.split("=", 1)
                vals[k.strip()] = v.strip().strip('"').strip("'")
    except OSError:
        pass
    return vals


_FICHIER = _lire_fichier(FICHIER)


def get(cle, defaut=None):
    return os.environ.get(cle) or _FICHIER.get(cle) or DEFAUTS.get(cle, defaut) or (defaut or "")


HOME = get("COCKPIT_HOME")
DATA = get("COCKPIT_DATA")
ESPACE = get("COCKPIT_ESPACE")
URL = get("COCKPIT_URL").rstrip("/")
PRENOM = get("COCKPIT_PRENOM")
PORT_COCKPIT = int(get("PORT_COCKPIT"))
PORT_JETONS = int(get("PORT_JETONS"))
PORT_DICTEE = int(get("PORT_DICTEE"))
CLAUDE_BIN = get("CLAUDE_BIN")
CLAUDE_VRAI = get("CLAUDE_VRAI")
UNITE = get("COCKPIT_UNITE")
COMPTES = os.path.join(DATA, "comptes", "comptes.json")
VENV_PY = os.path.join(HOME, ".venv", "bin", "python")
PATH_ROBOTS = os.path.join(HOME, "claude", "bin") + ":/root/.local/bin:/usr/local/bin:/usr/bin:/bin"


def env_tour():
    """Les réglages à transmettre à un tour Claude lancé par systemd-run (il ne relit pas l'environnement du Cockpit)."""
    cles = list(DEFAUTS) + ["COCKPIT_ENV"]
    return {k: get(k) for k in cles if get(k)}

# Abonnement Claude : « pro » (≈ 20 €, petit quota) ou « max » (≈ 100 € et plus). « pro » = mode économe : Sonnet par défaut, effort moyen,
# contexte résumé plus tôt, petits appels d'IA de confort réduits. Se change dans /etc/cockpit/cockpit.env (COCKPIT_FORFAIT), voir forfait.sh.
FORFAIT = get("COCKPIT_FORFAIT").strip().lower()
ECONOME = FORFAIT != "max"
