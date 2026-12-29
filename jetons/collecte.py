#!/usr/bin/env python3
"""Token Tracker (Cockpit Kit) — collecte des consommations Claude.

  python3 collecte.py construire
      lit, pour chaque compte Claude (comptes.json du module claude/, sinon /root/.claude seul) :
      - les journaux de Claude Code (<dossier>/projects/**/*.jsonl) → jetons, coût estimé, conversations ;
      - le quota de l'abonnement (session 5 h, semaine, remise à zéro) ;
      puis écrit $COCKPIT_DATA/jetons/data.json (servi par serveur.py). Ce qui a été lu dans un journal est gardé dans
      memoire-lecture.sqlite tant que le journal n'a pas changé.
  python3 collecte.py quotas
      relit seulement les quotas (quelques secondes) et les pose dans data.json : boutons « Actualiser » et ↻.

Bibliothèque standard uniquement. Les journaux sont ouverts en lecture seule.
JETONS_LECTURE_SEULE=1 : n'écrit RIEN dans les dossiers des comptes (pas de renouvellement de connexion,
pas de cache de quota dans le dossier) : sert aux essais sur un compte qu'on ne veut pas toucher.
"""
import argparse
import collections
import contextlib
import fcntl
import glob
import json
import os
import sqlite3
import subprocess
import sys
import time
import zlib
import urllib.error
import urllib.request
from datetime import datetime, timezone
from zoneinfo import ZoneInfo

ICI = os.path.dirname(os.path.abspath(__file__))


# ---------- configuration (/etc/cockpit/cockpit.env, lu comme cockpit/kitconf.py) ----------

def lire_env(fichier):
    out = {}
    try:
        for ligne in open(fichier, encoding="utf-8"):
            k, _, v = ligne.strip().partition("=")
            if k and v and not k.startswith("#"):
                out[k.strip()] = v.strip().strip('"').strip("'")
    except OSError:
        pass
    return out


_CONF = lire_env(os.environ.get("COCKPIT_ENV", "/etc/cockpit/cockpit.env"))


def conf(cle, defaut=""):
    return os.environ.get(cle) or _CONF.get(cle) or defaut


def fuseau():
    nom = conf("COCKPIT_TZ")
    if not nom:
        try:
            nom = open("/etc/timezone").read().strip()
        except OSError:
            nom = ""
    try:
        return ZoneInfo(nom or "Europe/Paris")
    except Exception:
        return ZoneInfo("Europe/Paris")


TZ = fuseau()
DATA = conf("COCKPIT_DATA", "/var/lib/cockpit")
DOSSIER = os.path.join(DATA, "jetons")             # data.json, archive, historique des quotas, cache
COMPTES_JSON = os.path.join(DATA, "comptes", "comptes.json")  # format : claude/COMPTES.md
CLAUDE_VRAI = conf("CLAUDE_VRAI", "/root/.local/bin/claude")
LECTURE_SEULE = conf("JETONS_LECTURE_SEULE") in ("1", "oui", "true")
COMPTE_DEFAUT = {"nom": "Mon compte", "dossier": "/root/.claude", "defaut": True}

# $ par million de jetons : entrée, sortie, lecture cache, écriture cache (5 min).
# Sur abonnement, c'est une « valeur équivalente API » (coût estimé), pas une dépense.
TARIFS = [
    ("claude-fable-5", (10.0, 50.0, 0.25, 12.5)),
    ("claude-mythos", (10.0, 50.0, 0.25, 12.5)),
    ("claude-opus-5-5", (4.0, 20.0, 0.20, 5.0)),
    ("claude-opus-5", (5.0, 25.0, 0.50, 6.25)),
    ("claude-opus-4", (5.0, 25.0, 0.50, 6.25)),
    ("claude-sonnet-5", (2.0, 10.0, 0.20, 2.5)),
    ("claude-sonnet-4", (3.0, 15.0, 0.30, 3.75)),
    ("claude-haiku-5", (0.10, 0.50, 0.01, 0.125)),
    ("claude-haiku-4", (1.0, 5.0, 0.10, 1.25)),
]


def tarif(modele):
    m = (modele or "").lower()
    for prefixe, prix in TARIFS:
        if prefixe in m:
            return prix
    return None


def cout(modele, entree, sortie, lu, ecrit, ecrit_1h=0):
    prix = tarif(modele)
    if prix is None:
        return 0.0
    pe, ps, pl, pw = prix
    # écriture cache 1 h = 2 × le prix d'entrée
    return (entree * pe + sortie * ps + lu * pl + (ecrit - ecrit_1h) * pw + ecrit_1h * pe * 2) / 1e6


