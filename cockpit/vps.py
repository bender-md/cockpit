"""Page Serveur du Cockpit Kit : explorateur de fichiers (lecture seule), test de vitesse, sauvegarde (option), branchés dans serveur.py.

GET  /fichiers?chemin=             contenu d'un dossier du serveur (lecture seule) ;
GET  /fichiers/tailles?chemin=     taille et dates (modif / accès les plus récents) de chaque sous-dossier, cache 5 min ;
GET  /fichiers/chercher?chemin=&q=&type=f|d&min=&max=(octets)&plus_de=&moins_de=(jours, modifié)&u_plus_de=&u_moins_de=(utilisé)
                     &tri=nom|taille|modif|acces&sens=asc|desc&partout=1
                                   recherche dans tout le dossier (ou tout le serveur), 300 résultats triés ;
GET  /fichiers/voir?chemin=        aperçu d'un fichier (texte < 1 Mo, image, PDF) ;
GET  /fichiers/telecharger?chemin= téléchargement d'un fichier, ou d'un dossier en .tar.gz (500 Mo max).
Les fichiers secrets (mots de passe, clés, jetons) sont listés mais jamais ouverts ni téléchargés.
POST /vitesse     test de vitesse Internet tout de suite (vitesse.py dans sa propre unité), 10 min minimum entre deux ;
POST /sauvegarde  sauvegarde chiffrée tout de suite (seulement si elle a été activée : sauvegarde/activer.sh), 2 min mini entre deux.
"""
import concurrent.futures
import mimetypes
import os
import re
import shutil
import subprocess
import tarfile
import tempfile
import threading
import time
import urllib.parse

import kitconf

ICI = os.path.dirname(os.path.abspath(__file__))
VERROU = threading.Lock()
DERNIERE_VITESSE = [0.0]
DERNIERE_SAUVEGARDE = [0.0]
SAUVEGARDE_ENV = "/etc/cockpit/sauvegarde.env"  # écrit par sauvegarde/activer.sh : sans lui, la sauvegarde n'est pas activée

# ---------- explorateur de fichiers (lecture seule) ----------
RACINES = [r for r in ["/root", "/opt", "/etc", "/srv", "/home", kitconf.DATA] if os.path.isdir(r)] or ["/root"]
DOSSIERS_SECRETS = ["/root/.ssh", "/root/.gnupg", "/root/.config/gh", "/root/.config/rclone", "/etc/ssl/private",
                    "/etc/cockpit", os.path.join(kitconf.DATA, "comptes")]
NOMS_SECRETS = re.compile(r"(^\.env(\..*)?$|\.env$|\.pem$|\.key$|\.p12$|\.pfx$|^id_(rsa|ed25519|ecdsa)|identifiant|credential"
                          r"|token|jeton|secret|passw|mot.?de.?passe|^shadow|^gshadow|auth.*\.json$"
                          r"|^abonnements\.json$|^hosts\.yml$|cookie|\.kdbx$|^session\.json$|^rclone\.conf$)", re.I)
# un nom anodin peut cacher une clé : le contenu est vérifié avant tout aperçu ou téléchargement
CONTENU_SECRET = re.compile(
    rb"sk-ant-[A-Za-z0-9_\-]{20,}|\bsk-[A-Za-z0-9]{32,}|\bgh[pousr]_[A-Za-z0-9]{30,}|\bxox[abp]-[A-Za-z0-9-]{20,}"
    rb"|\bAKIA[0-9A-Z]{16}\b|-----BEGIN [A-Z ]*PRIVATE KEY-----|\b\d{8,10}:AA[A-Za-z0-9_-]{30,}|\bgsk_[A-Za-z0-9]{20,}|\bAIza[0-9A-Za-z_-]{30,}"
    rb"|eyJ[A-Za-z0-9_-]{20,}\.[A-Za-z0-9_-]{20,}\.[A-Za-z0-9_-]{10,}"
    rb"|\"(refresh_token|access_token|auth_token|[a-z_]*_token|token|ct0|api_key|apiKey|client_secret|password|secret|cookie)\"\s*:\s*\"[^\"]{12,}\""
    rb"|^\s*(export\s+)?[A-Z0-9_]*(TOKEN|SECRET|PASSWORD|PASSWD|API_KEY|APIKEY)[A-Z0-9_]*\s*=\s*['\"]?[^\s'\"$]{12,}", re.M)
