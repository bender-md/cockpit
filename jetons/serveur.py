#!/usr/bin/env python3
"""Token Tracker (Cockpit Kit) : sert www/ et data.json sur 127.0.0.1:$PORT_JETONS, sans mise en cache par le
navigateur (chaque visite charge la dernière version de la page et des données).
Le Cockpit le montre sous /jetons/ (proxy) : la page n'utilise que des chemins relatifs.

GET  /data.json      dernière collecte ($COCKPIT_DATA/jetons/data.json)
GET  /dictee-stats   chiffres de la dictée (GET http://127.0.0.1:$PORT_DICTEE/stats)
                     (204 si elle ne répond pas : la carte « Dictée » se cache alors)
POST /actualiser     relance la collecte tout de suite (bouton « Actualiser » de la page)
"""
import functools
import http.server
import json
import os
import subprocess
import sys
import threading
import time
import urllib.request

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from collecte import DOSSIER, conf  # noqa: E402  (même lecture de /etc/cockpit/cockpit.env)

RACINE = os.path.dirname(os.path.abspath(__file__))
WWW = os.path.join(RACINE, "www")
VERROU = threading.Lock()
DERNIER = [0.0]
DELAI_MIN = 20  # secondes entre deux actualisations demandées
# unité systemd de la collecte : même unité que le minuteur, donc jamais deux collectes en parallèle.
# JETONS_UNITE vide (essais) : la collecte est lancée directement.
UNITE = os.environ.get("JETONS_UNITE", "jetons-collecte.service")


class SansCache(http.server.SimpleHTTPRequestHandler):
    def end_headers(self):
        self.send_header("Cache-Control", "no-cache, must-revalidate")
        super().end_headers()

    def log_message(self, *args):
        pass

    def repondre(self, code, obj):
        corps = json.dumps(obj).encode()
        self.send_response(code)
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(corps)))
        self.end_headers()
        self.wfile.write(corps)

    def do_GET(self):
        chemin = self.path.split("?")[0]
        if chemin == "/data.json":
            try:
                corps = open(os.path.join(DOSSIER, "data.json"), "rb").read()
            except OSError:
                return self.repondre(503, {"ok": False, "erreur": "pas encore de collecte"})
            self.send_response(200)
            self.send_header("Content-Type", "application/json")
            self.send_header("Content-Length", str(len(corps)))
            self.end_headers()
            self.wfile.write(corps)
            return
        if chemin == "/dictee-stats":
            return self.dictee()
        return super().do_GET()

    def dictee(self):
        port = conf("PORT_DICTEE")
        if not port:
            return self.sans_dictee()
        try:
            with urllib.request.urlopen(f"http://127.0.0.1:{port}/stats", timeout=4) as r:
                corps = r.read()
            json.loads(corps)
        except Exception:
            return self.sans_dictee()
        self.send_response(200)
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(corps)))
        self.end_headers()
        self.wfile.write(corps)

    def sans_dictee(self):
        """204 : pas de dictée (pas installée ou arrêtée) ; la page cache la carte, sans erreur dans la console."""
        self.send_response(204)
        self.end_headers()

    def do_POST(self):
        if self.path != "/actualiser":
            return self.repondre(404, {"ok": False})
        # une seule collecte à la fois ; si une tourne déjà, on attend qu'elle finisse
        with VERROU:
            if time.time() - DERNIER[0] < DELAI_MIN:
                return self.repondre(200, {"ok": True, "deja": True})
            debut = time.time()
            if UNITE:
                r = subprocess.run(["systemctl", "start", UNITE], capture_output=True, text=True, timeout=300)
            else:
                r = subprocess.run([sys.executable, os.path.join(RACINE, "collecte.py"), "construire"],
                                   capture_output=True, text=True, timeout=300)
            DERNIER[0] = time.time()
        if r.returncode != 0:
            return self.repondre(500, {"ok": False, "erreur": (r.stderr or "")[-200:]})
        return self.repondre(200, {"ok": True, "duree": round(DERNIER[0] - debut, 1)})


if __name__ == "__main__":
    hote = sys.argv[1] if len(sys.argv) > 1 else "127.0.0.1"
    port = int(sys.argv[2] if len(sys.argv) > 2 else conf("PORT_JETONS", "9130"))
    http.server.ThreadingHTTPServer((hote, port), functools.partial(SansCache, directory=WWW)).serve_forever()