def nom_modele(modele):
    m = (modele or "inconnu").split("/")[-1].replace("[1m]", "")
    m = m.split("-2025")[0].split("-2026")[0]
    if m.startswith("claude-"):
        parts = m[len("claude-"):].split("-")
        version = ".".join(p for p in parts[1:] if p.isdigit())
        return f"Claude {parts[0].capitalize()} {version}".strip()
    return m


def fournisseur(modele):
    return "Anthropic" if "claude" in (modele or "").lower() else "Autre"


def heure(ts):
    """Clé horaire locale « AAAA-MM-JJTHH »."""
    return datetime.fromtimestamp(ts, TZ).strftime("%Y-%m-%dT%H")


def ts_iso(texte):
    return datetime.fromisoformat(texte.replace("Z", "+00:00")).timestamp()


class Cumul:
    """Agrège par (heure, plateforme, modèle brut, usage, compte) + par session."""

    def __init__(self):
        self.d = collections.defaultdict(lambda: [0, 0, 0, 0, 0, 0, 0.0])
        self.sessions = {}

    def ajouter(self, h, plateforme, modele, usage, entree=0, sortie=0, lu=0, ecrit=0, ecrit_1h=0, appels=1, compte=None):
        r = self.d[(h, plateforme, modele, usage, compte or "")]
        for i, v in enumerate((entree, sortie, lu, ecrit, ecrit_1h, appels, 0.0)):
            r[i] += v

    def session(self, cle, plateforme, titre, debut, fin, modele, entree, sortie, lu, ecrit, ecrit_1h=0, appels=1, compte=None):
        s = self.sessions.setdefault(cle, {
            "plateforme": plateforme, "titre": titre, "debut": debut, "fin": fin,
            "jetons": 0, "cout": 0.0, "appels": 0, "modeles": collections.Counter(), "compte": compte,
        })
        s["debut"] = min(s["debut"], debut)
        s["fin"] = max(s["fin"], fin)
        if titre and not s["titre"]:
            s["titre"] = titre
        n = entree + sortie + lu + ecrit
        s["jetons"] += n
        s["appels"] += appels
        s["cout"] += cout(modele, entree, sortie, lu, ecrit, ecrit_1h)
        s["modeles"][nom_modele(modele)] += n

    def lignes(self):
        return [[h, p, m, u, c, *v] for (h, p, m, u, c), v in sorted(self.d.items())]

    def liste_sessions(self):
        out = []
        for cle, s in self.sessions.items():
            if not s["jetons"]:
                continue
            out.append({
                "id": cle, "plateforme": s["plateforme"], "titre": (s["titre"] or "Sans titre")[:90],
                "debut": int(s["debut"]), "fin": int(s["fin"]), "jetons": s["jetons"],
                "cout": round(s["cout"], 4), "appels": round(s["appels"]),
                "modele": s["modeles"].most_common(1)[0][0] if s["modeles"] else "",
                "compte": s["compte"],
            })
        out.sort(key=lambda x: -x["jetons"])
        return out


# ---------- Claude Code (<dossier du compte>/projects) ----------

def texte_utilisateur(o):
    c = (o.get("message") or {}).get("content")
    if isinstance(c, list):
        c = " ".join(b.get("text", "") for b in c if isinstance(b, dict) and b.get("type") == "text")
    if not isinstance(c, str):
        return ""
    c = " ".join(c.split())
    if c.startswith("<") or c.startswith("Caveat:"):
        return ""
    return c


DEJA_LUS = set()  # journaux déjà lus (chemin réel) : les comptes partagent le dossier des conversations de l'écran Claude


class MemoireLecture:
    """Ce qui a été lu dans un journal est gardé ici tant que le fichier n'a pas changé (taille + date). Fichier jetable : supprimé,
    il se refait tout seul à la collecte suivante (plus longue)."""

    def __init__(self, chemin):
        self.c = sqlite3.connect(chemin, timeout=30)
        self.c.execute("create table if not exists lus (cle text primary key, taille int, modif int, contenu blob)")
        self.vues, self.relus, self.dernier = set(), 0, time.time()

    def lire(self, cle, st):
        self.vues.add(cle)
        r = self.c.execute("select contenu from lus where cle=? and taille=? and modif=?", (cle, st.st_size, st.st_mtime_ns)).fetchone()
        return json.loads(zlib.decompress(r[0])) if r else None

    def garder(self, cle, st, contenu):
        self.relus += 1
        self.c.execute("insert or replace into lus values (?,?,?,?)",
                       (cle, st.st_size, st.st_mtime_ns, zlib.compress(json.dumps(contenu).encode(), 3)))
        if time.time() - self.dernier > 5:  # une collecte coupée en route garde ce qu'elle a déjà lu
            self.c.commit()
            self.dernier = time.time()

    def finir(self):
        for (cle,) in self.c.execute("select cle from lus").fetchall():
            if cle not in self.vues:
                self.c.execute("delete from lus where cle=?", (cle,))
        self.c.commit()
        self.c.close()


