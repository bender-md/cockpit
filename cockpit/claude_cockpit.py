"""Écran « Claude » du Cockpit : Claude Code sur le serveur, avec la rotation des comptes (claude/bin/claude).

Branché dans serveur.py :
GET  /claude/conversations          les conversations, la plus récente d'abord ;
GET  /claude/etat                   les comptes de la rotation (disponible, session %, semaine %) et le prochain choisi ;
GET  /claude/conversation?id=&depuis=n  sa fiche (meta) et ses événements à partir du n-ième ;
GET  /claude/image?id=&f=           une image jointe à la conversation ;
POST /claude/message   {id?, texte, images?: [{type, data base64}], fichiers?: [{nom, data base64} ou {nom, partage}], autoriser?:
                       [outils], mode?, modele?, effort?, compte?, ref?} (partage : nom d'un fichier déjà reçu par /claude/partage ;
                       ref : numéro d'un vocal, renvoyé deux fois = un seul message) → lance un tour (nouvelle conversation sans id). mode : auto | manuel | modifs |
                       plan | ignorer ; modele : opus | sonnet | haiku | fable (vide : selon l'abonnement, voir MODELE_DEFAUT) ; compte : un nom de
                       comptes.json pour forcer, vide pour la rotation ; si Claude travaille déjà, le message rejoint la file
                       d'attente (réponse : en_file = sa place) ;
POST /claude/arreter   {id} → arrête le tour en cours.
POST /claude/file      {id, fid, action: maintenant | retirer} → la file d'attente : un message envoyé pendant que Claude travaille
                       attend dans convs/<id>/file.json et part tout seul à la fin du tour (lancer.py appelle suivant()).
POST /claude/supprimer {ids} → met ces conversations à la corbeille ($COCKPIT_DATA/corbeille/<id>/), un tour en cours est arrêté ;
POST /claude/restaurer {ids} → les remet dans convs/ (le « Annuler » du Cockpit) ;
POST /claude/renommer  {id, titre} → change le titre affiché ;
POST /claude/epingler  {id, oui} → épingle la conversation en haut de la liste (ou la retire des épinglées).
POST /claude/vu        {vus: {id: heure}} → « lue jusqu'à telle heure », gardé sur le serveur (vus.json) : l'ordinateur et le
                       téléphone voient les mêmes « Nouvelle réponse » ; GET /claude/conversations les renvoie dans « vus ».
POST /claude/partage   « AirDrop maison » : un fichier brut dans le corps, sans limite de taille (place libre du disque),
                       nom facultatif (?nom= ou X-Nom) ; ?pris=1 : envoyé par le trombone, pas proposé dans « Joindre » ;
GET  /claude/partages  ce qui attend d'être joint ; GET /claude/partage?f= le fichier ; POST /claude/partages/pris {noms}.
Chaque tour tourne dans sa propre unité systemd (<COCKPIT_UNITE>-<id>-<n>) : $COCKPIT_HOME/claude/lancer.py.
Rien n'est jamais effacé ici : une conversation supprimée reste dans la corbeille.
"""
import base64
import contextlib
import fcntl
import glob
import hashlib
import json
import os
import re
import shutil
import subprocess
import threading
import time
import unicodedata
import urllib.parse

import kitconf

ICI = kitconf.DATA
CONVS = os.path.join(ICI, "convs")
CORBEILLE = os.path.join(ICI, "corbeille")
LANCEUR = os.path.join(kitconf.HOME, "claude", "lancer.py")
CHOIX = os.path.join(kitconf.HOME, "claude", "choix.py")
UNITE = kitconf.UNITE
VERROU = threading.Lock()
ID_OK = re.compile(r"[a-z0-9-]{1,60}")
MODES = ("auto", "manuel", "modifs", "plan", "ignorer")
MODELES = ("", "opus", "sonnet", "haiku", "fable",  # « Plus de modèles » (27/10) : les anciennes versions, noms complets
           "claude-opus-5", "claude-sonnet-5", "claude-fable-5", "claude-opus-4-8", "claude-opus-4-7", "claude-opus-4-6",
           "claude-sonnet-4-6", "claude-haiku-4-5")
EFFORTS = ("", "low", "medium", "high", "xhigh", "max")  # Faible, Moyen, Élevé, Extra, Max (--effort de la CLI)
# message sans modèle ni effort choisis : petit abonnement (kitconf.ECONOME) = Sonnet, sinon Opus ; effort moyen dans les deux cas
MODELE_DEFAUT, EFFORT_DEFAUT = ("sonnet" if kitconf.ECONOME else "opus"), "medium"
COMPTES = kitconf.COMPTES
IMAGES = {"image/jpeg": "jpg", "image/png": "png", "image/webp": "webp", "image/gif": "gif"}
IMAGE_MAXI, IMAGES_MAXI = 5 * 1024 * 1024, 50  # limite de Claude par image ; le Cockpit réduit les photos avant l'envoi
FICHIER_MAXI, FICHIERS_MAXI = 50 * 1024 * 1024, 50  # fichiers joints dans le message (pas des images) ; les plus gros passent par /claude/partage?pris=1
NOM_FICHIER_OK = re.compile(r"[0-9]+-[0-9]+-[A-Za-z0-9._-]{1,100}")
NOM_IMAGE_OK = re.compile(r"[0-9]+-[0-9]+\.(jpg|png|webp|gif)")
ETAT_COMPTES = os.path.join(ICI, "comptes", "etat.json")
OUTIL_OK = re.compile(r"[A-Za-z0-9_.:*()/ -]{1,120}")


def lire(chemin, defaut):
    try:
        with open(chemin, encoding="utf-8") as f:
            return json.load(f)
    except Exception:
        return defaut


def ecrire(chemin, obj):
    tmp = chemin + ".tmp"
    with open(tmp, "w", encoding="utf-8") as f:
        json.dump(obj, f, ensure_ascii=False, indent=1)
    os.replace(tmp, chemin)


def unite_active(unite):
    if not unite:
        return False
    r = subprocess.run(["systemctl", "is-active", unite], capture_output=True, text=True)
    return r.stdout.strip() in ("active", "activating")


def meta(conv):
    m = lire(os.path.join(CONVS, conv, "meta.json"), None)
    # tour coupé net (serveur redémarré, unité tuée) : on ne le laisse pas « en cours » pour toujours
    if m and m.get("statut") == "en_cours" and time.time() - m.get("maj_le", 0) > 20 and not unite_active(m.get("unite_systemd")):
        m.update(statut="erreur", fin="interrompu")
        ecrire(os.path.join(CONVS, conv, "meta.json"), m)
    return m


def etat():
    """Lecture seule de l'état de la rotation (sans relire les quotas chez Anthropic, sans rien écrire)."""
    cfg, etat_c, maintenant = lire(COMPTES, None), lire(ETAT_COMPTES, {}), time.time()
    if not cfg:  # pas de comptes.json : un seul compte, celui de /root/.claude
        cfg = {"comptes": [{"nom": "Mon compte", "dossier": "/root/.claude", "defaut": True}]}
    seuil, comptes, prochain = float(cfg.get("seuil", 98)), [], None
    for c in cfg.get("comptes", []):
        e = etat_c.get(c["nom"], {})
        jauges = e.get("jauges") or []
        pct = lambda g: max((j["pct"] for j in jauges if j.get("groupe") == g), default=None)
        if e.get("panne_jusqua", 0) > maintenant:
            st = "en_panne"
        elif e.get("non_connecte"):
            st = "non_connecte"
        elif any(j["pct"] >= seuil and not j.get("modele") for j in jauges):
            st = "epuise"
        else:
            st = "dispo"
        if st == "dispo" and not prochain:
            prochain = c["nom"]
        comptes.append({"nom": c["nom"], "statut": st, "session": pct("session"), "semaine": pct("weekly"),
                        "panne_jusqua": e.get("panne_jusqua") if st == "en_panne" else None})
    return {"comptes": comptes, "prochain": prochain or (etat_c.get("_actif") or {}).get("nom"), "forfait": kitconf.FORFAIT}


def image(conv, nom):
    """Une image jointe : (code, octets, type)."""
    if not ID_OK.fullmatch(conv or "") or not NOM_IMAGE_OK.fullmatch(nom or ""):
        return 404, b"", "text/plain"
    try:
        with open(os.path.join(CONVS, conv, "images", nom), "rb") as f:
            corps = f.read()
    except OSError:
        return 404, b"", "text/plain"
    return 200, corps, next(t for t, ext in IMAGES.items() if nom.endswith("." + ext))