TELECHARGEMENT_MAX = 500 * 1024 ** 2


def contient_secret(c):
    try:
        with open(c, "rb") as f:
            return bool(CONTENU_SECRET.search(f.read(2 * 1024 ** 2)))
    except OSError:
        return True


def dans_racines(c):
    return any(c == r or c.startswith(r.rstrip("/") + "/") for r in RACINES)


def chemin_autorise(brut):
    """Chemin demandé → chemin réel, seulement s'il reste dans les racines autorisées (liens compris)."""
    c = os.path.normpath("/" + str(brut or RACINES[0]).lstrip("/"))
    if not dans_racines(c) or not dans_racines(os.path.realpath(c)):
        raise PermissionError("en dehors des dossiers autorisés")
    return c


def est_secret(c):
    reel = os.path.realpath(c)
    return (any(x == d or x.startswith(d + "/") for d in DOSSIERS_SECRETS for x in (c, reel))
            or bool(NOMS_SECRETS.search(os.path.basename(c))))


# Tailles des sous-dossiers d'un dossier (du, rapide) + date la plus récente de tout leur contenu
# (une passe pour la modification, une en parallèle pour l'accès). Gardé 5 min en mémoire.
CACHE_TAILLES, VERROU_TAILLES, TTL_TAILLES = {}, threading.Lock(), 300


def _du(chemin):
    """(taille en octets, date de modification la plus récente du contenu) d'UN dossier, mesuré seul."""
    r = subprocess.run(["du", "-x", "-b", "-s", "-0", "--time", "--time-style=+%s", "--", chemin],
                       capture_output=True, timeout=180)
    morceaux = r.stdout.split(b"\0")[0].split(b"\t", 2)
    try:
        return int(morceaux[0]), int(morceaux[1])
    except (ValueError, IndexError):
        return None, None


def _dernier_acces(chemin):
    """Dernier accès au contenu d'un dossier = le fichier lu le plus récemment dedans (les dates d'accès des dossiers
    eux-mêmes sont ignorées : le simple fait d'ouvrir le dossier dans le Cockpit les change)."""
    r = subprocess.run(["find", chemin, "-xdev", "-type", "f", "-printf", "%A@\\n"],
                       capture_output=True, timeout=180)
    try:
        return int(max((float(x) for x in r.stdout.split()), default=0)) or None
    except ValueError:
        return None


def tailles_dossiers(c):
    """{nom: {taille, modif, acces}} pour chaque sous-dossier direct de c (liens symboliques exclus)."""
    with VERROU_TAILLES:
        deja = CACHE_TAILLES.get(c)
        if deja and time.time() - deja[0] < TTL_TAILLES:
            return deja[1]
    with os.scandir(c) as it:
        noms = [e.name for e in it if e.is_dir(follow_symlinks=False)][:3000]
    taches = [(n, q) for n in noms for q in ("du", "acces")]
    mesurer = lambda t: _du(os.path.join(c, t[0])) if t[1] == "du" else _dernier_acces(os.path.join(c, t[0]))
    with concurrent.futures.ThreadPoolExecutor(4) as pool:
        mesures = dict(zip(taches, pool.map(mesurer, taches)))
    res = {n: {"taille": mesures[(n, "du")][0], "modif": mesures[(n, "du")][1],
               "acces": mesures[(n, "acces")]} for n in noms}
    with VERROU_TAILLES:
        if len(CACHE_TAILLES) > 200:
            CACHE_TAILLES.clear()
        CACHE_TAILLES[c] = (time.time(), res)
    return res


# Recherche dans tout un dossier (find, rapide) : nom, type, taille, date. 15 s et 100 000 trouvailles max,
# 300 renvoyées après tri ; 2 recherches à la fois au plus.
RECHERCHES = threading.Semaphore(2)
RECHERCHE_DUREE, RECHERCHE_MAX, RECHERCHE_RENVOI = 15, 100000, 300
TRIS = {"nom": lambda t: os.path.basename(t[4]).casefold(), "taille": lambda t: t[1],
        "modif": lambda t: t[2], "acces": lambda t: t[3]}


