#!/usr/bin/env python3
"""Les modèles Claude du menu de l'écran Claude, tenus à jour tout seuls (« dès qu'il y a un nouveau modèle, ça l'ajoute »).

Lit la liste officielle d'Anthropic (/v1/models, avec le jeton d'un des comptes de la rotation) et écrit $COCKPIT_DATA/modeles.json
(servi par serveur.py sur GET /modeles.json) :
- principaux : le plus récent de chaque famille (Opus, Fable, Sonnet, Haiku) → les 4 choix du menu ; lancer.py traduit
  « fable » en ce modèle-là, donc un nouveau Fable sert tout de suite, sans attendre la mise à jour de Claude Code ;
- autres : les versions précédentes (« Plus de modèles »).
Si la liste ne peut pas être lue, l'ancien fichier est gardé tel quel (et sans fichier, claude.js garde sa liste intégrée).
Lancé par cockpit-modeles.timer (toutes les 3 h) ; `python3 modeles.py` pour le faire à la main. Ne consomme aucun quota.
"""
import json
import os
import re
import sys
import time
import urllib.request

ICI = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, ICI)
import kitconf  # noqa: E402

SORTIE = os.path.join(kitconf.DATA, "modeles.json")
FAMILLES = ("opus", "fable", "sonnet", "haiku")  # ordre du menu
DESCRIPTIONS = {"opus": "Pour le travail complexe et les tâches quotidiennes", "fable": "Pour tes défis les plus difficiles",
                "sonnet": "Le plus efficace pour les tâches plus simples", "haiku": "Le plus rapide pour des réponses rapides"}


def jetons():
    """Les jetons des comptes (comptes.json, sinon /root/.claude) : connexion normale, puis jeton d'un an (.jeton-long)."""
    try:
        dossiers = [c["dossier"] for c in json.load(open(kitconf.COMPTES))["comptes"]]
    except Exception:
        dossiers = ["/root/.claude"]
    for d in dossiers:
        try:
            yield json.load(open(os.path.join(d, ".credentials.json")))["claudeAiOauth"]["accessToken"]
        except Exception:
            pass
        try:
            with open(os.path.join(d, ".jeton-long"), encoding="utf-8") as f:
                t = f.read().strip()
            if t:
                yield t
        except OSError:
            pass


def liste_officielle():
    for tok in jetons():
        q = urllib.request.Request("https://api.anthropic.com/v1/models?limit=100", headers={
            "Authorization": "Bearer " + tok, "anthropic-version": "2023-06-01", "anthropic-beta": "oauth-2025-04-20"})
        try:
            data = json.load(urllib.request.urlopen(q, timeout=20)).get("data") or []
            if data:
                return data
        except Exception:
            continue
    return None


def famille(ident):
    m = re.match(r"claude-(opus|fable|sonnet|haiku)-\d", ident)
    return m.group(1) if m else None


def construire(data):
    mods = [m for m in data if famille(m["id"])]
    mods.sort(key=lambda m: m.get("created_at") or "", reverse=True)
    principaux, autres = [], []
    for f in FAMILLES:
        m = next((x for x in mods if famille(x["id"]) == f), None)
        if m:
            principaux.append({"alias": f, "id": m["id"], "nom": m.get("display_name", m["id"]).replace("Claude ", ""),
                               "desc": DESCRIPTIONS[f], "sorti": (m.get("created_at") or "")[:10]})
    vus = {p["id"] for p in principaux}
    for m in mods:
        if m["id"] not in vus:
            autres.append({"id": m["id"], "nom": m.get("display_name", m["id"]).replace("Claude ", ""), "sorti": (m.get("created_at") or "")[:10]})
    return {"maj": int(time.time()), "principaux": principaux, "autres": autres}


def main():
    data = liste_officielle()
    if not data:
        import glob
        connecte = glob.glob("/root/.claude/.credentials.json") + glob.glob("/root/.claude/.jeton-long") + \
            glob.glob(os.path.join(os.environ.get("COCKPIT_DATA", "/var/lib/cockpit"), "comptes/*/.credentials.json"))
        if not connecte:  # installation neuve, compte pas encore branché (étape 5 du guide) : pas une panne
            print("aucun compte Claude connecté pour l'instant : liste des modèles pas encore lue")
            sys.exit(0)
        print("liste des modèles illisible : ancien fichier gardé")
        sys.exit(1)  # le service passe en échec : la page Serveur le montre dans « services en échec »
    neuf = construire(data)
    try:
        ancien = json.load(open(SORTIE))
        connus = {p["id"] for p in ancien.get("principaux", []) + ancien.get("autres", [])}
    except Exception:
        connus = None  # premier passage : rien de « nouveau »
    os.makedirs(os.path.dirname(SORTIE), exist_ok=True)
    tmp = SORTIE + ".tmp"
    with open(tmp, "w") as f:
        json.dump(neuf, f, ensure_ascii=False, indent=1)
    os.replace(tmp, SORTIE)
    nouveaux = [p for p in neuf["principaux"] if connus is not None and p["id"] not in connus]
    print("modèles :", ", ".join(p["nom"] for p in neuf["principaux"]), "· nouveaux :", ", ".join(p["nom"] for p in nouveaux) or "aucun")


if __name__ == "__main__":
    main()
