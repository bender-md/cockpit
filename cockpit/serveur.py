#!/usr/bin/env python3
"""Sert le Cockpit Kit (www/) sur 127.0.0.1:$PORT_COCKPIT (Tailscale serve le publie en https sur le tailnet).

3 pages : Claude (conversations), Serveur (suivi du VPS), Jetons (Token Tracker, cadre sur /jetons/).
GET  /data.json            mesures du VPS ($COCKPIT_DATA/data.json, écrit par collecte.py toutes les 5 min) ;
GET  /version              signature des fichiers de www/ (la page affiche « Nouvelle version » si elle change) et l'abonnement (forfait) ;
POST /actualiser           relit les quotas Claude (quelques secondes) puis les mesures du VPS ; GET /actualiser/etat : où ça en est.
GET  /claude/conversations, /claude/conversation, /claude/etat, /claude/chercher, /claude/resume, /claude/image, /claude/fichier,
     /claude/partages, /claude/partage et POST /claude/message, /arreter, /file, /supprimer, /restaurer, /renommer, /epingler,
     /repartir, /vu, /partage, /partages/pris : l'écran Claude (claude_cockpit.py).
POST /claude/partage       « AirDrop maison » : fichier brut dans le corps, sans limite de taille, nom facultatif (?nom= ou en-tête X-Nom).
GET  /captures/<nom>     images montrées par Claude dans le chat ($COCKPIT_DATA/captures).
GET  /lien/cadre?u=        un site accepte-t-il d'être affiché dans une fenêtre du Cockpit (liens.js) ? {cadre: true|false}
GET  /modeles.json         liste des modèles Claude ($COCKPIT_DATA/modeles.json, tenue à jour par modeles.py).
POST /redemarrer           {confirmation: "redémarrer"} → redémarre le VPS 5 s plus tard.
GET  /fichiers, /fichiers/tailles|chercher|voir|telecharger ; POST /vitesse, /sauvegarde : page Serveur (vps.py).
/jetons/…  → 127.0.0.1:$PORT_JETONS (Token Tracker) ;  /dictee/… → 127.0.0.1:$PORT_DICTEE (dictée maison).
             GET/POST/PUT/OPTIONS/HEAD, corps jusqu'à 100 Mo, en-têtes CORS de la réponse gardés.
"""
import email.utils
import functools
import gzip
import hashlib
import http.client
import http.server
import json
import os
import re
import shutil
import subprocess
import sys
import threading
import time
import unicodedata
import urllib.parse
import urllib.request

ICI = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, ICI)
import kitconf  # noqa: E402
import claude_cockpit  # noqa: E402
import vps  # noqa: E402  (page Serveur : fichiers, vitesse, sauvegarde)

WWW = os.path.join(ICI, "www")
PROXIES = {"/jetons": kitconf.PORT_JETONS, "/dictee": kitconf.PORT_DICTEE}
PROXY_MAXI = 100 * 1024 * 1024
VERROU_ACTU, DELAI_ACTU = threading.Lock(), 20  # ↻ : 20 s au moins entre deux mises à jour
ACTU = {"etape": "", "debut": 0.0, "debut_etape": 0.0, "duree": 0, "habituel": {"jetons": None, "cockpit": None}}
DUREES = {"jetons": [], "cockpit": []}  # durées réelles des deux étapes depuis le démarrage du Cockpit
# en-têtes recopiés tels quels entre le navigateur et les services (le reste : hop-by-hop ou inutile)
ENTETES_DEMANDE = ("Content-Type", "Accept", "Accept-Language", "Range", "If-None-Match", "If-Modified-Since", "Authorization",
                   "Origin", "Access-Control-Request-Method", "Access-Control-Request-Headers", "User-Agent")
ENTETES_REPONSE = ("Content-Type", "Content-Disposition", "Cache-Control", "ETag", "Last-Modified", "Location", "Content-Range",
                   "Accept-Ranges", "Access-Control-Allow-Origin", "Access-Control-Allow-Methods", "Access-Control-Allow-Headers",
                   "Access-Control-Expose-Headers", "Access-Control-Max-Age", "Vary", "Retry-After")


def lire_json(chemin, defaut):
    try:
        with open(chemin, encoding="utf-8") as f:
            return json.load(f)
    except Exception:
        return defaut