def motif(mot):
    """Mot cherché → motif de find -iname : « *.pdf » tel quel, sinon « *mot* » (crochets et \\ neutralisés)."""
    mot = re.sub(r"([\[\]\\])", r"\\\1", mot)
    return mot if ("*" in mot or "?" in mot) else f"*{mot}*"


def chercher(departs, q="", type_="", taille_min=None, taille_max=None, dates=(), tri="nom", sens=""):
    """Fichiers et dossiers sous `departs` qui répondent à tous les critères (sans suivre les raccourcis).
    dates = [(« modif » ou « acces », il y a plus de N jours, il y a moins de N jours)]."""
    args = ["find", *departs, "-xdev", "-mindepth", "1"]
    for mot in q.split()[:6]:
        args += ["-iname", motif(mot)]
    if taille_min is not None or taille_max is not None:
        type_ = "f"  # la taille d'un dossier n'est pas connue de find
    if type_ in ("f", "d"):
        args += ["-type", type_]
    if taille_min is not None:
        args += ["-size", f"+{max(int(taille_min) - 1, 0)}c"]
    if taille_max is not None:
        args += ["-size", f"-{int(taille_max) + 1}c"]
    for quand, jours_min, jours_max in dates:
        opt = "-amin" if quand == "acces" else "-mmin"
        if jours_max is not None:
            args += [opt, f"-{int(float(jours_max) * 1440)}"]
        if jours_min is not None:
            args += [opt, f"+{int(float(jours_min) * 1440)}"]
    args += ["-printf", r"%y\t%s\t%T@\t%A@\t%p\0"]
    cle = TRIS.get(tri, TRIS["nom"])
    inverse = sens == "desc" if sens in ("asc", "desc") else tri != "nom"
    garde, total, partiel, fin = [], 0, False, time.time() + RECHERCHE_DUREE
    with RECHERCHES:
        p = subprocess.Popen(args, stdout=subprocess.PIPE, stderr=subprocess.DEVNULL)
        minuteur = threading.Timer(RECHERCHE_DUREE, p.kill)
        minuteur.start()
        try:
            reste = b""
            while True:
                bloc = p.stdout.read1(65536)
                if not bloc:
                    break
                *lignes, reste = (reste + bloc).split(b"\0")
                for l in lignes:
                    try:
                        y, s, m, a, c = l.decode("utf-8", "replace").split("\t", 4)
                        garde.append((y, int(s), float(m), float(a), c))
                        total += 1
                    except ValueError:
                        continue
                if len(garde) > 5000:
                    garde.sort(key=cle, reverse=inverse)
                    del garde[RECHERCHE_RENVOI:]
                if total >= RECHERCHE_MAX:
                    partiel = True
                    break
        finally:
            minuteur.cancel()
            if p.poll() is None:
                p.kill()
            p.wait()
            partiel = partiel or time.time() >= fin
    garde.sort(key=cle, reverse=inverse)
    res = []
    for y, taille, m, a, c in garde[:RECHERCHE_RENVOI]:
        lien = y == "l"
        dossier = y == "d" or (lien and os.path.isdir(c))
        res.append({"nom": os.path.basename(c), "chemin": c, "dossier": dossier, "lien": lien,
                    "taille": None if dossier else taille, "date": m, "acces": a, "secret": est_secret(c)})
    return {"elements": res, "total": total, "partiel": partiel}


def envoyer_fichier(h, c, type_, nom_telechargement=None):
    h.send_response(200)
    h.send_header("Content-Type", type_)
    h.send_header("Content-Length", str(os.path.getsize(c)))
    if nom_telechargement:
        h.send_header("Content-Disposition", "attachment; filename*=UTF-8''" + urllib.parse.quote(nom_telechargement))
    h.end_headers()
    with open(c, "rb") as f:
        shutil.copyfileobj(f, h.wfile, 1024 * 1024)