def ouvrir_memoire():
    """La mémoire de lecture ; abîmée, elle est refaite ; impossible à ouvrir, tout est relu (None)."""
    chemin = os.path.join(DOSSIER, "memoire-lecture.sqlite")
    for _ in range(2):
        try:
            return MemoireLecture(chemin)
        except sqlite3.OperationalError as exc:
            print("mémoire de lecture indisponible :", exc, file=sys.stderr)
            return None
        except sqlite3.DatabaseError:
            with contextlib.suppress(OSError):
                os.remove(chemin)
    return None


def lire_journal(f):
    """Réponses facturables d'un journal : [id, requête, ts, modèle, sous-agent, session, titre, jetons]."""
    reponses, vus, titres = [], set(), {}
    with open(f, errors="ignore") as fh:
        for ligne in fh:
            if '"summary"' in ligne[:40] or ('"type":"user"' in ligne and '"usage"' not in ligne):
                try:
                    o = json.loads(ligne)
                except ValueError:
                    continue
                sid = o.get("sessionId") or os.path.basename(f)
                if o.get("type") == "summary" and o.get("summary"):
                    titres[sid] = o["summary"]
                elif o.get("type") == "user" and sid not in titres and not o.get("isMeta"):
                    t = texte_utilisateur(o)
                    if t:
                        projet = os.path.basename(o.get("cwd") or "")
                        titres[sid] = ((f"[{projet}] " if projet else "") + t)[:200]
                continue
            if '"usage"' not in ligne or '"assistant"' not in ligne:
                continue
            try:
                o = json.loads(ligne)
            except ValueError:
                continue
            if o.get("type") != "assistant":
                continue
            msg = o.get("message") or {}
            modele = msg.get("model") or ""
            u = msg.get("usage") or {}
            if not u or modele.startswith("<") or not o.get("timestamp"):
                continue
            cle = (msg.get("id"), o.get("requestId"))
            if cle in vus:
                continue
            vus.add(cle)
            cc = u.get("cache_creation") or {}
            t = dict(
                entree=u.get("input_tokens") or 0,
                sortie=u.get("output_tokens") or 0,
                lu=u.get("cache_read_input_tokens") or 0,
                ecrit=u.get("cache_creation_input_tokens") or 0,
                ecrit_1h=cc.get("ephemeral_1h_input_tokens") or 0,
            )
            sid = o.get("sessionId") or os.path.basename(f)
            reponses.append([*cle, ts_iso(o["timestamp"]), modele, bool(o.get("isSidechain")), sid, titres.get(sid, ""), t])
    return reponses


def lire_claude_code(racine, plateforme, cumul, compte, memoire=None):
    """Lit tous les journaux d'un dossier de compte ; chaque appel est rangé sous le nom de ce compte."""
    vus = set()
    for f in glob.glob(os.path.join(racine, "**", "*.jsonl"), recursive=True):
        vrai = os.path.realpath(f)
        if vrai in DEJA_LUS:
            continue
        DEJA_LUS.add(vrai)
        try:
            st = os.stat(vrai)  # avant la lecture : un journal qui grossit pendant qu'on le lit sera relu la fois suivante
            reponses = memoire.lire(vrai, st) if memoire else None
            if reponses is None:
                reponses = lire_journal(vrai)
                if memoire:
                    memoire.garder(vrai, st, reponses)
        except OSError:
            continue
        for id_msg, requete, ts, modele, annexe, sid, titre, t in reponses:
            if (id_msg, requete) in vus:
                continue
            vus.add((id_msg, requete))
            cumul.ajouter(heure(ts), plateforme, modele, "Sous-agent" if annexe else "Conversation", compte=compte, **t)
            cumul.session(f"{compte}:{sid}", plateforme, titre, ts, ts, modele, compte=compte, **t)


# ---------- comptes Claude ----------

def charger_comptes():
    """Liste des comptes dans l'ordre de la rotation (claude/COMPTES.md) ; sans fichier : /root/.claude seul."""
    try:
        cfg = json.load(open(COMPTES_JSON, encoding="utf-8"))
        comptes = [c for c in cfg.get("comptes") or [] if c.get("nom") and c.get("dossier")]
        if comptes:
            return comptes, float(cfg.get("seuil", 92))
    except (OSError, ValueError):
        pass
    return [dict(COMPTE_DEFAUT)], 92.0


def fichier_compte(c):
    """.claude.json (e-mail, organisation) : dans HOME pour le dossier par défaut, sinon dans le dossier du compte."""
    if os.path.realpath(c["dossier"]) == os.path.realpath(os.path.expanduser("~/.claude")):
        return os.path.expanduser("~/.claude.json")
    return os.path.join(c["dossier"], ".claude.json")