def travail(conv):
    """04/11 (audit, ligne d'avancement de la liste) : pour une conversation en cours, depuis quand le tour tourne (demande.json,
    écrit au départ du tour) et sa dernière action (fin de evenements.jsonl : dernier outil de Claude lui-même, ou texte)."""
    t = {"depuis": lire(os.path.join(CONVS, conv, "demande.json"), {}).get("le")}
    try:
        with open(os.path.join(CONVS, conv, "evenements.jsonl"), "rb") as f:
            f.seek(0, 2)
            n = f.tell()
            f.seek(max(0, n - 32768))
            lignes = f.read().decode("utf-8", "ignore").splitlines()[(1 if n > 32768 else 0):]
        for l in reversed(lignes):
            try:
                e = json.loads(l)
            except ValueError:
                continue
            if e.get("k") == "outil" and not e.get("agent"):
                t["outil"] = e.get("nom") or ""
                break
            if e.get("k") == "texte":
                t["outil"] = ""
                break
            if e.get("k") == "moi" and not e.get("glisse"):
                break
    except OSError:
        pass
    return t


# mémoire et processeur de l'unité
# systemd du tour en cours (tout ce que ce Claude a lancé dedans : agents, navigateurs de test…), lus dans le cgroup
_CPU_AVANT = {}  # unité → (heure, µs de processeur)


def conso(unite):
    if not unite or not re.fullmatch(r"[A-Za-z0-9@._-]+\.service", unite):
        return None
    base = f"/sys/fs/cgroup/system.slice/{unite}"
    try:
        with open(base + "/memory.current") as f:
            mo = int(f.read()) // 1048576
        with open(base + "/cpu.stat") as f:
            us = int(next(l.split()[1] for l in f if l.startswith("usage_usec")))
    except (OSError, StopIteration, ValueError):
        return None
    t = time.time(); avant = _CPU_AVANT.get(unite)
    cpu = avant[2] if avant else None
    if not avant or t - avant[0] > 1:  # % d'un cœur, moyenne depuis la lecture précédente (la liste est relue toutes les quelques secondes)
        if avant:
            cpu = round(100 * (us - avant[1]) / 1e6 / (t - avant[0]))
        _CPU_AVANT[unite] = (t, us, cpu)  # 05/11 : plusieurs écrans ouverts → on garde la dernière mesure au lieu de l'effacer
    # affiché en part de tout le serveur (tous les cœurs), comme la page Serveur
    cpu_srv = None if cpu is None else round(cpu / (os.cpu_count() or 1))
    return {"mo": mo, "cpu": cpu, "cpu_srv": cpu_srv}


def conversations():
    os.makedirs(CONVS, exist_ok=True)
    l = [dict(meta(c) or {}, id=c) for c in os.listdir(CONVS) if ID_OK.fullmatch(c)]
    for m in l:
        if m.get("statut") == "en_cours":
            m["travail"] = travail(m["id"])
            m["conso"] = conso(m.get("unite_systemd"))
    return {"conversations": sorted(l, key=lambda m: m.get("maj_le", 0), reverse=True), "vus": lire(VUS, {})}



def resume():
    """L'état des Claude en quelques octets (pour un petit écran ou un script) : travaillent / attendent (une question ou une
    autorisation refusée, comme l'écran Claude) et,
    pour chacune, de quoi l'afficher : titre, depuis quand, dernière action, étape, heure de fin prévue."""
    os.makedirs(CONVS, exist_ok=True)
    l = [dict(meta(c) or {}, id=c) for c in os.listdir(CONVS) if ID_OK.fullmatch(c)]
    actives = []
    for m in l:
        if m.get("statut") in ("en_cours", "attente_place"):
            etat = "travaille"
        elif m.get("statut") == "pret" and (m.get("question") or m.get("refus")):
            etat = "attend"
        else:
            continue
        x = {"id": m["id"], "titre": m.get("titre") or "Conversation", "etat": etat, "maj": m.get("maj_le", 0)}
        if etat == "travaille":
            t = travail(m["id"])
            o = t.get("outil") or ""
            x["depuis"] = t.get("depuis"); x["action"] = {"Bash": "lance une commande", "Read": "lit un fichier", "Edit": "modifie un fichier", "Write": "écrit un fichier",
                "Grep": "cherche dans le code", "Glob": "cherche des fichiers", "WebFetch": "lit une page web", "WebSearch": "cherche sur le web", "Agent": "confie une tâche à un assistant",
                "Task": "confie une tâche à un assistant", "TaskCreate": "organise son travail", "TaskUpdate": "organise son travail", "TodoWrite": "organise son travail"}.get(o, "travaille" if o else "écrit sa réponse")
            et = ((m.get("plan") or {}).get("etapes")) or []
            if et:
                x["etape"] = f"{sum(1 for e in et if e.get('statut') == 'completed')}/{len(et)}"
            fin = (m.get("estimation") or {}).get("fin")
            if fin and fin > time.time():
                x["fin"] = time.strftime("%H:%M", time.localtime(fin))
        actives.append(x)
    actives.sort(key=lambda x: (x["etat"] != "attend", -x["maj"]))
    return {"travaillent": sum(1 for x in actives if x["etat"] == "travaille"), "attendent": sum(1 for x in actives if x["etat"] == "attend"),
            "actives": actives[:6], "le": int(time.time())}


# recherche dans le TEXTE des conversations (messages envoyés et réponses de Claude, pas les outils). Textes gardés en mémoire tant que le fichier ne change pas.
_TEXTES = {}  # conv → (mtime, taille, [(texte normalisé, texte d'origine)])


def _norm(t):
    import unicodedata
    return "".join(c for c in unicodedata.normalize("NFD", t) if unicodedata.category(c) != "Mn").lower()


def _textes(conv):
    chemin = os.path.join(CONVS, conv, "evenements.jsonl")
    try:
        st = os.stat(chemin)
    except OSError:
        return []
    c = _TEXTES.get(conv)
    if c and c[0] == st.st_mtime and c[1] == st.st_size:
        return c[2]
    l = []
    with open(chemin, encoding="utf-8", errors="ignore") as f:
        for ligne in f:
            if '"k": "moi"' not in ligne and '"k": "texte"' not in ligne:
                continue
            try:
                e = json.loads(ligne)
            except ValueError:
                continue
            t = e.get("texte") or ""
            if e.get("k") in ("moi", "texte") and t:
                l.append((_norm(t), t))
    _TEXTES[conv] = (st.st_mtime, st.st_size, l)
    return l


def chercher(q):
    mots = [m for m in _norm(q or "").split() if m][:6]
    if not mots or max(len(m) for m in mots) < 2:
        return {"ok": True, "q": q, "resultats": []}
    res = []
    for conv in os.listdir(CONVS):
        if not ID_OK.fullmatch(conv):
            continue
        textes = _textes(conv)
        tout = "\n".join(n for n, _ in textes)
        if not all(m in tout for m in mots):
            continue
        n = sum(tout.count(mots[0]) for _ in [0])
        # l'extrait : le dernier message qui contient le 1er mot (le plus récent est souvent le plus utile)
        ext = ""
        for norm, orig in reversed(textes):
            i = norm.find(mots[0])
            if i >= 0:
                a = max(0, i - 60)
                ext = ("…" if a else "") + " ".join(orig[a:i + 110].split()) + ("…" if i + 110 < len(orig) else "")
                break
        m = meta(conv) or {}
        res.append({"id": conv, "titre": m.get("titre") or "Conversation", "n": n, "extrait": ext, "maj_le": m.get("maj_le", 0)})
    res.sort(key=lambda r: (-min(r["n"], 20), -r["maj_le"]))
    return {"ok": True, "q": q, "resultats": res[:40]}


# lu / pas lu commun à tous les appareils (ordinateur et téléphone synchronisés) :
# on garde la plus récente des heures envoyées, jamais une plus ancienne
VUS = os.path.join(ICI, "vus.json")
VERROU_VUS = threading.Lock()