def fichiers(h, route):
    q = urllib.parse.parse_qs(urllib.parse.urlparse(h.path).query)
    try:
        c = chemin_autorise((q.get("chemin") or [RACINES[0]])[0])
    except PermissionError as e:
        return h.repondre(403, {"ok": False, "erreur": str(e)})
    if not os.path.exists(c):
        return h.repondre(404, {"ok": False, "erreur": "introuvable"})
    if route == "/fichiers":
        if not os.path.isdir(c):
            return h.repondre(400, {"ok": False, "erreur": "pas un dossier"})
        elements = []
        try:
            with os.scandir(c) as it:
                for e in it:
                    try:
                        st = e.stat(follow_symlinks=False)
                        dossier = e.is_dir(follow_symlinks=True)
                    except OSError:
                        continue
                    elements.append({"nom": e.name, "dossier": dossier, "lien": e.is_symlink(),
                                     "taille": None if dossier else st.st_size, "date": st.st_mtime,
                                     "acces": st.st_atime, "secret": est_secret(os.path.join(c, e.name))})
                    if len(elements) >= 3000:
                        break
        except PermissionError:
            return h.repondre(403, {"ok": False, "erreur": "lecture refusée"})
        elements.sort(key=lambda x: (not x["dossier"], x["nom"].lower()))
        return h.repondre(200, {"ok": True, "chemin": c, "racines": RACINES, "elements": elements,
                                "parent": os.path.dirname(c) if c not in RACINES else None})
    if route == "/fichiers/tailles":
        if not os.path.isdir(c):
            return h.repondre(400, {"ok": False, "erreur": "pas un dossier"})
        try:
            return h.repondre(200, {"ok": True, "chemin": c, "dossiers": tailles_dossiers(c)})
        except Exception as e:
            return h.repondre(500, {"ok": False, "erreur": "calcul impossible : " + str(e)[:200]})
    if route == "/fichiers/chercher":
        un = lambda k: (q.get(k) or [""])[0]
        nombre = lambda k: float(un(k)) if re.fullmatch(r"\d+(\.\d+)?", un(k)) else None
        departs = [r for r in RACINES if os.path.isdir(r)] if un("partout") == "1" else [c]
        if not os.path.isdir(departs[0]):
            return h.repondre(400, {"ok": False, "erreur": "pas un dossier"})
        dates = [("modif", nombre("plus_de"), nombre("moins_de")), ("acces", nombre("u_plus_de"), nombre("u_moins_de"))]
        r = chercher(departs, un("q")[:200], un("type"), nombre("min"), nombre("max"), dates, un("tri"), un("sens"))
        return h.repondre(200, {"ok": True, "dans": "tout le VPS" if un("partout") == "1" else c, **r})
    if est_secret(c) or (os.path.isfile(c) and contient_secret(c)):
        return h.repondre(403, {"ok": False, "erreur": "fichier secret (il contient un mot de passe ou une clé) : ni aperçu ni téléchargement"})
    if route == "/fichiers/voir":
        if os.path.isdir(c):
            return h.repondre(400, {"ok": False, "erreur": "c'est un dossier"})
        type_ = mimetypes.guess_type(c)[0] or ""
        if type_.startswith("image/") or type_ == "application/pdf":
            if os.path.getsize(c) > 30 * 1024 ** 2:
                return h.repondre(413, {"ok": False, "erreur": "trop gros pour un aperçu"})
            return envoyer_fichier(h, c, type_)
        with open(c, "rb") as f:
            debut = f.read(1024 ** 2 + 1)
        if b"\0" in debut[:8192]:
            return h.repondre(415, {"ok": False, "erreur": "fichier binaire : télécharge-le pour l'ouvrir"})
        corps = debut[:1024 ** 2].decode("utf-8", "replace").encode()
        h.send_response(200)
        h.send_header("Content-Type", "text/plain; charset=utf-8")
        h.send_header("X-Tronque", "1" if len(debut) > 1024 ** 2 else "0")
        h.send_header("Content-Length", str(len(corps)))
        h.end_headers()
        return h.wfile.write(corps)
    if route == "/fichiers/telecharger":
        if os.path.isfile(c):
            return envoyer_fichier(h, c, "application/octet-stream", os.path.basename(c))
        # dossier → .tar.gz sans les fichiers secrets
        total = 0
        for racine, _, noms in os.walk(c):
            for n in noms:
                try:
                    total += os.lstat(os.path.join(racine, n)).st_size
                except OSError:
                    pass
            if total > TELECHARGEMENT_MAX:
                return h.repondre(413, {"ok": False, "erreur": "dossier de plus de 500 Mo : télécharge un sous-dossier"})
        tmp = tempfile.NamedTemporaryFile(suffix=".tar.gz", delete=False, dir="/tmp")
        try:
            with tarfile.open(fileobj=tmp, mode="w:gz") as t:
                t.add(c, arcname=os.path.basename(c) or "racine",
                      filter=lambda i: None if est_secret(os.path.join(os.path.dirname(c), i.name))
                      or (i.isfile() and contient_secret(os.path.join(os.path.dirname(c), i.name))) else i)
            tmp.close()
            return envoyer_fichier(h, tmp.name, "application/gzip", (os.path.basename(c) or "racine") + ".tar.gz")
        finally:
            os.unlink(tmp.name)
    return h.repondre(404, {"ok": False})