def ecrire_json(chemin, obj, prive=False):
    os.makedirs(os.path.dirname(chemin), exist_ok=True)
    tmp = chemin + ".tmp"
    with open(tmp, "w", encoding="utf-8") as f:
        json.dump(obj, f, ensure_ascii=False, indent=1)
    if prive:
        os.chmod(tmp, 0o600)
    os.replace(tmp, chemin)


def normaliser(nom):
    nom = unicodedata.normalize("NFKD", str(nom)).encode("ascii", "ignore").decode()
    return re.sub(r"[^a-z0-9]+", " ", nom.lower()).strip()


def prenom_html(corps):
    """index.html : le prénom de la config (COCKPIT_PRENOM) à la place de __PRENOM__ et son initiale à la place de __INITIALE__,
    l'abonnement Claude (« pro » ou « max ») à la place de __FORFAIT__."""
    p = kitconf.PRENOM or ""
    return (corps.replace(b"__PRENOM__", p.encode()).replace(b"__INITIALE__", (p[:1].upper() or "C").encode())
            .replace(b"__FORFAIT__", kitconf.FORFAIT.encode()))



# /lien/cadre?u= : un site accepte-t-il d'être affiché dans une fenêtre du Cockpit (iframe) ? On lit seulement ses en-têtes
# (X-Frame-Options, Content-Security-Policy frame-ancestors). Gardé 1 jour par site. Non → le Cockpit l'ouvre dans une page à part.
CADRES = {}


def cadre_permis(url):
    import urllib.error
    import urllib.request
    try:
        u = urllib.parse.urlparse(url)
    except ValueError:
        return False
    if u.scheme != "https" or not u.hostname:  # http dans une page https : bloqué par le navigateur
        return False
    cle = u.scheme + "://" + u.netloc
    deja = CADRES.get(cle)
    if deja and time.time() - deja[1] < 86400:
        return deja[0]
    moi = urllib.parse.urlparse(kitconf.URL).hostname or ""
    permis = False
    for methode in ("HEAD", "GET"):
        try:
            dem = urllib.request.Request(url, method=methode, headers={"User-Agent": "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 Safari/604.1"})
            with urllib.request.urlopen(dem, timeout=6) as r:
                h = r.headers
        except urllib.error.HTTPError as e:
            if methode == "HEAD":
                continue
            h = e.headers
        except Exception:
            continue
        xfo = (h.get("X-Frame-Options") or "").lower()
        csp = " ".join(h.get_all("Content-Security-Policy") or []).lower()
        fa = re.search(r"frame-ancestors([^;]*)", csp)
        permis = not xfo and (not fa or "*" in fa.group(1).split() or bool(moi and moi in fa.group(1)))
        break
    CADRES[cle] = (permis, time.time())
    return permis