def vu(req):
    vus = req.get("vus")
    if not isinstance(vus, dict):
        return 400, {"ok": False, "erreur": "vus attendu"}
    with VERROU_VUS:
        d = lire(VUS, {})
        for conv, t in vus.items():
            if ID_OK.fullmatch(str(conv)) and isinstance(t, (int, float)) and 0 < t <= time.time() + 60 and t > d.get(conv, 0):
                d[conv] = round(t, 1)
        ecrire(VUS, d)
    return 200, {"ok": True}


def conversation(conv, depuis, fin=0):
    """fin > 0 : seulement les `fin` derniers événements ; « depuis » renvoyé = numéro du premier."""
    if not ID_OK.fullmatch(conv or "") or not os.path.isdir(os.path.join(CONVS, conv)):
        return 404, {"ok": False, "erreur": "conversation inconnue"}
    evts = []
    try:
        with open(os.path.join(CONVS, conv, "evenements.jsonl"), encoding="utf-8") as f:
            if fin:
                lignes = f.readlines()
                depuis = max(0, len(lignes) - fin)
                f = lignes[depuis:]
                base = depuis
            else:
                base = 0
            for i, l in enumerate(f, base):
                if i >= depuis:
                    try:
                        evts.append(json.loads(l))
                    except ValueError:
                        pass
    except OSError:
        pass
    file = [{"fid": x.get("fid"), "texte": x.get("texte", ""), "images": [im["nom"] for im in x.get("images") or []],
             "fichiers": [fi["nom"] for fi in x.get("fichiers") or []], "le": x.get("le")}
            for x in file_attente(conv)]
    m = meta(conv) or {}
    choix_secours(conv, m)
    return 200, {"ok": True, "meta": dict(m, id=conv), "evenements": evts, "depuis": depuis, "file": file}


def choix_secours(conv, m):
    """Une conversation qui attend une réponse sans réponses proposées pour sa dernière réponse
    (tour lancé avant le bloc ```choix, ou secours raté) : on demande une fois à choix.py (Haiku), en arrière-plan."""
    if not m.get("question") or m.get("statut") != "pret":
        return
    try:
        with open(os.path.join(CONVS, conv, "evenements.jsonl"), "rb") as f:
            f.seek(max(0, os.path.getsize(f.name) - 300_000))
            fin = f.read().decode("utf-8", "ignore").splitlines()
    except OSError:
        return
    der = None
    for l in reversed(fin):
        if '"k": "texte"' in l:
            try:
                der = json.loads(l)
                break
            except ValueError:
                continue
    if not der or "```choix" in (der.get("texte") or "") or (m.get("choix") or {}).get("t") == der.get("t") or m.get("choix_demande") == der.get("t"):
        return
    with verrou(conv):
        m2 = lire(os.path.join(CONVS, conv, "meta.json"), {})
        m2["choix_demande"] = der.get("t")
        ecrire(os.path.join(CONVS, conv, "meta.json"), m2)
    subprocess.Popen(["systemd-run", "--quiet", "--collect", "--no-block", "-p", "CPUWeight=20", "--setenv=HOME=/root",
                      "--setenv=PATH=" + kitconf.PATH_ROBOTS] + [f"--setenv={k}={v}" for k, v in kitconf.env_tour().items()]
                     + ["/usr/bin/python3", CHOIX, conv], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)


def lire_demande(req):
    """Vérifie un message du Cockpit : (demande, None) ou (None, (code, réponse d'erreur))."""
    texte = str(req.get("texte") or "").strip()
    images = []
    for i, im in enumerate(req.get("images") or []):
        if i >= IMAGES_MAXI:
            return None, (400, {"ok": False, "erreur": f"{IMAGES_MAXI} images au plus par message"})
        if not isinstance(im, dict) or im.get("type") not in IMAGES:
            return None, (400, {"ok": False, "erreur": "format d'image non pris en charge (JPEG, PNG, WebP ou GIF)"})
        try:
            octets = base64.b64decode(im.get("data") or "", validate=True)
        except Exception:
            return None, (400, {"ok": False, "erreur": "image illisible"})
        if not octets or len(octets) > IMAGE_MAXI:
            return None, (400, {"ok": False, "erreur": "image trop lourde (5 Mo au plus)"})
        images.append((im["type"], octets))
    fichiers = []
    for i, fi in enumerate(req.get("fichiers") or []):
        if i >= FICHIERS_MAXI:
            return None, (400, {"ok": False, "erreur": f"{FICHIERS_MAXI} fichiers au plus par message"})
        fi = fi if isinstance(fi, dict) else {}
        if fi.get("partage"):  # déjà sur le serveur (« Envoyer au Cockpit » ou gros fichier du trombone) : rien ne repasse par le téléphone
            chemin = partage_chemin(fi["partage"])
            if not chemin:
                return None, (400, {"ok": False, "erreur": f"{fi.get('nom') or 'fichier'} : introuvable sur le serveur, renvoie-le"})
            nom = nom_propre(fi.get("nom") or str(fi["partage"]).split("--", 1)[-1]) or "fichier"
            fichiers.append((nom, None, chemin))
            continue
        try:
            octets = base64.b64decode(fi.get("data") or "", validate=True)
        except Exception:
            return None, (400, {"ok": False, "erreur": "fichier illisible"})
        if not octets or len(octets) > FICHIER_MAXI:
            return None, (400, {"ok": False, "erreur": "fichier trop lourd pour ce message : recharge le Cockpit et joins-le à nouveau"})
        nom = re.sub(r"[^A-Za-z0-9._-]+", "-", str(fi.get("nom") or "fichier")).strip("-.")[:100] or "fichier"
        fichiers.append((nom, octets, None))
    if not texte and fichiers and not images:
        texte = "Regarde le fichier joint." if len(fichiers) == 1 else "Regarde les fichiers joints."
    if not texte and images:
        texte = "Regarde l'image jointe." if len(images) == 1 else "Regarde les images jointes."
    if not texte:
        return None, (400, {"ok": False, "erreur": "message vide"})
    if len(texte) > 20000:
        return None, (400, {"ok": False, "erreur": "message trop long (20 000 caractères au plus)"})
    noms = [c["nom"] for c in (lire(COMPTES, None) or {}).get("comptes", [])]
    d = {"texte": texte, "images": images, "fichiers": fichiers,
            "autoriser": [o for o in (req.get("autoriser") or []) if isinstance(o, str) and OUTIL_OK.fullmatch(o)][:20],
            "mode": req.get("mode") if req.get("mode") in MODES else "ignorer",  # mode de base
            "modele": req.get("modele") if req.get("modele") in MODELES or re.fullmatch(r"claude-(opus|fable|sonnet|haiku)-[0-9]+(-[0-9]+)*", str(req.get("modele") or "")) else "",  # un modèle sorti après coup (modeles.py) est accepté
            "effort": req.get("effort") if req.get("effort") in EFFORTS else "",
            "compte": req.get("compte") if req.get("compte") in noms else ""}
    d["modele"], d["effort"] = d["modele"] or MODELE_DEFAUT, d["effort"] or EFFORT_DEFAUT
    return d, None


def ranger_fichiers(conv, prefixe, fichiers):
    """Enregistre les fichiers d'un message dans convs/<conv>/fichiers/<prefixe>-<n>-<nom>."""
    joints = []
    if fichiers:
        os.makedirs(os.path.join(CONVS, conv, "fichiers"), exist_ok=True)
        for i, (nom, octets, source) in enumerate(fichiers, 1):
            n = f"{prefixe}-{i}-{nom}"
            if source:  # fichier déjà sur le serveur (partage) : déplacé, pas recopié
                shutil.move(source, os.path.join(CONVS, conv, "fichiers", n))
            else:
                with open(os.path.join(CONVS, conv, "fichiers", n), "wb") as f:
                    f.write(octets)
            joints.append({"nom": n, "chemin": os.path.join(CONVS, conv, "fichiers", n)})
    return joints


def fichier(conv, nom):
    """Le chemin d'un fichier joint, à télécharger, ou None (serveur.py l'envoie par morceaux : il peut être très gros)."""
    if not ID_OK.fullmatch(conv or "") or not NOM_FICHIER_OK.fullmatch(nom or ""):
        return None
    c = os.path.join(CONVS, conv, "fichiers", nom)
    return c if os.path.isfile(c) else None