def journal_connexion(nom, texte):
    os.makedirs(DOSSIER, exist_ok=True)
    with open(os.path.join(DOSSIER, "connexions.log"), "a") as fh:
        fh.write(f"{datetime.now(TZ).isoformat(timespec='seconds')} [{nom}] {texte}\n")


def compte_echecs(dossier, pas):
    """Nombre de renouvellements refusés d'affilée pour ce compte (pas = +1 ajoute, 0 remet à zéro)."""
    f = os.path.join(dossier, ".echecs-renouvellement")
    try:
        n = int(open(f).read())
    except (OSError, ValueError):
        n = 0
    n = n + 1 if pas else 0
    if not LECTURE_SEULE:
        with open(f, "w") as fh:
            fh.write(str(n))
    return n


# Le jeton d'un an (.jeton-long, `claude setup-token`) n'a pas le droit de lire /api/oauth/usage, mais un appel
# de 1 mot renvoie le quota dans ses en-têtes (anthropic-ratelimit-unified-5h/7d-*). Coût quasi nul ; lu au plus
# toutes les 9 min (cache <dossier>/.quota-jeton-long.json, même fichier que l'enveloppe claude/bin/claude).
JETON_LONG_CACHE_S = 9 * 60


def quota_jeton_long(dossier, timeout=20, forcer=False):
    """Quota lu avec le jeton d'un an, au format « limits » de /api/oauth/usage, ou None.
    forcer : relire tout de suite, sans la réserve de 9 min."""
    cache_f = os.path.join(dossier, ".quota-jeton-long.json")
    try:
        with open(cache_f, encoding="utf-8") as f:
            c = json.load(f)
        if not forcer and time.time() - c["t"] < JETON_LONG_CACHE_S:
            return c
    except Exception:
        pass
    try:
        with open(os.path.join(dossier, ".jeton-long"), encoding="utf-8") as f:
            jeton = f.read().strip()
    except OSError:
        return None
    corps = json.dumps({"model": "claude-haiku-4-5", "max_tokens": 1,
                        "system": "You are Claude Code, Anthropic's official CLI for Claude.",
                        "messages": [{"role": "user", "content": "ok"}]}).encode()
    req = urllib.request.Request("https://api.anthropic.com/v1/messages", data=corps, headers={
        "Authorization": "Bearer " + jeton, "anthropic-beta": "oauth-2025-04-20",
        "anthropic-version": "2023-06-01", "content-type": "application/json", "User-Agent": "cockpit-jetons/1.0"})
    try:
        with urllib.request.urlopen(req, timeout=timeout) as r:
            h = r.headers
    except urllib.error.HTTPError as exc:  # 429 quota épuisé : les en-têtes disent quand même où on en est
        h = exc.headers
    except Exception:
        return None
    iso = lambda t: datetime.fromtimestamp(int(t), timezone.utc).isoformat() if t else None
    limits = []
    for cle, kind, groupe in (("5h", "session", "session"), ("7d", "weekly_all", "weekly")):
        u = h.get(f"anthropic-ratelimit-unified-{cle}-utilization")
        if u is None:
            continue
        limits.append({"kind": kind, "group": groupe, "percent": round(float(u) * 100, 1), "scope": None,
                       "resets_at": iso(h.get(f"anthropic-ratelimit-unified-{cle}-reset")),
                       "is_active": h.get("anthropic-ratelimit-unified-representative-claim") == {"5h": "five_hour", "7d": "seven_day"}[cle]})
    if not limits:
        return None
    c = {"t": time.time(), "brut": {"limits": limits}}
    if not LECTURE_SEULE:
        try:
            with open(cache_f + ".tmp", "w", encoding="utf-8") as f:
                json.dump(c, f)
            os.chmod(cache_f + ".tmp", 0o600)
            os.replace(cache_f + ".tmp", cache_f)
        except OSError:
            pass
    return c


