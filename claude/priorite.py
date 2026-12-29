#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""Rotation des comptes Claude du Cockpit Kit (copie allégée de la rotation d'origine).

Chaque appel à `claude` passe par l'enveloppe bin/claude, qui demande ici le PREMIER compte disponible
de $COCKPIT_DATA/comptes/comptes.json (format : claude/COMPTES.md), à CHAQUE appel. Dès qu'un compte du
dessus redevient disponible, l'appel suivant repart dessus.
Quand tous sont épuisés, on lance quand même le dernier : la vraie erreur de quota s'affiche.

Lecture du quota : endpoint d'usage d'Anthropic (gratuit, ne consomme rien), ou un appel d'1 jeton
pour un compte en connexion longue durée (.jeton-long).

Usage :
    priorite.py                  # état lisible des comptes + compte choisi
    priorite.py --json           # idem pour la machine
    priorite.py choisir [--model M]   # nom du compte choisi
    priorite.py journal [--jours 1]   # derniers appels : quel compte a servi
"""
import argparse
import fcntl
import json
import os
import sys
import time
import urllib.error
import urllib.request
from datetime import datetime, timezone
from zoneinfo import ZoneInfo

sys.path.insert(0, os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "cockpit"))
import kitconf  # noqa: E402

ICI = os.path.join(kitconf.DATA, "comptes")
CONFIG = os.path.join(ICI, "comptes.json")
ETAT = os.path.join(ICI, "etat.json")
VERROU = os.path.join(ICI, ".etat.lock")
JOURNAL = os.path.join(ICI, "journal.jsonl")
URL = "https://api.anthropic.com/api/oauth/usage"
TZ = ZoneInfo(os.environ.get("TZ") or "Europe/Paris")

CACHE_S = 180           # un compte disponible est relu au plus toutes les 3 min (21/10 : 60 s → 429 d'Anthropic)
PAUSE_ERREUR_S = 5 * 60  # après une lecture ratée, pas de nouvelle lecture pendant 5 min
SECOURS_S = 15 * 60     # lecture ratée : on garde la dernière valeur connue pendant 15 min
TIMEOUT_S = 6           # l'enveloppe ne doit jamais faire attendre longtemps un appel
PANNE_S = 10 * 60       # 22/10 : un compte qui vient d'échouer (connexion, quota, débit) est mis de côté 10 min
JOURNAL_MAX = 5_000_000  # ~5 Mo, puis on garde la moitié la plus récente


def config():
    """comptes.json ; absent → un seul compte, le dossier par défaut /root/.claude."""
    try:
        with open(CONFIG, encoding="utf-8") as f:
            return json.load(f)
    except FileNotFoundError:
        return {"seuil": 92, "comptes": [{"nom": "Mon compte", "dossier": "/root/.claude", "defaut": True}]}


# ---------- lecture du quota d'un compte ----------

def _jeton(dossier):
    """(jeton, expire_epoch) ou (None, 0) si le compte n'est pas connecté."""
    try:
        with open(os.path.join(dossier, ".credentials.json"), encoding="utf-8") as f:
            o = json.load(f).get("claudeAiOauth") or {}
    except Exception:
        return None, 0
    return (o.get("accessToken") or None), (o.get("expiresAt") or 0) / 1000


# La connexion normale (qui seule a le droit de lire /api/oauth/usage) peut être coupée par Anthropic
# environ 30 jours après la connexion. Le jeton d'un an (.jeton-long) n'a pas ce droit, mais un appel de 1 mot renvoie le quota dans ses
# en-têtes (anthropic-ratelimit-unified-5h/7d-*). Coût : quasi nul ; lu au plus toutes les 9 min
# (fichier partagé avec le Token Tracker). Pas de jauge Fable par ce chemin.
JETON_LONG_CACHE_S = 9 * 60


def quota_jeton_long(dossier, timeout=TIMEOUT_S, forcer=False):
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
        "anthropic-version": "2023-06-01", "content-type": "application/json", "User-Agent": "claude-comptes/1.0"})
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
    try:
        with open(cache_f + ".tmp", "w", encoding="utf-8") as f:
            json.dump(c, f)
        os.chmod(cache_f + ".tmp", 0o600)
        os.replace(cache_f + ".tmp", cache_f)
    except OSError:
        pass
    return c