def ranger_images(conv, prefixe, images):
    """Enregistre les images d'un message dans convs/<conv>/images/<prefixe>-<n>.<ext>."""
    joints = []
    if images:
        os.makedirs(os.path.join(CONVS, conv, "images"), exist_ok=True)
        for i, (type_, octets) in enumerate(images, 1):
            nom = f"{prefixe}-{i}.{IMAGES[type_]}"
            with open(os.path.join(CONVS, conv, "images", nom), "wb") as f:
                f.write(octets)
            joints.append({"nom": nom, "type": type_, "chemin": os.path.join(CONVS, conv, "images", nom)})
    return joints


@contextlib.contextmanager
def verrou(conv):
    """Verrou d'une conversation, partagé avec lancer.py (qui lance le message suivant de la file à la fin d'un tour)."""
    with VERROU, open(os.path.join(CONVS, conv, ".verrou"), "a") as f:
        fcntl.flock(f, fcntl.LOCK_EX)
        try:
            yield
        finally:
            fcntl.flock(f, fcntl.LOCK_UN)


def file_attente(conv):
    return lire(os.path.join(CONVS, conv, "file.json"), [])


# ---- file d'attente « place » (adaptative) : quand le serveur est trop chargé, ou quand
# la mémoire du serveur est presque pleine, un nouveau tour attend sa place (statut « attente_place », affiché « En attente de
# place ») ; l'ordonnanceur (thread lancé par serveur.py) le démarre dès qu'il y a de la place, le plus ancien d'abord.
# Pas de nombre fixe. La place dépend de ce que le serveur encaisse en direct : 7 ou 8 petites demandes peuvent
# tourner ensemble, mais 2 gros travaux (navigateurs, tests) suffisent à remplir la machine et les suivants attendent.
TOUJOURS = 2            # en dessous, on démarre toujours (sauf mémoire au bord de la panne)
MAX_ABSOLU = max(3, min(8, 2 * (os.cpu_count() or 2)))  # garde-fou : jamais plus, même si tout est calme (4 sur 2 cœurs)
MEMOIRE_MIN_MO = 1500   # un Claude ≈ 300 Mo, un navigateur de test ≈ 1 Go de plus
MEMOIRE_CRITIQUE_MO = 600
SWAP_MIN_MO = 1000      # en dessous (ou sans swap du tout), rien n'amortit un débordement de mémoire…
MEMOIRE_SANS_SWAP_MO = 2500  # … donc un Claude de plus doit tenir en entier dans la mémoire libre (son plafond : MemoryMax=2500M)
PRESSION_CPU_MAX = 40   # % du temps où des programmes attendent le processeur (10 dernières s) : au-delà, la machine sature
PRESSION_MEM_MAX = 5    # % du temps bloqué faute de mémoire
POIDS_FOND = 40         # priorité processeur en dessous de laquelle un service est un calcul de fond (un Claude = 40, un service normal = 100)
ECART_DEPARTS = 20      # s entre deux départs à partir du 3e : le temps que le dernier lancé pèse dans la mesure
DERNIER_DEPART = os.path.join(ICI, "dernier-depart")


def meminfo_mo(champ):
    try:
        with open("/proc/meminfo") as f:
            for l in f:
                if l.startswith(champ + ":"):
                    return int(l.split()[1]) // 1024
    except OSError:
        pass
    return 99999


def memoire_dispo_mo():
    return meminfo_mo("MemAvailable")


def swap_libre_mo():
    return meminfo_mo("SwapFree")


def claude_en_cours():
    r = subprocess.run(["systemctl", "list-units", "--type=service", "--state=active,activating", "--no-legend", "--plain", UNITE + "-*"],
                       capture_output=True, text=True)
    return len([l for l in r.stdout.splitlines() if l.strip()])


def pression(nom):
    """Pression « some avg10 » du noyau (/proc/pressure) : la part du temps où des programmes ont attendu, sur 10 s."""
    try:
        with open(f"/proc/pressure/{nom}") as f:
            return float(f.readline().split("avg10=")[1].split()[0])
    except (OSError, IndexError, ValueError):
        return 0.0


def pression_cpu_utile():
    """La pression processeur sans les calculs de fond (priorité basse) : ils cèdent leur place, donc ils ne doivent pas bloquer les
    conversations. On prend la 2e plus forte pression parmi les services de priorité normale : un seul gros travail se freine lui-même
    sans gêner les autres, deux remplissent la machine. Serveur calme ou mesures absentes : pression générale."""
    generale = pression("cpu")
    if generale <= PRESSION_CPU_MAX:
        return generale
    mesures = []
    base = "/sys/fs/cgroup/"
    for d in glob.glob(base + "system.slice/*.service") + glob.glob(base + "system.slice/*.scope") + [base + "user.slice"]:
        try:
            with open(d + "/cpu.weight") as f:
                if int(f.read()) < POIDS_FOND:
                    continue
            with open(d + "/cpu.pressure") as f:
                mesures.append(float(f.readline().split("avg10=")[1].split()[0]))
        except (OSError, IndexError, ValueError):  # service arrêté entre-temps
            continue
    return sorted(mesures)[-2] if len(mesures) > 1 else generale


def raison_attente():
    """Pourquoi un nouveau Claude doit attendre, ou "" s'il peut démarrer maintenant."""
    n, mem = claude_en_cours(), memoire_dispo_mo()
    if mem < MEMOIRE_CRITIQUE_MO:
        return "mémoire du serveur presque pleine"
    if n < TOUJOURS:
        return ""
    if n >= MAX_ABSOLU:
        return f"{n} Claude travaillent déjà"
    if mem < MEMOIRE_MIN_MO:
        return "mémoire du serveur chargée"
    if mem < MEMOIRE_SANS_SWAP_MO and swap_libre_mo() < SWAP_MIN_MO:
        return "mémoire du serveur chargée"
    if pression("memory") > PRESSION_MEM_MAX:
        return "mémoire du serveur chargée"
    if pression_cpu_utile() > PRESSION_CPU_MAX:
        return "processeur du serveur chargé"
    try:
        if time.time() - os.path.getmtime(DERNIER_DEPART) < ECART_DEPARTS:
            return "un Claude vient de démarrer"
    except OSError:
        pass
    return ""


def place_libre():
    return not raison_attente()


def demarrer(conv, m, d):
    """Lance un tour avec la demande d (texte, images déjà rangées, réglages). À appeler sous verrou(conv).
    Pas de place (trop de Claude ou mémoire pleine) : la demande est gardée et le tour attend sa place."""
    dossier = os.path.join(CONVS, conv)
    if not place_libre():
        ecrire(os.path.join(dossier, "demande.json"), {"texte": d["texte"], "images": d["images"], "fichiers": d.get("fichiers") or [], "autoriser": d["autoriser"], "mode": d["mode"],
                                                      "modele": d["modele"], "effort": d.get("effort", ""), "compte": d["compte"], "le": time.time(), **({"relance": True} if d.get("relance") else {}),
                                                  **({"reprise_auto": d["reprise_auto"]} if d.get("reprise_auto") else {})})
        m.update(statut="attente_place", attente_le=time.time(), maj_le=time.time(), refus=[], attente_raison=raison_attente(),
                 reglages={"mode": d["mode"], "modele": d["modele"], "effort": d.get("effort", ""), "compte": d["compte"]})
        ecrire(os.path.join(dossier, "meta.json"), m)
        return 200, {"ok": True, "id": conv, "attente_place": True}
    return lancer_tour(conv, m, d)


def ordonnanceur():
    """Toutes les 6 s : démarre la plus ancienne conversation en attente de place, s'il y a de la place (une à la fois)."""
    import threading
    def boucle():
        while True:
            try:
                attente = []
                for nom in os.listdir(CONVS):
                    mm = lire(os.path.join(CONVS, nom, "meta.json"), None)
                    if mm and mm.get("statut") == "attente_place" and not mm.get("supprime_le"):
                        attente.append((mm.get("attente_le", 0), nom))
                raison = raison_attente() if attente else ""
                for _, nom in attente:  # la raison affichée suit l'état du serveur
                    mm = lire(os.path.join(CONVS, nom, "meta.json"), None)
                    if raison and mm and mm.get("attente_raison") != raison:
                        with verrou(nom):
                            mm = meta(nom)
                            if mm.get("statut") == "attente_place":
                                mm["attente_raison"] = raison
                                ecrire(os.path.join(CONVS, nom, "meta.json"), mm)
                if attente and not raison:
                    conv = sorted(attente)[0][1]
                    with verrou(conv):
                        m = meta(conv)
                        d = lire(os.path.join(CONVS, conv, "demande.json"), None)
                        if m.get("statut") == "attente_place" and d:
                            m.pop("attente_le", None)
                            lancer_tour(conv, m, d)
                            time.sleep(4)  # laisser le nouveau Claude démarrer avant d'en compter la place
            except Exception:
                pass
            time.sleep(6)
    threading.Thread(target=boucle, daemon=True, name="ordonnanceur-claude").start()