def lire_compte_claude(compte, forcer=False):
    dossier = compte["dossier"]
    res = {"nom": compte["nom"], "etat": "ok"}
    try:  # connexion longue durée (1 an, ajouter_compte.sh jeton) : date de fin
        res["jeton_long"] = open(os.path.join(dossier, ".jeton-long.expire")).read().strip()
    except OSError:
        pass
    try:
        info = json.load(open(fichier_compte(compte))).get("oauthAccount") or {}
        res.update(email=info.get("emailAddress"), organisation=info.get("organizationName"))
    except Exception:
        pass
    cred_path = os.path.join(dossier, ".credentials.json")
    brut = None
    f_cache = os.path.join(DOSSIER, "cache-quota", compte["nom"].replace("/", "_") + ".json")

    def secours_jeton_long():
        # Anthropic coupe la connexion normale ~30 jours après la connexion ; le jeton d'un an prend le relais.
        q = (quota_jeton_long(dossier, forcer=True) if forcer else None) or quota_jeton_long(dossier)
        if q:
            res["via_jeton_long"] = True
            return q["brut"], q["t"]
        return None, None

    def jeton():
        o = (json.load(open(cred_path)).get("claudeAiOauth") or {})
        return o.get("accessToken"), (o.get("expiresAt") or 0) / 1000, o.get("subscriptionType"), o.get("rateLimitTier")

    try:
        acces, expire, abo, palier = jeton()
    except Exception:
        # pas de connexion normale : le jeton d'un an seul suffit pour lire le quota
        brut, lu_le = secours_jeton_long()
        if brut is None:
            res["etat"] = "non connecté"
            return res
        acces, expire, abo, palier = None, 0, None, None
    res.update(abonnement=abo, palier=palier)
    try:
        a_renouveler = bool((json.load(open(cred_path)).get("claudeAiOauth") or {}).get("refreshToken"))
    except Exception:
        a_renouveler = False
    if brut is not None:
        pass
    elif not a_renouveler and not acces:
        brut, lu_le = secours_jeton_long()
        if brut is None:
            res["etat"] = "à reconnecter"  # plus rien à renouveler : seule une reconnexion peut aider
            return res
    elif (not acces or expire < time.time() + 30 * 60) and LECTURE_SEULE:
        # mode essai : on ne touche pas à la connexion ; jeton encore valable → on lit quand même
        if not acces or expire < time.time():
            brut, lu_le = secours_jeton_long()
            if brut is None:
                res["etat"] = "jeton expiré (lecture seule : pas de renouvellement)"
                return res
    elif not acces or expire < time.time() + 30 * 60:
        # Jeton bientôt expiré : la CLI officielle le renouvelle (refresh token, verrou .credentials.lock géré par elle).
        # « auth status » ne renouvelle jamais ; « plugin list » seulement si des plugins sont installés ;
        # « mcp list » renouvelle toujours.
        env = dict(os.environ, CLAUDE_CONFIG_DIR=dossier)
        env.pop("CLAUDE_CODE_OAUTH_TOKEN", None)
        # Un renouvellement refusé peut faire effacer la connexion par la CLI. On garde une copie avant chaque
        # essai et on la remet si la CLI a vidé le fichier : un refus passager (réseau, panne Anthropic, deux
        # renouvellements en même temps) ne déconnecte plus le compte ; on réessaie au tour suivant.
        try:
            copie = open(cred_path).read()
        except OSError:
            copie = None
        expire_avant = expire
        for cmd in (["plugin", "list"], ["mcp", "list"]):
            try:
                # la vraie CLI, pas l'enveloppe (qui donnerait le jeton 1 an et empêcherait ce renouvellement)
                r = subprocess.run([CLAUDE_VRAI, "--debug", *cmd], env=env, capture_output=True, text=True,
                                   stdin=subprocess.DEVNULL, timeout=120)
                acces, expire, abo, palier = jeton()
            except Exception as exc:
                journal_connexion(compte["nom"], f"claude {' '.join(cmd)} : {type(exc).__name__}")
                continue
            if expire != expire_avant or not acces:
                # la CLI a tenté un renouvellement : on garde la réponse d'Anthropic (sans les jetons)
                lignes = [l for l in (r.stdout + r.stderr).splitlines() if any(m in l for m in ("OAuth", "oauth", "refresh", "401", "400"))]
                journal_connexion(compte["nom"], ("renouvelée jusqu'à " + datetime.fromtimestamp(expire, TZ).strftime("%d/%m %H:%M")) if acces
                                  else "refus : " + " | ".join(l[-160:] for l in lignes[:3]))
            if acces and expire > time.time() + 30 * 60:
                break
        res["renouvele"] = datetime.now(TZ).isoformat(timespec="minutes")
        if not acces and copie and '"refreshToken":""' not in copie.replace(" ", ""):
            echecs = compte_echecs(dossier, +1)
            if echecs < 6:  # ~10 min de refus d'affilée (collecte toutes les 2 min) avant de déclarer le compte déconnecté
                with open(cred_path, "w") as fh:
                    fh.write(copie)
                os.chmod(cred_path, 0o600)
                res["etat"] = f"renouvellement refusé ({echecs}/6), nouvel essai dans 2 min"
                return res
        if not acces or expire < time.time():
            brut, lu_le = secours_jeton_long()
            if brut is None:
                res["etat"] = "à reconnecter"
                return res
        else:
            compte_echecs(dossier, 0)
    if brut is None:
        try:
            # dernière lecture réussie de moins de 90 s : on ne relit pas (Anthropic limite le nombre de lectures)
            cache = json.load(open(f_cache))
            if time.time() - cache["t"] < 90:
                brut, lu_le = cache["brut"], cache["t"]
        except Exception:
            pass
    if brut is None:
        try:
            req = urllib.request.Request("https://api.anthropic.com/api/oauth/usage", headers={
                "Authorization": "Bearer " + acces, "anthropic-beta": "oauth-2025-04-20", "User-Agent": "cockpit-jetons/1.0"})
            with urllib.request.urlopen(req, timeout=20) as r:
                brut = json.load(r)
            lu_le = time.time()
            try:  # dernière lecture réussie, resservie si Anthropic refuse la suivante (429)
                os.makedirs(os.path.dirname(f_cache), exist_ok=True)
                with open(f_cache + ".tmp", "w") as fh:
                    json.dump({"t": lu_le, "brut": brut}, fh)
                os.replace(f_cache + ".tmp", f_cache)
            except OSError:
                pass
        except Exception as exc:
            code = getattr(exc, "code", None)
            # 429 = Anthropic limite le NOMBRE de lectures du quota ; ce n'est pas une déconnexion.
            # On affiche la dernière lecture réussie si elle a moins de 30 min, sinon un message clair.
            try:
                cache = json.load(open(f_cache))
            except Exception:
                cache = None
            if code == 429 and cache and time.time() - cache["t"] < 30 * 60:
                brut, lu_le = cache["brut"], cache["t"]
                res["lecture_differee"] = True
            else:
                # Anthropic peut RÉVOQUER une connexion ; la lecture du quota répond alors 429 ou 401 sans le dire.
                # On vérifie sur /api/oauth/profile (non limité) : si « revoked » et que le jeton d'un an ne répond
                # pas non plus, c'est « à reconnecter ».
                if code in (401, 429):
                    try:
                        urllib.request.urlopen(urllib.request.Request("https://api.anthropic.com/api/oauth/profile", headers={
                            "Authorization": "Bearer " + acces, "anthropic-beta": "oauth-2025-04-20",
                            "User-Agent": "cockpit-jetons/1.0"}), timeout=15).close()
                    except Exception as exc2:
                        try:
                            corps2 = exc2.read().decode("utf-8", "replace") if getattr(exc2, "code", None) == 401 else ""
                        except Exception:
                            corps2 = ""
                        if "revoked" in corps2:
                            brut, lu_le = secours_jeton_long()
                            if brut is None:
                                res["etat"] = "à reconnecter"
                                res["revoque"] = True
                                return res
                if brut is None:
                    res["etat"] = ("quota illisible (Anthropic limite les lectures, nouvel essai dans 2 min)" if code == 429
                                   else f"quota illisible ({type(exc).__name__}{' ' + str(code) if code else ''})")
                    return res
    fenetres = []
    # « limits » est la liste officielle des limites (session, semaine, semaine par modèle)
    for lim in brut.get("limits") or []:
        if lim.get("percent") is None:
            continue
        scope = lim.get("scope") or {}
        modele = (scope.get("model") or {}).get("display_name")
        surface = scope.get("surface")
        surface = surface.get("display_name") if isinstance(surface, dict) else surface
        if lim.get("group") == "session":
            nom = "Session (5 h)"
        elif modele or surface:
            nom = "Semaine" if modele else "Semaine · " + str(surface)
        else:
            nom = "Semaine · tous modèles"
        fenetres.append({"cle": lim.get("kind"), "nom": nom, "modele": modele, "pct": float(lim["percent"]),
                         "reset": lim.get("resets_at"), "actif": bool(lim.get("is_active")),
                         "gravite": lim.get("severity")})
    if not fenetres:  # ancien format
        libelles = {"five_hour": "Session (5 h)", "seven_day": "Semaine · tous modèles",
                    "seven_day_opus": "Semaine · Opus", "seven_day_sonnet": "Semaine · Sonnet"}
        cles = {"five_hour": "session", "seven_day": "weekly_all"}
        for k, v in brut.items():
            if k in libelles and isinstance(v, dict) and v.get("utilization") is not None:
                fenetres.append({"cle": cles.get(k, k), "nom": libelles[k], "pct": float(v["utilization"]), "reset": v.get("resets_at")})
    # enveloppes en dollars (crédit inclus, renvoyé sous un nom interne)
    for k, v in brut.items():
        if isinstance(v, dict) and v.get("limit_dollars"):
            fenetres.append({"cle": k, "nom": "Crédit d'usage inclus", "pct": float(v.get("utilization") or 0),
                             "reset": v.get("resets_at"), "dollars": [v.get("used_dollars"), v.get("limit_dollars")]})
    res["fenetres"] = fenetres
    rep = brut.get("seven_day_breakdown") or {}
    res["repartition"] = [[r.get("display_name"), r.get("percent")] for r in rep.get("rows") or [] if r.get("percent")]
    res["extra"] = bool((brut.get("extra_usage") or {}).get("is_enabled"))
    res["lu_a"] = datetime.fromtimestamp(lu_le, TZ).isoformat(timespec="minutes")
    return res