# ---------- actions de la page Serveur ----------
def a_part(unite, *commande):
    """Lance une commande dans sa propre unité systemd (elle survit à un redémarrage du Cockpit), avec les réglages du kit."""
    return subprocess.run(["systemd-run", "--collect", "--quiet", "--no-block", "--unit", f"{unite}-{int(time.time())}",
                           "-p", "Nice=10", "--setenv=HOME=/root", "--setenv=PATH=" + kitconf.PATH_ROBOTS]
                          + [f"--setenv={k}={v}" for k, v in kitconf.env_tour().items()] + list(commande),
                          capture_output=True, text=True, timeout=30)


def vitesse(h):
    """Test de vitesse Internet à la demande (bouton de la page Serveur), 10 min minimum entre deux."""
    with VERROU:
        if time.time() - DERNIERE_VITESSE[0] < 600:
            return h.repondre(429, {"ok": False, "code": 429, "erreur": "un test a déjà été lancé il y a moins de 10 min"})
        DERNIERE_VITESSE[0] = time.time()
    r = a_part("cockpit-vitesse", "/bin/sh", "-c",
               f"/usr/bin/python3 {ICI}/vitesse.py && /usr/bin/python3 {ICI}/collecte.py")
    h.repondre(202 if r.returncode == 0 else 500, {"ok": r.returncode == 0})


def sauvegarde_active():
    return os.path.isfile(SAUVEGARDE_ENV)


def sauvegarde(h):
    """Sauvegarde chiffrée tout de suite (bouton de la page Serveur), seulement si activée ; 2 min mini entre deux."""
    if not sauvegarde_active():
        return h.repondre(409, {"ok": False, "erreur": "sauvegarde pas activée : demande à Claude de lancer cockpit/sauvegarde/activer.sh"})
    with VERROU:
        if time.time() - DERNIERE_SAUVEGARDE[0] < 120:
            return h.repondre(429, {"ok": False, "code": 429, "erreur": "sauvegarde déjà lancée il y a moins de 2 min"})
        DERNIERE_SAUVEGARDE[0] = time.time()
    r = a_part("cockpit-sauvegarde", "/bin/bash", os.path.join(ICI, "sauvegarde", "sauvegarder.sh"))
    h.repondre(202 if r.returncode == 0 else 500, {"ok": r.returncode == 0})


def get(h, chemin):
    """Routes GET de la page Serveur ; True si traitée."""
    if chemin == "/fichiers" or chemin.startswith("/fichiers/"):
        fichiers(h, chemin)
        return True
    return False


def post(h, chemin):
    """Routes POST de la page Serveur ; True si traitée."""
    if chemin == "/vitesse":
        vitesse(h)
        return True
    if chemin == "/sauvegarde":
        sauvegarde(h)
        return True
    return False