def lancer_tour(conv, m, d):
    dossier = os.path.join(CONVS, conv)
    tours = m.get("tours", 0) + 1
    unite = f"{UNITE}-{conv}-{tours}"
    ecrire(os.path.join(dossier, "demande.json"), {"texte": d["texte"], "images": d["images"], "fichiers": d.get("fichiers") or [], "autoriser": d["autoriser"], "mode": d["mode"],
                                                  "modele": d["modele"], "effort": d.get("effort", ""), "compte": d["compte"], "le": time.time(), **({"relance": True} if d.get("relance") else {}),
                                                  **({"reprise_auto": d["reprise_auto"]} if d.get("reprise_auto") else {})})
    m.pop("attente_raison", None)
    m.update(statut="en_cours", tours=tours, unite_systemd=unite + ".service", maj_le=time.time(), refus=[],
             reglages={"mode": d["mode"], "modele": d["modele"], "effort": d.get("effort", ""), "compte": d["compte"]})
    ecrire(os.path.join(dossier, "meta.json"), m)
    # plusieurs Claude en même temps peuvent charger le serveur : chaque session passe après le Cockpit (CPUWeight/IOWeight bas,
    # nice 5), relâche sa mémoire au-delà de 1,5 Go et a un plafond dur de 2,5 Go (un navigateur de test peut tout remplir)
    os.makedirs(kitconf.ESPACE, exist_ok=True)
    r = subprocess.run(["systemd-run", "--unit", unite, "--collect", "--quiet", "--property=WorkingDirectory=" + kitconf.ESPACE,
                        "--nice=5", "--property=CPUWeight=40", "--property=IOWeight=40", "--property=MemoryHigh=1500M", "--property=MemoryMax=2500M",
                        "--setenv=HOME=/root", "--setenv=PATH=" + kitconf.PATH_ROBOTS]
                       + [f"--setenv={k}={v}" for k, v in kitconf.env_tour().items()]
                       + ["/usr/bin/python3", LANCEUR, conv], capture_output=True, text=True)
    if r.returncode != 0:
        m.update(statut="erreur", fin="lancement impossible")
        ecrire(os.path.join(dossier, "meta.json"), m)
        return 500, {"ok": False, "erreur": "lancement impossible : " + (r.stderr.strip() or "?")[:200]}
    try:  # le prochain départ attendra ECART_DEPARTS (place_libre)
        with open(DERNIER_DEPART, "w") as f:
            f.write(str(time.time()))
    except OSError:
        pass
    return 200, {"ok": True, "id": conv}


REFS_VOCAUX, VERROU_REFS = {}, threading.Lock()  # numéro du vocal → réponse déjà donnée


def message(req):
    """Un vocal repris après une coupure peut être renvoyé (le Cockpit n'a pas su s'il était parti) : même numéro (ref) = même
    réponse, jamais deux messages."""
    ref = req.get("ref")
    if not ref:
        return message_recu(req)
    ref = str(ref)[:200]
    with VERROU_REFS:
        if ref in REFS_VOCAUX:
            return REFS_VOCAUX[ref]
        r = message_recu(req)
        if r[1].get("ok"):
            REFS_VOCAUX[ref] = r
            while len(REFS_VOCAUX) > 300:
                del REFS_VOCAUX[next(iter(REFS_VOCAUX))]
        return r


def message_recu(req):
    d, err = lire_demande(req)
    if err:
        return err
    conv = req.get("id")
    if conv:
        if not ID_OK.fullmatch(conv) or not os.path.isdir(os.path.join(CONVS, conv)):
            return 404, {"ok": False, "erreur": "conversation inconnue"}
    else:
        conv = time.strftime("%Y%m%d-%H%M%S")
        os.makedirs(os.path.join(CONVS, conv))
        ecrire(os.path.join(CONVS, conv, "meta.json"), {"titre": " ".join(d["texte"].split())[:70], "cree_le": time.time(), "tours": 0})
    with verrou(conv):
        m = meta(conv)
        file = file_attente(conv)
        # bouton d'un message glissé (« Arrêter et envoyer ») → on arrête le tour en
        # cours et ce message part tout de suite, comme « Envoyer maintenant » de la file
        if req.get("interrompre") and assistant_au_travail(m):  # un assistant travaille : on ne le tue pas, Claude lira le message
            return 200, {"ok": True, "id": conv, "assistant": True}
        if req.get("interrompre") and m.get("statut") == "en_cours":
            subprocess.run(["systemctl", "stop", m.get("unite_systemd", "")], capture_output=True)
            with open(os.path.join(CONVS, conv, "evenements.jsonl"), "a", encoding="utf-8") as f:
                f.write(json.dumps({"k": "info", "texte": "Arrêté pour traiter ton message tout de suite.", "t": round(time.time(), 1)},
                                   ensure_ascii=False) + "\n")
            m = lire(os.path.join(CONVS, conv, "meta.json"), m)
            d["images"] = ranger_images(conv, m.get("tours", 0) + 1, d["images"])
            d["fichiers"] = ranger_fichiers(conv, m.get("tours", 0) + 1, d["fichiers"])
            d["relance"] = True  # déjà affiché (glissé) : le Cockpit ne le remontre pas une 2e fois
            return demarrer(conv, m, d)
        # Claude travaille et son entrée est ouverte (lancer.py) : le message lui est glissé à sa
        # prochaine étape, sans l'arrêter (lancer.py le lit dans glisser.jsonl). Sinon, comme avant : il attend son tour dans la file.
        if m.get("statut") == "en_cours" and m.get("glisser_ouvert") and not file and not d["autoriser"]:
            fid = str(int(time.time() * 1000))
            d["images"] = ranger_images(conv, fid, d["images"])
            d["fichiers"] = ranger_fichiers(conv, fid, d["fichiers"])
            with open(os.path.join(CONVS, conv, "glisser.jsonl"), "a", encoding="utf-8") as f:
                f.write(json.dumps(dict(d, fid=fid, le=time.time()), ensure_ascii=False) + "\n")
            return 200, {"ok": True, "id": conv, "glisse": True}
        # Claude travaille déjà (ou d'autres messages attendent) : celui-ci attend son tour, il partira tout seul
        if m.get("statut") in ("en_cours", "attente_place") or file:
            fid = str(int(time.time() * 1000))
            d["images"] = ranger_images(conv, fid, d["images"])
            d["fichiers"] = ranger_fichiers(conv, fid, d["fichiers"])
            file.append(dict(d, fid=fid, le=time.time()))
            ecrire(os.path.join(CONVS, conv, "file.json"), file)
            if m.get("statut") in ("en_cours", "attente_place"):
                return 200, {"ok": True, "id": conv, "en_file": len(file)}
            d = file.pop(0)
            ecrire(os.path.join(CONVS, conv, "file.json"), file)
        else:
            d["images"] = ranger_images(conv, m.get("tours", 0) + 1, d["images"])
            d["fichiers"] = ranger_fichiers(conv, m.get("tours", 0) + 1, d["fichiers"])
        return demarrer(conv, m, d)


def assistant_au_travail(m):
    """Un assistant (outil Agent) du tour n'a pas fini (lancer.py tient la liste dans meta.plan.agents) : un message ne l'interrompt pas."""
    return m.get("statut") == "en_cours" and any(not a.get("fini") for a in (m.get("plan") or {}).get("agents") or [])


def glisser_sans_arreter(conv, d):
    """Le message part dans l'entrée de Claude (lu à sa prochaine étape) au lieu d'arrêter le tour."""
    with open(os.path.join(CONVS, conv, "glisser.jsonl"), "a", encoding="utf-8") as f:
        f.write(json.dumps(dict(d, le=time.time()), ensure_ascii=False) + "\n")