def priorite(comptes_cfg, comptes_lus, seuil):
    """Ordre de la rotation (= ordre de comptes.json) et compte en cours : le premier connecté, pas en panne
    (etat.json de l'enveloppe), dont la session et la semaine sont sous le seuil — même règle que claude/bin/claude."""
    try:
        pannes = json.load(open(os.path.join(DATA, "comptes", "etat.json")))
    except Exception:
        pannes = {}
    actif = None
    for c in comptes_lus:
        if c.get("etat") != "ok" or (pannes.get(c["nom"]) or {}).get("panne_jusqua", 0) > time.time():
            continue
        f = {x.get("cle"): x["pct"] for x in c.get("fenetres") or [] if not x.get("dollars")}
        semaine = max((p for k, p in f.items() if k and k.startswith("weekly")), default=0)
        if f.get("session", 0) < seuil and semaine < seuil:
            actif = c["nom"]
            break
    return {"ordre": [c["nom"] for c in comptes_cfg], "actif": actif or (comptes_cfg[0]["nom"] if comptes_cfg else None),
            "tous_epuises": actif is None and any(c.get("etat") == "ok" for c in comptes_lus), "seuil": seuil}


# ---------- archive ----------

def archiver(lignes, sessions, fichier):
    """Claude Code efface ses journaux de plus de 30 jours : on garde ici tout ce qui a déjà été vu (sinon
    les périodes « 6 mois », « 1 an » et « Total » se videraient). Pour chaque ligne (heure, plateforme, modèle,
    usage, compte) et chaque session, on retient la version la plus grosse entre l'archive et la lecture du jour
    (un journal ne fait que grossir ou disparaître)."""
    try:
        arch = json.load(open(fichier))
    except Exception:
        arch = {"lignes": [], "sessions": []}
    poids = lambda l: sum(l[5:9])
    garde = {}
    for l in arch["lignes"] + lignes:
        k = tuple(l[:5])
        if k not in garde or poids(l) >= poids(garde[k]):
            garde[k] = l
    ses = {}
    for se in arch["sessions"] + sessions:
        if se["id"] not in ses or se["jetons"] >= ses[se["id"]]["jetons"]:
            ses[se["id"]] = se
    tmp = fichier + ".tmp"
    with open(tmp, "w") as fh:
        json.dump({"lignes": sorted(garde.values()), "sessions": list(ses.values())}, fh, separators=(",", ":"), ensure_ascii=False)
    os.replace(tmp, fichier)
    return sorted(garde.values()), list(ses.values())