def _epoch(iso):
    try:
        return datetime.fromisoformat(iso).timestamp() if iso else None
    except Exception:
        return None


def _lire_jauges(dossier):
    """{"jauges": [...]} ou {"erreur": "..."} ou {"non_connecte": True}."""
    jeton, expire = _jeton(dossier)
    if not jeton:
        # 18/10 : un compte avec connexion longue durée (.jeton-long) reste utilisable même si la
        # connexion normale (qui sert seulement à lire le quota) a sauté : quota inconnu, on l'essaie.
        if os.path.exists(os.path.join(dossier, ".jeton-long")):
            q = quota_jeton_long(dossier)
            if q:
                brut = q["brut"]
            else:
                return {"erreur": "quota illisible (connexion normale coupée), jeton longue durée utilisé"}
        else:
            return {"non_connecte": True}
    elif expire and expire < time.time():
        # La CLI renouvellera le jeton à sa prochaine utilisation (et le tableau des jetons
        # le renouvelle toutes les 10 min) : on ne sait pas lire, mais le compte reste essayable.
        return {"erreur": "jeton expiré (renouvelé au prochain appel)"}
    else:
        try:
            req = urllib.request.Request(URL, headers={
                "Authorization": "Bearer " + jeton, "anthropic-beta": "oauth-2025-04-20",
                "User-Agent": "claude-comptes/1.0"})
            with urllib.request.urlopen(req, timeout=TIMEOUT_S) as r:
                brut = json.load(r)
        except Exception as exc:
            return {"erreur": f"{type(exc).__name__}: {exc}"[:200]}
    jauges = []
    for lim in brut.get("limits") or []:
        if lim.get("percent") is None:
            continue
        scope = lim.get("scope") or {}
        jauges.append({"kind": lim.get("kind"), "groupe": lim.get("group"), "pct": float(lim["percent"]),
                       "reset": _epoch(lim.get("resets_at")),
                       "modele": (scope.get("model") or {}).get("display_name")})
    if not jauges:  # ancien format
        for k in ("five_hour", "seven_day", "seven_day_opus", "seven_day_sonnet"):
            v = brut.get(k)
            if isinstance(v, dict) and v.get("utilization") is not None:
                jauges.append({"kind": k, "groupe": "session" if k == "five_hour" else "weekly",
                               "pct": float(v["utilization"]), "reset": _epoch(v.get("resets_at")),
                               "modele": {"seven_day_opus": "Opus", "seven_day_sonnet": "Sonnet"}.get(k)})
    for v in brut.values():  # compte bloqué (raison donnée par Anthropic)
        if isinstance(v, dict) and v.get("locked_reason"):
            jauges.append({"kind": "verrou", "groupe": "verrou", "pct": 100.0,
                           "reset": _epoch(v.get("resets_at")), "modele": None})
    return {"jauges": jauges}


def _concerne(jauge, modele):
    """Une jauge propre à un modèle (ex. « Fable ») ne bloque que ce modèle-là."""
    if not jauge.get("modele"):
        return True
    if not modele:
        return True  # modèle inconnu (session interactive) : prudence
    return jauge["modele"].lower() in modele.lower()


def _bloquantes(jauges, modele, seuil):
    return [j for j in jauges if j["pct"] >= seuil and _concerne(j, modele)]


# ---------- état de tous les comptes (avec cache partagé) ----------

def _charger_etat():
    try:
        with open(ETAT, encoding="utf-8") as f:
            return json.load(f)
    except Exception:
        return {}


def _ecrire_etat(etat):
    tmp = ETAT + ".tmp"
    with open(tmp, "w", encoding="utf-8") as f:
        json.dump(etat, f, ensure_ascii=False, indent=1)
    os.replace(tmp, ETAT)