def suivant(conv):
    """Fin d'un tour réussi (appelé par lancer.py) : lance le premier message de la file, s'il y en a un."""
    if not ID_OK.fullmatch(conv or "") or not os.path.isdir(os.path.join(CONVS, conv)):
        return
    with verrou(conv):
        m, file = meta(conv), file_attente(conv)
        if not file or m.get("statut") in ("en_cours", "attente_place"):
            return
        d = file.pop(0)
        ecrire(os.path.join(CONVS, conv, "file.json"), file)
        demarrer(conv, m, d)


def file_action(req):
    """POST /claude/file {id, fid, action} : « maintenant » interrompt le tour en cours et envoie ce message tout de suite
    (si un assistant travaille : glissé à Claude, ou gardé en tête de file, sans rien couper) ;
    « retirer » le sort de la file (son texte revient dans la zone de saisie du Cockpit)."""
    conv, fid, action = str(req.get("id") or ""), str(req.get("fid") or ""), req.get("action")
    if not ID_OK.fullmatch(conv) or not os.path.isdir(os.path.join(CONVS, conv)):
        return 404, {"ok": False, "erreur": "conversation inconnue"}
    with verrou(conv):
        file = file_attente(conv)
        d = next((x for x in file if x.get("fid") == fid), None)
        if not d:
            return 404, {"ok": False, "erreur": "ce message n'est plus en attente"}
        file.remove(d)
        ecrire(os.path.join(CONVS, conv, "file.json"), file)
        if action == "retirer":
            return 200, {"ok": True, "texte": d["texte"]}
        m = meta(conv)
        if assistant_au_travail(m):
            if m.get("glisser_ouvert"):
                glisser_sans_arreter(conv, d)
                return 200, {"ok": True, "glisse": True, "assistant": True}
            file.insert(0, d)
            ecrire(os.path.join(CONVS, conv, "file.json"), file)
            return 200, {"ok": True, "garde": True, "assistant": True}
        if m.get("statut") == "en_cours":
            subprocess.run(["systemctl", "stop", m.get("unite_systemd", "")], capture_output=True)
            with open(os.path.join(CONVS, conv, "evenements.jsonl"), "a", encoding="utf-8") as f:
                f.write(json.dumps({"k": "info", "texte": "Interrompu pour envoyer ton message tout de suite.", "t": round(time.time(), 1)},
                                   ensure_ascii=False) + "\n")
            m = lire(os.path.join(CONVS, conv, "meta.json"), m)
        return demarrer(conv, m, d)


def arreter(req):
    conv = str(req.get("id") or "")
    m = meta(conv) if ID_OK.fullmatch(conv) else None
    if not m:
        return 404, {"ok": False, "erreur": "conversation inconnue"}
    if m.get("statut") == "attente_place":  # pas encore démarré : on annule simplement l'attente
        m.update(statut="erreur", fin="arrêté", maj_le=time.time())
        ecrire(os.path.join(CONVS, conv, "meta.json"), m)
        return 200, {"ok": True}
    if m.get("statut") != "en_cours":
        return 200, {"ok": True}
    subprocess.run(["systemctl", "stop", m.get("unite_systemd", "")], capture_output=True)
    with open(os.path.join(CONVS, conv, "evenements.jsonl"), "a", encoding="utf-8") as f:
        f.write(json.dumps({"k": "info", "texte": "Arrêté depuis le Cockpit.", "t": round(time.time(), 1)}, ensure_ascii=False) + "\n")
    m.update(statut="erreur", fin="arrêté", maj_le=time.time())
    ecrire(os.path.join(CONVS, conv, "meta.json"), m)
    return 200, {"ok": True}


def ids_valides(req):
    return [i for i in (req.get("ids") or [])[:200] if isinstance(i, str) and ID_OK.fullmatch(i)]


def supprimer(req):
    """Met des conversations à la corbeille (rien n'est effacé)."""
    os.makedirs(CORBEILLE, exist_ok=True)
    faits = []
    for conv in ids_valides(req):
        if not os.path.isdir(os.path.join(CONVS, conv)):
            continue
        m = meta(conv) or {}
        if m.get("statut") == "en_cours":
            subprocess.run(["systemctl", "stop", m.get("unite_systemd", "")], capture_output=True)
        dest = os.path.join(CORBEILLE, conv)
        if os.path.exists(dest):  # déjà une du même nom à la corbeille : on garde les deux
            os.rename(dest, dest + time.strftime("-%Y%m%d-%H%M%S"))
        with verrou(conv):
            os.rename(os.path.join(CONVS, conv), dest)
        lire_meta = lire(os.path.join(dest, "meta.json"), {})
        lire_meta.update(supprime_le=time.time(), **({"statut": "erreur", "fin": "supprimé"} if m.get("statut") == "en_cours" else {}))
        ecrire(os.path.join(dest, "meta.json"), lire_meta)
        faits.append(conv)
    return 200, {"ok": True, "ids": faits}


def restaurer(req):
    faits = []
    for conv in ids_valides(req):
        src = os.path.join(CORBEILLE, conv)
        if not os.path.isdir(src) or os.path.exists(os.path.join(CONVS, conv)):
            continue
        m = lire(os.path.join(src, "meta.json"), {})
        m.pop("supprime_le", None)
        ecrire(os.path.join(src, "meta.json"), m)
        os.rename(src, os.path.join(CONVS, conv))
        faits.append(conv)
    return 200, {"ok": True, "ids": faits}


def renommer(req):
    conv, titre = str(req.get("id") or ""), " ".join(str(req.get("titre") or "").split())[:100]
    if not ID_OK.fullmatch(conv) or not os.path.isdir(os.path.join(CONVS, conv)):
        return 404, {"ok": False, "erreur": "conversation inconnue"}
    if not titre:
        return 400, {"ok": False, "erreur": "titre vide"}
    with verrou(conv):
        m = lire(os.path.join(CONVS, conv, "meta.json"), {})
        m["titre"], m["titre_manuel"] = titre, True  # un titre choisi à la main n'est plus jamais changé par titrer.py
        ecrire(os.path.join(CONVS, conv, "meta.json"), m)
    return 200, {"ok": True}


def epingler(req):
    conv = str(req.get("id") or "")
    if not ID_OK.fullmatch(conv) or not os.path.isdir(os.path.join(CONVS, conv)):
        return 404, {"ok": False, "erreur": "conversation inconnue"}
    with verrou(conv):
        m = lire(os.path.join(CONVS, conv, "meta.json"), {})
        if req.get("oui"):
            m["epingle"] = time.time()
        else:
            m.pop("epingle", None)
        ecrire(os.path.join(CONVS, conv, "meta.json"), m)
    return 200, {"ok": True}


# ---- « AirDrop maison » : le raccourci « Envoyer au Cockpit » (menu Partager de l'iPhone ou du Mac) envoie le fichier tel quel
# à POST /claude/partage ; il attend dans partages/ et le Cockpit propose de le joindre à la conversation ouverte.
# Tout type de fichier (image, PDF, vidéo, texte…), sans limite de taille (place libre du disque). Nom : <ms>--<nom de fichier nettoyé>.
PARTAGES = os.path.join(ICI, "partages")
PARTAGE_RESERVE = 3 * 1024 ** 3  # pas de taille maximale : seulement 3 Go de disque gardés pour le serveur
NOM_PARTAGE_OK = re.compile(r"\d{10,16}--[A-Za-z0-9._-]{1,120}")
SIGNATURES = ((b"\xff\xd8\xff", "jpg", "image/jpeg"), (b"\x89PNG", "png", "image/png"), (b"GIF8", "gif", "image/gif"),
              (b"%PDF", "pdf", "application/pdf"), (b"PK\x03\x04", "zip", "application/zip"),
              (b"AEA1", "shortcut", "application/octet-stream"))  # un raccourci Apple signé
TYPES = {"jpg": "image/jpeg", "jpeg": "image/jpeg", "png": "image/png", "gif": "image/gif", "webp": "image/webp",
         "heic": "image/heic", "pdf": "application/pdf", "mp4": "video/mp4", "mov": "video/quicktime", "m4v": "video/mp4",
         "webm": "video/webm", "mp3": "audio/mpeg", "m4a": "audio/mp4", "wav": "audio/wav", "txt": "text/plain",
         "md": "text/markdown", "csv": "text/csv", "json": "application/json", "html": "text/html", "zip": "application/zip",
         "doc": "application/msword", "docx": "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
         "xls": "application/vnd.ms-excel", "xlsx": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
         "pptx": "application/vnd.openxmlformats-officedocument.presentationml.presentation", "key": "application/octet-stream"}