def historique_quota_comptes(comptes, fichier, jours=7):
    """Note le quota de chaque compte à chaque collecte (fichier jsonl) et renvoie 7 jours par compte :
    {nom: [[t, session %, semaine %], …]}."""
    t = int(time.time())
    with open(fichier, "a") as fh:
        for c in comptes:
            f = {x.get("cle"): x for x in c.get("fenetres") or []}
            if "session" not in f:
                continue
            semaine = max((x["pct"] for k, x in f.items() if k and k.startswith("weekly")), default=0)
            fh.write(json.dumps({"t": t, "nom": c["nom"], "s": f["session"]["pct"], "w": semaine}) + "\n")
    limite = t - jours * 86400
    out, garder = collections.defaultdict(list), []
    with open(fichier) as fh:
        for l in fh:
            o = json.loads(l)
            if o["t"] >= limite:
                out[o["nom"]].append([o["t"], o["s"], o["w"]])
                garder.append(l)
    if len(garder) > 20000:  # le fichier ne grossit pas sans fin
        with open(fichier + ".tmp", "w") as fh:
            fh.writelines(garder)
        os.replace(fichier + ".tmp", fichier)
    return dict(out)


# ---------- commandes ----------

@contextlib.contextmanager
def verrou(nom):
    """La collecte complète (minuteur) et la lecture rapide des quotas (bouton) peuvent tourner en même temps : jamais deux lectures
    des comptes à la fois (deux renouvellements de connexion grilleraient le compte), ni deux écritures de data.json."""
    os.makedirs(DOSSIER, exist_ok=True)
    with open(os.path.join(DOSSIER, f".verrou-{nom}"), "w") as fh:
        fcntl.flock(fh, fcntl.LOCK_EX)
        yield