def statut(compte, modele, etat, seuil, forcer=False):
    """Met à jour etat[nom] si besoin et renvoie (statut, détail).
    statut : 'dispo' | 'epuise' | 'inconnu' | 'non_connecte'."""
    nom, maintenant = compte["nom"], time.time()
    e = etat.setdefault(nom, {})
    # 22/10 : l'enveloppe a vu ce compte échouer pour une raison liée au compte → on passe au suivant
    if e.get("panne_jusqua", 0) > maintenant:
        return "en_panne", e.get("panne_raison")
    jauges = e.get("jauges")
    frais = jauges is not None and maintenant - e.get("lu_a", 0) < CACHE_S
    # 21/10 : après une lecture ratée (souvent 429 « trop de lectures » d'Anthropic), on ne relit pas
    # avant PAUSE_ERREUR_S. Avant, chaque appel `claude` relisait aussitôt → le 429 s'entretenait.
    if not forcer and e.get("erreur_a", 0) > e.get("lu_a", 0) and maintenant - e["erreur_a"] < PAUSE_ERREUR_S:
        if jauges is None or maintenant - e.get("lu_a", 0) > SECOURS_S:
            return "inconnu", e.get("erreur")
        frais = True  # dernière valeur connue encore acceptable
    if jauges is not None and not forcer:
        bloq = _bloquantes(jauges, modele, seuil)
        # Épuisé : rien ne changera avant la remise à zéro annoncée → pas besoin de relire.
        if bloq and (frais or all(j.get("reset") and j["reset"] > maintenant for j in bloq)):
            return "epuise", bloq
        if frais and not bloq:
            return "dispo", None
    lu = _lire_jauges(compte["dossier"])
    if lu.get("non_connecte"):
        e.update(non_connecte=True, lu_a=maintenant)
        return "non_connecte", None
    e.pop("non_connecte", None)
    if "jauges" in lu:
        e.update(jauges=lu["jauges"], lu_a=maintenant)
        e.pop("erreur", None)
    else:
        e.update(erreur=lu["erreur"], erreur_a=maintenant)
        if jauges is None or maintenant - e.get("lu_a", 0) > SECOURS_S:
            return "inconnu", lu["erreur"]
    bloq = _bloquantes(e["jauges"], modele, seuil)
    return ("epuise", bloq) if bloq else ("dispo", None)


def choisir(modele=None, forcer=False):
    """Renvoie (compte choisi, raison, tableau des statuts)."""
    cfg = config()
    seuil = float(cfg.get("seuil", 98))
    os.makedirs(ICI, exist_ok=True)
    with open(VERROU, "w") as verrou:
        fcntl.flock(verrou, fcntl.LOCK_EX)
        etat = _charger_etat()
        statuts, choix, raison = [], None, ""
        for c in cfg["comptes"]:
            s, detail = statut(c, modele, etat, seuil, forcer)
            statuts.append((c, s, detail))
            if choix is None and s in ("dispo", "inconnu"):
                choix = c
                raison = "disponible" if s == "dispo" else "quota illisible, on essaie"
                if not forcer:
                    break  # pas besoin de lire les comptes du dessous
        if choix is None:
            # Tous épuisés (ou déconnectés) : on lance le dernier compte connecté ; la vraie erreur de quota s'affiche.
            connectes = [c for c, s, _ in statuts if s != "non_connecte"]
            choix = connectes[-1] if connectes else cfg["comptes"][0]
            raison = "tous les comptes épuisés"
        etat["_actif"] = {"nom": choix["nom"], "raison": raison, "a": time.time()}
        _ecrire_etat(etat)
    return choix, raison, statuts


def marquer_panne(nom, raison):
    """Appelé par l'enveloppe quand un appel `claude` vient d'échouer à cause du compte (connexion refusée,
    quota ou limite de débit) : le compte est sauté pendant PANNE_S, l'essai suivant prend le compte d'après."""
    with open(VERROU, "w") as verrou:
        fcntl.flock(verrou, fcntl.LOCK_EX)
        etat = _charger_etat()
        e = etat.setdefault(nom, {})
        e.update(panne_jusqua=time.time() + PANNE_S, panne_raison=raison[:200], panne_a=time.time())
        _ecrire_etat(etat)