EXT_DE_TYPE = {"image/jpeg": "jpg", "image/png": "png", "image/gif": "gif", "image/webp": "webp", "image/heic": "heic",
               "application/pdf": "pdf", "video/mp4": "mp4", "video/quicktime": "mov", "text/plain": "txt", "audio/mpeg": "mp3",
               "audio/mp4": "m4a", "application/json": "json", "text/csv": "csv", "text/markdown": "md", "application/zip": "zip"}


def type_image(octets):
    for sig, ext, typ in SIGNATURES:
        if octets.startswith(sig):
            return ext, typ
    if octets[:4] == b"RIFF" and octets[8:12] == b"WEBP":
        return "webp", "image/webp"
    if octets[4:12] in (b"ftypheic", b"ftypheix", b"ftypmif1", b"ftyphevc", b"ftypmsf1"):
        return "heic", "image/heic"
    if octets[4:8] == b"ftyp":  # mp4, mov, m4a…
        return ("mov", "video/quicktime") if octets[8:10] == b"qt" else ("mp4", "video/mp4")
    return None, None


def nom_propre(nom):
    """« Facture été 2026.pdf » → « Facture-ete-2026.pdf » (lettres simples, chiffres, . _ -)."""
    nom = unicodedata.normalize("NFKD", os.path.basename(str(nom or ""))).encode("ascii", "ignore").decode()
    return re.sub(r"[^A-Za-z0-9._-]+", "-", nom).strip("-.")[:100]


def type_de(nom, octets=b""):
    ext = nom.rsplit(".", 1)[-1].lower() if "." in nom else ""
    return TYPES.get(ext) or type_image(octets[:16])[1] or "application/octet-stream"


def _empreinte(chemin):
    h = hashlib.sha256()
    with open(chemin, "rb") as f:
        for bloc in iter(lambda: f.read(1 << 20), b""):
            h.update(bloc)
    return h.hexdigest()


def partage_recevoir(flux, taille, nom="", type_annonce="", pris=False):
    """Le fichier s'écrit sur le disque au fil de l'envoi (jamais tout en mémoire) ; seule limite : la place libre (PARTAGE_RESERVE).
    pris=True : envoyé par le trombone de l'écran Claude, rangé directement dans pris/ (pas de bandeau « Joindre »)."""
    if taille <= 0:
        return 400, {"ok": False, "erreur": "fichier vide"}
    os.makedirs(os.path.join(PARTAGES, "pris"), exist_ok=True)
    libre = shutil.disk_usage(PARTAGES).free - PARTAGE_RESERVE
    if taille > libre:
        return 507, {"ok": False, "erreur": f"plus assez de place sur le serveur ({max(0, libre) // 1_000_000} Mo libres)"}
    tmp = os.path.join(PARTAGES, f".recu-{time.time_ns()}")
    h, debut, reste = hashlib.sha256(), b"", taille
    try:
        with open(tmp, "wb") as f:
            while reste > 0:
                bloc = flux.read(min(1 << 20, reste))
                if not bloc:
                    raise OSError("envoi coupé avant la fin")
                if len(debut) < 4096:
                    debut += bloc[:4096 - len(debut)]
                h.update(bloc)
                f.write(bloc)
                reste -= len(bloc)
    except OSError as e:
        with contextlib.suppress(OSError):
            os.remove(tmp)
        return 400, {"ok": False, "erreur": f"fichier pas reçu en entier ({e})"}
    empreinte = h.hexdigest()
    ext_vue, type_vu = type_image(debut[:16])
    nom = nom_propre(nom)
    sans_nom = nom.rsplit(".", 1)[0].lower() in NOMS_VIDES
    type_annonce = (type_annonce or "").split(";")[0].strip().lower()
    if not nom or "." not in nom:  # pas de nom (capture d'écran envoyée telle quelle) : on devine l'extension
        ext = ext_vue or EXT_DE_TYPE.get(type_annonce) or ("txt" if _texte(debut) else "bin")
        nom = (nom or ("capture" if (type_vu or "").startswith("image/") else "fichier")) + "." + ext
    # le raccourci iPhone envoie parfois le même fichier 2 ou 3 fois (même taille, à quelques secondes) : on n'en garde qu'un
    for dossier in (PARTAGES, os.path.join(PARTAGES, "pris")):
        try:
            for n in os.listdir(dossier):
                c = os.path.join(dossier, n)
                if (NOM_PARTAGE_OK.fullmatch(n) and os.path.isfile(c) and os.path.getsize(c) == taille
                        and time.time() - os.path.getmtime(c) < 120 and _empreinte(c) == empreinte):
                    os.remove(tmp)
                    return 200, {"ok": True, "nom": n, "doublon": True}
        except OSError:
            pass
    fichier = f"{int(time.time() * 1000)}--{nom}"
    nommer = not pris and sans_nom and not (type_vu or "").startswith("image/")
    if nommer:  # document d'une appli, envoyé sans nom : caché du bandeau le temps de lui trouver un vrai nom (60 s au plus)
        EN_NOMMAGE[fichier] = time.time()
    os.replace(tmp, os.path.join(PARTAGES, "pris" if pris else "", fichier))
    if nommer:
        threading.Thread(target=nommer_partage, args=(fichier,), daemon=True).start()
    return 200, {"ok": True, "nom": fichier}


def partage_chemin(nom):
    """Où est un fichier partagé : en attente ou déjà « pris » (joint). None s'il n'existe plus."""
    if not NOM_PARTAGE_OK.fullmatch(str(nom or "")):
        return None
    for c in (os.path.join(PARTAGES, nom), os.path.join(PARTAGES, "pris", nom)):
        if os.path.isfile(c):
            return c
    return None


EN_NOMMAGE = {}
NOMS_VIDES = {"", "fichier", "file", "document", "pdf", "untitled", "sans-titre", "texte", "download", "telechargement"}
LIEN_RE = re.compile(r"https?://[^\s<>\"']+", re.I)
BOUTS_VIDES = {"p", "reel", "reels", "tv", "status", "statuses", "video", "videos", "watch", "shorts", "share", "s", "photo",
               "photos", "post", "posts", "i", "web", "en", "fr", "intl", "amp", "index.html", "index.php"}
SITES_AUTRES_NOMS = {"youtu": "youtube", "twitter": "x", "fxtwitter": "x", "vxtwitter": "x", "fb": "facebook", "lnkd": "linkedin"}
REFUS_IA = re.compile(r"\b(je ne|ne peux|n.?ai pas|desole|pas d.?outil|pas d.?acces|colle.moi|inconnu|cannot|can.?t|unable|sorry|"
                      r"i don.?t|i do not)\b", re.I)


def nom_de_lien(texte):
    """Texte partagé qui n'est qu'un lien (6 mots autour au plus) → nom tiré du lien, sans IA :
    « https://www.instagram.com/p/Abc123/?img_index=4 » → « lien-instagram-Abc123 ». "" si ce n'est pas surtout un lien."""
    liens = LIEN_RE.findall(texte or "")
    if not liens or len(LIEN_RE.sub(" ", texte).split()) > 6:
        return ""
    sites, bouts = [], []
    for i, lien in enumerate(liens):
        u = urllib.parse.urlsplit(lien.rstrip(".,;:!?)»"))
        hote = [h for h in (u.hostname or "").lower().split(".") if h]
        site = hote[-3] if len(hote) >= 3 and hote[-2] in ("co", "com", "org", "net", "gov", "ac") else (hote[-2] if len(hote) >= 2 else "web")
        site = SITES_AUTRES_NOMS.get(site, site)
        if site not in sites:
            sites.append(site)
        if i == 0:  # identifiants du 1er lien : vidéo YouTube (?v=), compte et n° du post…
            bouts = urllib.parse.parse_qs(u.query).get("v", [])[:1]
            bouts += [urllib.parse.unquote(b).lstrip("@") for b in u.path.split("/") if b and b.lower() not in BOUTS_VIDES]
    nom = f"lien-{sites[0]}-" + "-".join(bouts[:2]) if len(liens) == 1 else f"{len(liens)}-liens-" + "-".join(sites[:3])
    return nom_propre(nom)[:80]