def ecrire_data(data, sortie):
    tmp = sortie + ".tmp"
    with open(tmp, "w") as fh:
        json.dump(data, fh, separators=(",", ":"), ensure_ascii=False)
    os.replace(tmp, sortie)


def construire(args):
    os.makedirs(DOSSIER, exist_ok=True)
    comptes_cfg, seuil = charger_comptes()
    cumul, memoire = Cumul(), ouvrir_memoire()
    vus = set()
    for c in comptes_cfg:
        d = os.path.realpath(c["dossier"])
        if d in vus:
            continue
        vus.add(d)
        lire_claude_code(os.path.join(d, "projects"), "Claude Code", cumul, c["nom"], memoire)
    relus = "tout"
    if memoire:
        relus = memoire.relus
        memoire.finir()
    lignes, sessions = archiver(cumul.lignes(), cumul.liste_sessions(), os.path.join(DOSSIER, "archive.json"))
    sessions.sort(key=lambda x: -x["jetons"])

    modeles, sortie = {}, []
    for h, plateforme, modele, usage, compte, e, s, lu, ec, ec1h, appels, _ in lignes:
        nom = nom_modele(modele)
        modeles.setdefault(nom, {"fournisseur": fournisseur(modele)})
        sortie.append([h, plateforme, nom, usage, e, s, lu, ec, round(appels, 2), round(cout(modele, e, s, lu, ec, ec1h), 5), compte])

    with verrou("comptes"):
        comptes_claude = [lire_compte_claude(c) for c in comptes_cfg]
    data = {
        "genere": datetime.now(TZ).isoformat(timespec="seconds"),
        "profil": {"nom": conf("COCKPIT_PRENOM")},
        "colonnes": ["heure", "plateforme", "modele", "usage", "entree", "sortie", "cache_lu", "cache_ecrit", "appels", "cout", "compte"],
        "lignes": sortie,
        "modeles": modeles,
        "sessions": sessions[:500],
        # toutes les conversations en court (fin, compte) : le chiffre « Conversations » de la page, par période
        "conv": [[se["fin"], se.get("compte")] for se in sessions],
        "comptes_claude": comptes_claude,
        "quota_comptes": historique_quota_comptes(comptes_claude, os.path.join(DOSSIER, "quota-historique.jsonl")),
        "priorite": priorite(comptes_cfg, comptes_claude, seuil),
    }
    with verrou("data"):
        ecrire_data(data, args.sortie)
    print(f"{len(comptes_claude)} compte(s), {len(sortie)} lignes, {len(data['sessions'])} conversations, journaux relus : {relus} → {args.sortie}")


def quotas(args):
    """Les quotas seuls, posés dans data.json : quelques secondes. L'historique des conversations reste relu par le minuteur."""
    t0 = time.time()
    if not os.path.exists(args.sortie):  # toute première fois
        return construire(args)
    comptes_cfg, seuil = charger_comptes()
    with verrou("comptes"):
        neufs = [lire_compte_claude(c, forcer=True) for c in comptes_cfg]
    with verrou("data"):
        with open(args.sortie) as fh:
            data = json.load(fh)
        anciens = {c.get("nom"): c for c in data.get("comptes_claude") or []}
        # erreur passagère (réseau, Anthropic qui limite les lectures…) : on garde la dernière bonne lecture, avec son heure (lu_a) ;
        # « à reconnecter » s'affiche tout de suite
        passager = lambda c: str(c.get("etat") or "").startswith(("quota illisible", "renouvellement refusé"))
        garde = lambda c: passager(c) and (anciens.get(c["nom"]) or {}).get("etat") == "ok"
        data["comptes_claude"] = [anciens[c["nom"]] if garde(c) else c for c in neufs]
        frais = [c for c in neufs if not garde(c)]
        data["quota_comptes"] = historique_quota_comptes(frais, os.path.join(DOSSIER, "quota-historique.jsonl")) or data.get("quota_comptes") or {}
        data["priorite"] = priorite(comptes_cfg, data["comptes_claude"], seuil)
        data["quotas_lus"] = datetime.now(TZ).isoformat(timespec="seconds")
        ecrire_data(data, args.sortie)
    print(f"{len(frais)} compte(s) relu(s) sur {len(neufs)} en {time.time() - t0:.1f} s → {args.sortie}")


def main():
    p = argparse.ArgumentParser()
    sp = p.add_subparsers(dest="cmd", required=True)
    for nom in ("construire", "quotas"):
        sp.add_parser(nom).add_argument("--sortie", default=os.path.join(DOSSIER, "data.json"))
    args = p.parse_args()
    {"construire": construire, "quotas": quotas}[args.cmd](args)


if __name__ == "__main__":
    main()