# ---------- journal des appels ----------

def journaliser(compte, raison, modele, appelant):
    ligne = json.dumps({"t": round(time.time()), "compte": compte["nom"], "dossier": compte["dossier"],
                        "modele": modele or "", "raison": raison, "appelant": appelant},
                       ensure_ascii=False)
    try:
        with open(JOURNAL, "a", encoding="utf-8") as f:
            fcntl.flock(f, fcntl.LOCK_EX)
            f.write(ligne + "\n")
        if os.path.getsize(JOURNAL) > JOURNAL_MAX:
            with open(JOURNAL, "r+", encoding="utf-8") as f:
                fcntl.flock(f, fcntl.LOCK_EX)
                lignes = f.readlines()
                f.seek(0)
                f.writelines(lignes[len(lignes) // 2:])
                f.truncate()
    except Exception:
        pass  # le journal ne doit jamais empêcher un appel


# ---------- affichage ----------

def _heure(epoch):
    if not epoch:
        return "?"
    d = datetime.fromtimestamp(epoch, TZ)
    return d.strftime("%H:%M") if d.date() == datetime.now(TZ).date() else d.strftime("%d/%m %H:%M")


def _nom_jauge(j):
    if j["groupe"] == "session":
        return "session 5 h"
    if j["groupe"] == "verrou":
        return "compte bloqué"
    return "semaine" + (f" {j['modele']}" if j.get("modele") else "")


def lisible(choix, raison, statuts):
    lignes = []
    for i, (c, s, detail) in enumerate(statuts, 1):
        if s == "dispo":
            etat = _charger_etat().get(c["nom"], {})
            jauges = ", ".join(f"{_nom_jauge(j)} {j['pct']:.0f} %" for j in etat.get("jauges", []))
            txt = f"✅ disponible ({jauges})"
        elif s == "epuise":
            txt = "⛔ épuisé — " + ", ".join(f"{_nom_jauge(j)} {j['pct']:.0f} % jusqu'à {_heure(j.get('reset'))}"
                                            for j in detail)
        elif s == "inconnu":
            txt = f"❔ quota illisible ({detail}) — essayé quand même"
        elif s == "en_panne":
            fin = _charger_etat().get(c["nom"], {}).get("panne_jusqua")
            txt = f"⚠️ mis de côté jusqu'à {_heure(fin)} ({detail})"
        else:
            txt = "🔌 non connecté"
        lignes.append(f"{i}. {c['nom']}{' (' + c['qui'] + ')' if c.get('qui') else ''} : {txt}")
    lignes.append(f"→ Compte utilisé maintenant : {choix['nom']} ({raison})")
    return "\n".join(lignes)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("action", nargs="?", default="etat", choices=["etat", "choisir", "journal"])
    ap.add_argument("--model")
    ap.add_argument("--json", action="store_true")
    ap.add_argument("--jours", type=float, default=1)
    a = ap.parse_args()

    if a.action == "journal":
        depuis, compte = time.time() - a.jours * 86400, {}
        try:
            with open(JOURNAL, encoding="utf-8") as f:
                for l in f:
                    o = json.loads(l)
                    if o["t"] >= depuis:
                        compte[o["compte"]] = compte.get(o["compte"], 0) + 1
        except FileNotFoundError:
            pass
        print(json.dumps(compte, ensure_ascii=False) if a.json else
              "\n".join(f"{k} : {v} appels" for k, v in compte.items()) or "aucun appel")
        return 0

    choix, raison, statuts = choisir(a.model, forcer=(a.action == "etat"))
    if a.action == "choisir":
        print(choix["nom"])
    elif a.json:
        print(json.dumps({"actif": choix["nom"], "raison": raison,
                          "comptes": [{"nom": c["nom"], "statut": s} for c, s, _ in statuts]},
                         ensure_ascii=False))
    else:
        print(lisible(choix, raison, statuts))
    return 0


if __name__ == "__main__":
    sys.exit(main())
