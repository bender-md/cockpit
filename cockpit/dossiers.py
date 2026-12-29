#!/usr/bin/env python3
"""Ce qui prend de la place sur le serveur (calcul lent : une fois par jour, cockpit-dossiers.timer).

Écrit $COCKPIT_DATA/historique/dossiers.json, relu par collecte.py pour la page Serveur :
- les plus gros dossiers de /root (cachés compris) et de /opt ;
- Docker (images, conteneurs, volumes, cache) et ce qui est récupérable, s'il est installé ;
- les caches qu'on peut vider sans rien perdre (ils se recréent seuls).
"""
import json
import os
import shutil
import subprocess
import time

import kitconf

SORTIE = os.path.join(kitconf.DATA, "historique", "dossiers.json")
# seulement ce qui se jette vraiment sans rien perdre : /root/.cache contient aussi les navigateurs de test et les modèles de voix
CACHES = ["/root/.cache/pip", "/root/.npm", "/root/.cache/yt-dlp", "/root/.cache/mesa_shader_cache"]


def du(racine):
    if not os.path.isdir(racine):
        return []
    r = subprocess.run(["du", "-x", "-b", "-d1", racine], capture_output=True, text=True, timeout=1800)
    lignes = [l.split("\t", 1) for l in r.stdout.splitlines() if "\t" in l]
    return sorted(([c, int(t)] for t, c in lignes if c != racine), key=lambda x: -x[1])


def taille(chemin):
    if not os.path.exists(chemin):
        return 0
    r = subprocess.run(["du", "-x", "-s", "-b", chemin], capture_output=True, text=True, timeout=600)
    return int(r.stdout.split()[0]) if r.stdout else 0


def docker():
    if not shutil.which("docker"):
        return []
    r = subprocess.run(["docker", "system", "df", "--format", "{{json .}}"], capture_output=True, text=True, timeout=120)
    res = []
    for l in r.stdout.splitlines():
        try:
            d = json.loads(l)
            res.append({"type": d.get("Type"), "taille": d.get("Size"), "recuperable": d.get("Reclaimable")})
        except Exception:
            pass
    return res


if __name__ == "__main__":
    os.makedirs(os.path.dirname(SORTIE), exist_ok=True)
    data = {"le": time.time(), "root": du("/root")[:15], "opt": du("/opt")[:6], "docker": docker(),
            "caches": [[c, taille(c)] for c in CACHES]}
    with open(SORTIE + ".tmp", "w") as f:
        json.dump(data, f, ensure_ascii=False)
    os.replace(SORTIE + ".tmp", SORTIE)
