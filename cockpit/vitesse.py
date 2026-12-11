#!/usr/bin/env python3
"""Vitesse Internet du serveur (toutes les 6 h, cockpit-vitesse.timer ; ou bouton « Mesurer maintenant » de la page Serveur).

Mesure contre speed.cloudflare.com (rien à installer) : latence = médiane de 5 connexions,
débit descendant = meilleur de 2 téléchargements de 50 Mo (Cloudflare refuse au-delà), débit montant = 40 Mo envoyés.
Une réponse incomplète (code ≠ 200, taille différente) n'est pas comptée.
Résultats ajoutés à $COCKPIT_DATA/historique/vitesse.jsonl (les 120 derniers, soit ~30 jours), relus par collecte.py.
"""
import json
import os
import statistics
import subprocess
import time

import kitconf

FICHIER = os.path.join(kitconf.DATA, "historique", "vitesse.jsonl")
BASE = "https://speed.cloudflare.com"


def curl(*args):
    r = subprocess.run(["curl", "-s", "-o", "/dev/null", "--max-time", "60", *args],
                       capture_output=True, text=True, timeout=90)
    return r.stdout.split() if r.returncode == 0 else None


def mesurer():
    res = {"t": round(time.time())}
    connexions = [float(x[0]) for x in (curl("-w", "%{time_connect}", BASE + "/__down?bytes=0") for _ in range(5)) if x]
    res["latence_ms"] = round(statistics.median(connexions) * 1000, 1) if connexions else None
    vitesses = []
    for _ in range(2):
        d = curl("-w", "%{http_code} %{size_download} %{speed_download}", BASE + "/__down?bytes=50000000")
        if d and d[0] == "200" and d[1] == "50000000":
            vitesses.append(float(d[2]))
    res["descendant_mbits"] = round(max(vitesses) * 8 / 1e6) if vitesses else None
    envoi = "/tmp/cockpit-vitesse.bin"
    with open(envoi, "wb") as f:
        f.write(os.urandom(40_000_000))
    try:
        u = curl("-w", "%{http_code} %{size_upload} %{speed_upload}", "-X", "POST", "--data-binary", "@" + envoi, BASE + "/__up")
        ok = u and u[0] == "200" and u[1] == "40000000"
        res["montant_mbits"] = round(float(u[2]) * 8 / 1e6) if ok else None
    finally:
        os.remove(envoi)
    return res


if __name__ == "__main__":
    os.makedirs(os.path.dirname(FICHIER), exist_ok=True)
    nouveau = mesurer()
    try:
        with open(FICHIER) as f:
            anciens = [l for l in f if l.strip()][-119:]
    except FileNotFoundError:
        anciens = []
    with open(FICHIER + ".tmp", "w") as f:
        f.write("".join(anciens) + json.dumps(nouveau) + "\n")
    os.replace(FICHIER + ".tmp", FICHIER)
    print(json.dumps(nouveau))