def nom_ia_valable(reponse):
    """Le nom proposé par Haiku, ou "" s'il ressemble à une phrase ou à un refus plutôt qu'à un nom de fichier."""
    r = (reponse or "").strip("`\"' .")
    simple = unicodedata.normalize("NFKD", r).encode("ascii", "ignore").decode()
    mots = [m for m in re.split(r"[\s_-]+", simple) if m]
    if not mots or len(mots) > 9 or len(r) > 90 or REFUS_IA.search(simple) or simple.lower() in NOMS_VIDES:
        return ""
    return nom_propre(r)[:80]


def nom_par_ia(texte):
    """Un nom court proposé par Haiku d'après le début du texte ; "" si la réponse n'est pas un nom."""
    texte = re.sub(r"\d{1,2}( ?\d{2}){5,}", "", texte)  # pas de numéro de sécurité sociale ou de compte envoyé à l'IA
    consigne = ("Voici le début d'un document. Donne-lui un nom de fichier court en français : 2 à 5 mots qui disent ce que c'est "
                "et de qui il vient, plus la date du document si elle y figure (format JJ-MM-AAAA), mots séparés par des tirets, "
                "sans accents, sans extension, sans nom de personne. N'essaie pas d'ouvrir les liens. Si tu ne peux pas le nommer, "
                "réponds seulement : inconnu. Réponds par le nom seul.\n\n" + texte)
    env = dict(os.environ, HOME="/root", PATH=kitconf.PATH_ROBOTS)
    r = subprocess.run([kitconf.CLAUDE_BIN, "-p", "--model", "haiku", "--strict-mcp-config", "--tools", ""],
                       input=consigne, capture_output=True, text=True, timeout=90, cwd="/tmp", env=env)
    if r.returncode != 0 or "authenticate" in (r.stdout + r.stderr).lower():
        raise RuntimeError(f"l'IA n'a pas répondu (code {r.returncode})")
    return nom_ia_valable(((r.stdout or "").strip().splitlines()[-1:] or [""])[0])


def nommer_partage(fichier):
    """Un fichier arrivé sans nom (beaucoup d'applis créent le PDF à la volée) prend, dans l'ordre : le titre du PDF ; le nom du lien
    si ce n'est qu'un lien ; un nom proposé par Haiku (seulement si l'abonnement n'est pas en mode économe) ; ses premiers mots.
    En cas d'échec il garde son nom, et c'est écrit dans le journal du Cockpit."""
    chemin = os.path.join(PARTAGES, fichier)
    ms, ancien = fichier.split("--", 1)
    ext = ancien.rsplit(".", 1)[-1] if "." in ancien else ""
    try:
        titre = texte = ""
        if ext == "pdf":  # pdfinfo et pdftotext : paquet poppler-utils
            info = subprocess.run(["pdfinfo", chemin], capture_output=True, text=True, timeout=20).stdout
            titre = next((l.split(":", 1)[1].strip() for l in info.splitlines() if l.startswith("Title:")), "")
            texte = subprocess.run(["pdftotext", "-l", "2", chemin, "-"], capture_output=True, text=True, timeout=30).stdout
        elif ext in ("txt", "md", "csv", "json", "html"):
            with open(chemin, "rb") as f:
                texte = f.read(4000).decode("utf-8", "ignore")
        nouveau = nom_propre(titre)
        if len(nouveau) < 4 or nouveau.lower() in NOMS_VIDES:
            nouveau = "" if ext == "pdf" else nom_de_lien(texte)
        texte = " ".join(texte.split())[:1500]
        if not nouveau and texte and not kitconf.ECONOME:
            nouveau = nom_par_ia(texte)
        if not nouveau and texte:
            nouveau = nom_propre(" ".join(re.findall(r"[^\W\d_]{2,}", texte)[:5]))[:80]
        if len(nouveau) < 4:
            raise RuntimeError("aucun nom trouvé dans le contenu")
        if ext and not nouveau.lower().endswith("." + ext):
            nouveau += "." + ext
        os.replace(chemin, os.path.join(PARTAGES, f"{ms}--{nouveau}"))
    except Exception as e:
        print(f"partage pas renommé ({fichier}) : {e}", flush=True)
    finally:
        EN_NOMMAGE.pop(fichier, None)


def _texte(octets):
    try:
        octets[:4096].decode("utf-8")
        return b"\0" not in octets[:4096]
    except UnicodeDecodeError:
        return False


def partages():
    """Les fichiers partagés des dernières 24 h qui attendent d'être joints."""
    try:
        noms = sorted(n for n in os.listdir(PARTAGES) if NOM_PARTAGE_OK.fullmatch(n)
                      and time.time() - EN_NOMMAGE.get(n, 0) > 60)  # pas ceux qu'on est en train de nommer
    except OSError:
        noms = []
    limite, l = time.time() - 86400, []
    for n in noms:
        le = int(n.split("--")[0]) / 1000
        if le <= limite:
            continue
        titre = n.split("--", 1)[1]
        typ = type_de(titre)
        try:
            taille = os.path.getsize(os.path.join(PARTAGES, n))
        except OSError:
            continue
        l.append({"nom": n, "le": le, "type": typ, "taille": taille, "titre": titre,
                  "image": typ in ("image/jpeg", "image/png", "image/gif", "image/webp")})
    return {"ok": True, "partages": l}


def partage_fichier(nom):
    """(chemin, type) d'un fichier qui attend d'être joint, ou (None, "") ; serveur.py l'envoie par morceaux."""
    c = os.path.join(PARTAGES, str(nom or ""))
    if not NOM_PARTAGE_OK.fullmatch(str(nom or "")) or not os.path.isfile(c):
        return None, ""
    with open(c, "rb") as f:
        return c, type_de(nom.split("--", 1)[1], f.read(16))


def partages_pris(req):
    """Joints à un message (ou écartés) : ils quittent la liste, gardés 7 jours dans partages/pris/ puis effacés (menage_partages)."""
    os.makedirs(os.path.join(PARTAGES, "pris"), exist_ok=True)
    for nom in req.get("noms") or []:
        if NOM_PARTAGE_OK.fullmatch(str(nom)) and os.path.isfile(os.path.join(PARTAGES, nom)):
            os.replace(os.path.join(PARTAGES, nom), os.path.join(PARTAGES, "pris", nom))
    return 200, {"ok": True}


def menage_partages():
    """Appelé par la collecte : ce qui a été joint il y a plus de 7 jours, ou jamais joint après 7 jours, est effacé."""
    limite = time.time() - 7 * 86400
    for dossier in (os.path.join(PARTAGES, "pris"), PARTAGES):
        try:
            for n in os.listdir(dossier):
                c = os.path.join(dossier, n)
                if os.path.isfile(c) and os.path.getmtime(c) < limite:
                    os.remove(c)
        except OSError:
            pass


def repartir(req):
    """La conversation est trop chargée (contexte ≥ 70 %) : le prochain message part dans une session
    Claude neuve (sans --resume), qui relit la fin de l'historique et le résume. L'historique reste affiché, rien n'est perdu."""
    conv = str(req.get("id") or "")
    if not ID_OK.fullmatch(conv) or not os.path.isdir(os.path.join(CONVS, conv)):
        return 404, {"ok": False, "erreur": "conversation inconnue"}
    with verrou(conv):
        m = meta(conv)
        if m.get("statut") in ("en_cours", "attente_place") or file_attente(conv):
            return 409, {"ok": False, "erreur": "Claude travaille encore : attends qu'il ait fini"}
        if m.get("session"):
            m.setdefault("sessions_avant", []).append({"session": m["session"], "contexte": m.get("contexte"), "le": time.time()})
        m.pop("session", None)
        m.pop("contexte", None)
        ecrire(os.path.join(CONVS, conv, "meta.json"), m)
        with open(os.path.join(CONVS, conv, "evenements.jsonl"), "a", encoding="utf-8") as f:
            f.write(json.dumps({"k": "info", "texte": "Nouvelle session : Claude repart à neuf avec un résumé de ce qui précède.", "t": round(time.time(), 1)},
                               ensure_ascii=False) + "\n")
    return 200, {"ok": True}


if __name__ == "__main__":  # python3 claude_cockpit.py suivant <conv> : lancé par lancer.py à la fin d'un tour réussi
    import sys
    if len(sys.argv) == 3 and sys.argv[1] == "suivant":
        suivant(sys.argv[2])