class Cockpit(http.server.SimpleHTTPRequestHandler):
    def end_headers(self):
        self.send_header("Cache-Control", "no-cache, must-revalidate")
        super().end_headers()

    def log_message(self, *args):
        pass

    # un navigateur qui ferme la connexion avant la fin n'est pas une erreur (« Broken pipe » dans le journal)
    def handle(self):
        try:
            super().handle()
        except (BrokenPipeError, ConnectionResetError):
            pass

    def accepte_gzip(self):
        return "gzip" in (self.headers.get("Accept-Encoding") or "")

    def envoyer_corps(self, code, corps, type_, etag=None, modifie=None):
        """Envoie une réponse compressée si le navigateur l'accepte ; « rien n'a changé » (304) si son ETag est le même."""
        if etag and code == 200 and self.headers.get("If-None-Match") == etag:
            self.send_response(304)
            self.send_header("ETag", etag)
            self.end_headers()
            return
        gz = self.accepte_gzip() and len(corps) > 1024
        if gz:
            corps = gzip.compress(corps, 6)
        self.send_response(code)
        self.send_header("Content-Type", type_)
        self.send_header("Content-Length", str(len(corps)))
        if gz:
            self.send_header("Content-Encoding", "gzip")
            self.send_header("Vary", "Accept-Encoding")
        if etag:
            self.send_header("ETag", etag)
        if modifie:
            self.send_header("Last-Modified", email.utils.formatdate(modifie, usegmt=True))
        self.end_headers()
        if self.command != "HEAD":
            self.wfile.write(corps)

    def repondre(self, code, obj):
        corps = json.dumps(obj, ensure_ascii=False).encode()
        etag = '"' + hashlib.md5(corps).hexdigest()[:16] + '"' if code == 200 else None
        self.envoyer_corps(code, corps, "application/json; charset=utf-8", etag)

    # fichiers de www (pages, .js, .css, data.json…) : compressés, et 304 s'ils n'ont pas changé ; le reste comme avant
    TEXTES = {".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".css": "text/css; charset=utf-8",
              ".json": "application/json; charset=utf-8", ".svg": "image/svg+xml", ".webmanifest": "application/manifest+json"}

    # Safari sur iPhone ne lit une vidéo que si le serveur l'envoie par morceaux (en-tête Range, réponse 206)
    MEDIAS = {".mp4": "video/mp4", ".webm": "video/webm", ".mov": "video/quicktime", ".m4a": "audio/mp4", ".mp3": "audio/mpeg"}

    def media(self):
        chemin = self.translate_path(self.path)
        ext = os.path.splitext(chemin)[1].lower()
        if ext not in self.MEDIAS or not os.path.isfile(chemin):
            return None
        taille = os.path.getsize(chemin)
        debut, fin, code = 0, taille - 1, 200
        m = re.match(r"bytes=(\d*)-(\d*)$", (self.headers.get("Range") or "").strip())
        if m and (m.group(1) or m.group(2)):
            if m.group(1):
                debut = int(m.group(1))
                fin = min(int(m.group(2)), taille - 1) if m.group(2) else taille - 1
            else:  # « bytes=-500 » : les 500 derniers octets
                debut = max(0, taille - int(m.group(2)))
            if debut > fin or debut >= taille:
                self.send_response(416)
                self.send_header("Content-Range", f"bytes */{taille}")
                self.send_header("Content-Length", "0")
                self.end_headers()
                return True
            code = 206
        self.send_response(code)
        self.send_header("Content-Type", self.MEDIAS[ext])
        self.send_header("Accept-Ranges", "bytes")
        self.send_header("Content-Length", str(fin - debut + 1))
        if code == 206:
            self.send_header("Content-Range", f"bytes {debut}-{fin}/{taille}")
        self.end_headers()
        if self.command == "HEAD":
            return True
        with open(chemin, "rb") as f:
            f.seek(debut)
            reste = fin - debut + 1
            while reste > 0:
                bloc = f.read(min(262144, reste))
                if not bloc:
                    break
                self.wfile.write(bloc)
                reste -= len(bloc)
        return True

    def statique(self):
        chemin = self.translate_path(self.path)
        if self.path.split("?")[0] in ("/", "/index.html"):  # la page, avec le prénom de la config
            ic = os.path.join(WWW, "index.html")
            st = os.stat(ic)
            with open(ic, "rb") as f:
                corps = prenom_html(f.read())
            etag = f'"{int(st.st_mtime_ns):x}-{len(corps):x}-{kitconf.FORFAIT}"'
            self.envoyer_corps(200, corps, "text/html; charset=utf-8", etag, st.st_mtime)
            return True
        if os.path.isdir(chemin):
            if not self.path.split("?")[0].endswith("/"):
                return None
            chemin = os.path.join(chemin, "index.html")
        ext = os.path.splitext(chemin)[1].lower()
        if ext not in self.TEXTES or not os.path.isfile(chemin):
            return None
        st = os.stat(chemin)
        etag = f'"{int(st.st_mtime_ns):x}-{st.st_size:x}"'
        if self.headers.get("If-None-Match") == etag:
            self.send_response(304)
            self.send_header("ETag", etag)
            self.end_headers()
            return True
        with open(chemin, "rb") as f:
            corps = f.read()
        self.envoyer_corps(200, corps, self.TEXTES[ext], etag, st.st_mtime)
        return True

    def do_GET(self):
        chemin = self.path.split("?")[0]
        prefixe = self.prefixe_proxy(chemin)
        if prefixe:
            return self.proxy(prefixe)
        q = urllib.parse.parse_qs(urllib.parse.urlparse(self.path).query)
        un = lambda k: q.get(k, [""])[0]
        if chemin == "/data.json":
            try:
                with open(os.path.join(kitconf.DATA, "data.json"), "rb") as f:
                    corps = f.read()
            except OSError:
                corps = b'{"genere": 0, "machine": null}'
            return self.envoyer_corps(200, corps, "application/json; charset=utf-8", '"' + hashlib.md5(corps).hexdigest()[:16] + '"')
        if chemin == "/modeles.json":  # liste des modèles du menu (facultative : sans elle, claude.js garde sa liste intégrée)
            corps = b'{"principaux": []}'
            try:
                with open(os.path.join(kitconf.DATA, "modeles.json"), "rb") as f:
                    corps = f.read()
            except OSError:
                pass
            return self.envoyer_corps(200, corps, "application/json; charset=utf-8")
        if chemin == "/claude/fichier":
            return self.envoyer_fichier(claude_cockpit.fichier(un("id"), un("f")), "application/octet-stream", un("f").split("-", 2)[-1])
        if chemin == "/claude/partages":  # fichiers envoyés par le raccourci « Envoyer au Cockpit », en attente
            return self.repondre(200, claude_cockpit.partages())
        if chemin == "/claude/partage":
            return self.envoyer_fichier(*claude_cockpit.partage_fichier(un("f")))
        if chemin == "/claude/image":
            code, corps, type_ = claude_cockpit.image(un("id"), un("f"))
            self.send_response(code)
            self.send_header("Content-Type", type_)
            self.send_header("Content-Length", str(len(corps)))
            self.send_header("Cache-Control", "private, max-age=86400")
            self.end_headers()
            self.wfile.write(corps)
            return
        # la version du Cockpit (pages et scripts de www/, pas les données) : la page affiche « Nouvelle version » si elle change
        if chemin == "/version":
            sig = sorted((f, int(os.stat(os.path.join(WWW, f)).st_mtime), os.stat(os.path.join(WWW, f)).st_size)
                         for f in os.listdir(WWW) if re.fullmatch(r"[\w.-]+\.(js|css|html)", f) and os.path.isfile(os.path.join(WWW, f)))
            return self.repondre(200, {"v": hashlib.sha1(repr(sig).encode()).hexdigest()[:12], "fichiers": len(sig), "forfait": kitconf.FORFAIT})
        if chemin == "/actualiser/etat":
            n, etape = time.time(), ACTU["etape"]
            return self.repondre(200, {"etape": etape, "ecoule": round(n - ACTU["debut"], 1) if etape else 0,
                                       "ecoule_etape": round(n - ACTU["debut_etape"], 1) if etape else 0,
                                       "duree_derniere": ACTU["duree"], "habituel": ACTU["habituel"]})
        if chemin == "/claude/etat":
            return self.repondre(200, claude_cockpit.etat())
        if chemin == "/claude/conversations":
            return self.repondre(200, claude_cockpit.conversations())
        if chemin == "/claude/resume":
            return self.repondre(200, claude_cockpit.resume())
        if chemin == "/claude/chercher":
            return self.repondre(200, claude_cockpit.chercher(un("q")))
        if chemin == "/claude/conversation":
            depuis, fin = un("depuis") or "0", un("fin")
            return self.repondre(*claude_cockpit.conversation(un("id"), int(depuis) if depuis.isdigit() else 0,
                                                              min(int(fin), 2000) if fin.isdigit() else 0))
        if chemin.startswith("/captures/"):  # captures montrées par Claude dans le chat : $COCKPIT_DATA/captures/<nom>.png
            return self.capture(chemin[len("/captures/"):])
        if chemin == "/lien/cadre":
            return self.repondre(200, {"cadre": cadre_permis(un("u")[:2000])})
        if vps.get(self, chemin):
            return
        if self.statique() or self.media():
            return
        return super().do_GET()

    def envoyer_fichier(self, chemin, type_, telecharger=""):
        """Un fichier envoyé par morceaux (il peut être plus gros que la mémoire) ; telecharger : le nom sous lequel il s'enregistre."""
        if not chemin:
            return self.repondre(404, {"ok": False, "erreur": "fichier introuvable"})
        with open(chemin, "rb") as f:
            self.send_response(200)
            self.send_header("Content-Type", type_)
            self.send_header("Content-Length", str(os.fstat(f.fileno()).st_size))
            if telecharger:
                self.send_header("Content-Disposition", "attachment; filename*=UTF-8''" + urllib.parse.quote(telecharger))
            self.end_headers()
            shutil.copyfileobj(f, self.wfile, 262144)

    def capture(self, nom):
        """Une image ou une vidéo courte rangée par Claude dans $COCKPIT_DATA/captures (sous-dossiers permis, rien au-dessus)."""
        nom = urllib.parse.unquote(nom)
        base = os.path.realpath(os.path.join(kitconf.DATA, "captures"))
        f = os.path.realpath(os.path.join(base, nom))
        types = {".png": "image/png", ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".webp": "image/webp", ".gif": "image/gif",
                 ".mp4": "video/mp4", ".webm": "video/webm", ".svg": "image/svg+xml", ".pdf": "application/pdf"}
        ext = os.path.splitext(f)[1].lower()
        if not f.startswith(base + os.sep) or ext not in types or not os.path.isfile(f):
            return self.repondre(404, {"ok": False, "erreur": "capture introuvable"})
        with open(f, "rb") as x:
            corps = x.read()
        return self.envoyer_corps(200, corps, types[ext], '"' + hashlib.md5(corps).hexdigest()[:16] + '"')

    def do_HEAD(self):
        prefixe = self.prefixe_proxy(self.path.split("?")[0])
        if prefixe:
            return self.proxy(prefixe)
        return super().do_HEAD()

    def do_PUT(self):
        prefixe = self.prefixe_proxy(self.path.split("?")[0])
        if prefixe:
            return self.proxy(prefixe)
        self.repondre(405, {"ok": False})

    def do_OPTIONS(self):
        prefixe = self.prefixe_proxy(self.path.split("?")[0])
        if prefixe:
            return self.proxy(prefixe)
        self.send_response(204)
        self.send_header("Allow", "GET, POST, HEAD, OPTIONS")
        self.send_header("Content-Length", "0")
        self.end_headers()

    # ---- proxy vers le Token Tracker et la dictée (une seule adresse publique pour tout) ----
    def prefixe_proxy(self, chemin):
        return next((p for p in PROXIES if chemin == p or chemin.startswith(p + "/")), None)

    def proxy(self, prefixe):
        """/jetons/… et /dictee/… : la demande est recopiée vers le service local (sans le préfixe), la réponse renvoyée telle quelle."""
        n = int(self.headers.get("Content-Length") or 0)
        if n > PROXY_MAXI:
            return self.repondre(413, {"ok": False, "erreur": "trop lourd (100 Mo au plus)"})
        corps = self.rfile.read(n) if n else None
        if self.path.split("?")[0] == prefixe and self.command in ("GET", "HEAD"):  # /jetons → /jetons/ (chemins relatifs de la page)
            self.send_response(301)
            self.send_header("Location", prefixe + "/" + (("?" + self.path.split("?", 1)[1]) if "?" in self.path else ""))
            self.send_header("Content-Length", "0")
            self.end_headers()
            return
        cible = self.path[len(prefixe):] or "/"
        entetes = {k: self.headers[k] for k in ENTETES_DEMANDE if self.headers.get(k)}
        for k, v in self.headers.items():  # en-têtes maison (X-Nom, X-Source…)
            if k.lower().startswith("x-"):
                entetes[k] = v
        entetes["X-Forwarded-Prefix"] = prefixe
        try:
            c = http.client.HTTPConnection("127.0.0.1", PROXIES[prefixe], timeout=300)
            c.request(self.command, cible, body=corps, headers=entetes)
            r = c.getresponse()
            donnees = r.read()
        except Exception as e:
            nom = "Le Token Tracker" if prefixe == "/jetons" else "La dictée"
            return self.repondre(502, {"ok": False, "erreur": f"{nom} ne répond pas : " + str(e)[:120]})
        self.send_response(r.status)
        for k in ENTETES_REPONSE:
            v = r.getheader(k)
            if v:
                if k == "Location" and v.startswith("/"):
                    v = prefixe + v
                self.send_header(k, v)
        self.send_header("Content-Length", str(len(donnees)))
        self.end_headers()
        if self.command != "HEAD":
            self.wfile.write(donnees)
        c.close()

    def lire_corps(self, maxi=8192):
        n = int(self.headers.get("Content-Length") or 0)
        if n > maxi:
            raise ValueError("trop long")
        return json.loads(self.rfile.read(n) or b"{}")

    def do_POST(self):
        chemin = self.path.split("?")[0]
        prefixe = self.prefixe_proxy(chemin)
        if prefixe:
            return self.proxy(prefixe)
        if chemin == "/claude/partage":  # « AirDrop maison » : n'importe quel fichier, écrit sur le disque au fil de l'envoi
            n = int(self.headers.get("Content-Length") or 0)
            q = urllib.parse.parse_qs(urllib.parse.urlparse(self.path).query)
            nom = q.get("nom", [""])[0] or urllib.parse.unquote(self.headers.get("X-Nom") or "")
            return self.repondre(*claude_cockpit.partage_recevoir(self.rfile, n, nom, self.headers.get("Content-Type") or "",
                                                                  pris=q.get("pris", [""])[0] == "1"))
        if chemin == "/claude/partages/pris":
            try:
                req = self.lire_corps()
            except Exception as e:
                return self.repondre(400, {"ok": False, "erreur": str(e)})
            return self.repondre(*claude_cockpit.partages_pris(req))
        routes = {"/claude/message": claude_cockpit.message, "/claude/arreter": claude_cockpit.arreter,
                  "/claude/file": claude_cockpit.file_action, "/claude/supprimer": claude_cockpit.supprimer,
                  "/claude/restaurer": claude_cockpit.restaurer, "/claude/renommer": claude_cockpit.renommer,
                  "/claude/epingler": claude_cockpit.epingler, "/claude/repartir": claude_cockpit.repartir,
                  "/claude/vu": claude_cockpit.vu}
        if chemin in routes:
            try:
                req = self.lire_corps(maxi=200_000_000)  # jusqu'à 50 pièces jointes
            except Exception as e:
                return self.repondre(400, {"ok": False, "erreur": str(e)})
            return self.repondre(*routes[chemin](req))
        if vps.post(self, chemin):
            return
        if chemin == "/actualiser":
            return self.actualiser()
        if chemin == "/redemarrer":
            return self.redemarrer()
        self.repondre(404, {"ok": False})

    def actualiser(self):
        """↻ : les quotas Claude d'abord (Token Tracker, quelques secondes ; l'historique des conversations reste relu par son
        minuteur), puis les mesures du VPS. Une étape trop longue n'empêche pas de répondre."""
        with VERROU_ACTU:
            if ACTU["etape"] or time.time() - ACTU["debut"] < DELAI_ACTU:
                return self.repondre(429, {"ok": False, "erreur": "trop rapproché"})
            ACTU.update(etape="jetons", debut=time.time(), debut_etape=time.time())

        def quotas():
            dem = urllib.request.Request(f"http://127.0.0.1:{kitconf.PORT_JETONS}/actualiser", data=b"", method="POST")
            with urllib.request.urlopen(dem, timeout=150) as r:
                return bool(json.load(r).get("ok"))

        def mesures():
            return subprocess.run(["systemctl", "start", "cockpit-collecte.service"], capture_output=True, timeout=120).returncode == 0

        faits = {}
        try:
            for etape, faire in (("jetons", quotas), ("cockpit", mesures)):
                ACTU.update(etape=etape, debut_etape=time.time())
                try:
                    faits[etape] = faire()
                except Exception:
                    faits[etape] = False
                if faits[etape]:
                    d = DUREES[etape] = DUREES[etape][-19:] + [time.time() - ACTU["debut_etape"]]
                    if len(d) >= 3:
                        t = sorted(d)
                        ACTU["habituel"][etape] = {"mediane": round(t[len(t) // 2]), "haut": round(t[int(len(t) * .9)]), "n": len(t)}
        finally:
            ACTU.update(etape="", duree=round(time.time() - ACTU["debut"]))
        ok = faits["cockpit"]
        self.repondre(200 if ok else 500, {"ok": ok, "token_tracker": faits["jetons"], "duree": ACTU["duree"]})

    def redemarrer(self):
        """Redémarre le VPS (bouton de la page Serveur) : il faut avoir tapé « redémarrer » dans la fenêtre de confirmation.
        Le redémarrage part 5 s plus tard, pour que la réponse arrive d'abord à la page."""
        try:
            confirmation = normaliser(self.lire_corps(1024).get("confirmation", ""))
        except Exception:
            confirmation = ""
        if confirmation != "redemarrer":
            return self.repondre(400, {"ok": False, "erreur": "tape « redémarrer » pour confirmer"})
        r = subprocess.run(["systemd-run", "--quiet", "--on-active=5", "--unit", f"cockpit-redemarrage-{int(time.time())}",
                            "/usr/bin/systemctl", "reboot"], capture_output=True, text=True, timeout=30)
        self.repondre(202 if r.returncode == 0 else 500, {"ok": r.returncode == 0, "detail": r.stderr[-200:]})


if __name__ == "__main__":
    hote = sys.argv[1] if len(sys.argv) > 1 else "127.0.0.1"
    port = int(sys.argv[2]) if len(sys.argv) > 2 else kitconf.PORT_COCKPIT
    for d in ("convs", "corbeille", "partages", "captures"):
        os.makedirs(os.path.join(kitconf.DATA, d), exist_ok=True)
    gestion = functools.partial(Cockpit, directory=WWW)
    claude_cockpit.ordonnanceur()  # file d'attente « place » des Claude
    http.server.ThreadingHTTPServer((hote, port), gestion).serve_forever()
