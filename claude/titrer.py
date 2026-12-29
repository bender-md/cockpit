#!/usr/bin/env python3
"""Titre automatique des conversations Claude du Cockpit (sauf si la conversation a été renommée à la main).
python3 titrer.py <conv> [--force] : lancé par lancer.py à la fin d'un tour réussi. Un titre court (3 à 6 mots) est demandé à
Haiku après la 1re réponse, puis refait une fois au 4e message (plus de contexte), puis revérifié tous les REVOIR messages
sur les derniers échanges (Haiku répond GARDER s'il colle encore, sinon un nouveau titre).
Petit abonnement (kitconf.ECONOME) : un seul titre, après la 1re réponse, et plus aucun appel ensuite.
Jamais si le titre a été choisi à la main (meta.titre_manuel, posé par claude_cockpit.renommer)."""
import fcntl, json, os, re, subprocess, sys, time

sys.path.insert(0, os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "cockpit"))
import kitconf  # noqa: E402

CONVS = os.path.join(kitconf.DATA, "convs")
CLAUDE = kitconf.CLAUDE_BIN
PALIERS = (1,) if kitconf.ECONOME else (1, 4)  # nombre de messages de la personne au moment où on (re)titre
REVOIR = 4  # ensuite, titre revérifié tous les 4 messages de la personne (8, 12, 16…)


def lire(p, d):
    try:
        with open(p, encoding="utf-8") as f:
            return json.load(f)
    except Exception:
        return d


def ecrire(p, o):
    t = p + ".tmp"
    with open(t, "w", encoding="utf-8") as f:
        json.dump(o, f, ensure_ascii=False, indent=1)
    os.replace(t, p)


def evenements(conv):
    l = []
    try:
        with open(os.path.join(CONVS, conv, "evenements.jsonl"), encoding="utf-8", errors="ignore") as f:
            for x in f:
                try:
                    l.append(json.loads(x))
                except Exception:
                    pass
    except OSError:
        pass
    return l


def defaut(texte):
    return " ".join((texte or "").split())[:70]


def a_titrer(m, evts, force):
    if m.get("titre_manuel"):
        return 0
    moi = [e for e in evts if e.get("k") == "moi"]
    if not moi or not any(e.get("k") == "texte" for e in evts):
        return 0
    deja = m.get("titre_auto")
    if not deja and m.get("titre") != defaut(moi[0].get("texte")):
        return 0  # titre posé autrement (renommé avant le 02/11, ou par un outil) : on n'y touche pas
    n = len(moi)
    if force:
        return n
    palier = max((p for p in PALIERS if n >= p), default=0)
    if n > PALIERS[-1] and not kitconf.ECONOME:
        palier = PALIERS[-1] + (n - PALIERS[-1]) // REVOIR * REVOIR
    return n if palier and (deja or 0) < palier else 0


def contexte(evts):
    moi = [" ".join((e.get("texte") or "").split())[:400] for e in evts if e.get("k") == "moi"]
    rep = [" ".join((e.get("texte") or "").split())[:500] for e in evts if e.get("k") == "texte"]
    lignes = ["Premiers messages de la personne :"] + [f"- {x}" for x in moi[:3]]
    if len(moi) > 3:
        lignes += ["Derniers messages de la personne :"] + [f"- {x}" for x in moi[-2:]]
    lignes += ["Dernière réponse de Claude :", rep[-1] if rep else ""]
    return "\n".join(lignes)


def haiku(consigne):
    env = dict(os.environ, HOME="/root", PATH=kitconf.PATH_ROBOTS)
    r = subprocess.run([CLAUDE, "-p", "--model", "haiku", "--strict-mcp-config", "--tools", ""], input=consigne,
                       capture_output=True, text=True, timeout=120, cwd="/tmp", env=env)
    if r.returncode != 0 or re.search(r"authenticat|api error|rate limit|usage limit|hit your .{0,20}limit", r.stdout or "", re.I):
        print(f"IA en panne (code {r.returncode}) : pas de titre", file=sys.stderr)
        raise SystemExit(1)  # rien n'est écrit : le titre sera redemandé à la fin du prochain message
    return (r.stdout or "").strip()


def contexte_recent(evts):
    """Pour revérifier un titre, ce qui compte, c'est ce qu'on fait maintenant (derniers messages)"""
    moi = [" ".join((e.get("texte") or "").split())[:400] for e in evts if e.get("k") == "moi"]
    rep = [" ".join((e.get("texte") or "").split())[:500] for e in evts if e.get("k") == "texte"]
    return "\n".join(["Premier message de la personne :", f"- {moi[0][:200]}" if moi else "",
                      "Derniers messages de la personne :"] + [f"- {x}" for x in moi[-4:]]
                     + ["Dernières réponses de l'assistant :"] + [f"- {x}" for x in rep[-2:]])


def nettoyer(t):
    t = t.strip().strip("*#").strip().rstrip(".")
    t = re.sub(r"^(titre|title)[^:]{0,30}:\s*", "", t, flags=re.I).strip()  # « Titre : … », « Titre de la conversation : … »
    for a, b in (('"', '"'), ("«", "»"), ("“", "”"), ("'", "'")):  # guillemets autour de tout le titre seulement
        if len(t) > 2 and t.startswith(a) and t.endswith(b):
            t = t[1:-1].strip()
    if t.count("«") > t.count("»"):
        t += " »"
    return t if 3 <= len(t) <= 60 else ""


def reverifier(titre, ctx):
    """"" si le titre colle encore à ce qu'on fait, sinon le nouveau titre"""
    consigne = (f"Une conversation entre une personne et son assistant s'appelle : « {titre} ». Voici où elle en est :\n\n{ctx}\n\n"
                "Le titre dit-il encore de quoi parle la conversation, surtout ce qu'on y fait maintenant ? Si oui (même à peu près), "
                "réponds exactement GARDER. Si le sujet a vraiment changé ou si le titre induit en erreur, réponds par un nouveau titre "
                "qui couvre ce qu'on fait maintenant : 3 à 6 mots, en français, sans emoji, sans point final, première lettre en "
                "majuscule, avec le nom précis de ce dont il s'agit. Réponds uniquement par GARDER ou par le titre.")
    t = haiku(consigne).splitlines()
    t = (t[-1] if t else "").strip()
    if not t or "GARDER" in t.upper():
        return ""
    t = nettoyer(t)
    return "" if t.lower() == titre.lower() else t


def demander(ctx):
    consigne = ("Voici le début d'une conversation entre une personne et son assistant. Donne-lui un titre court qui dit de quoi elle parle "
                "vraiment : 3 à 6 mots, en français, sans emoji, sans point final, première lettre en majuscule. Garde le nom précis "
                "de ce dont il s'agit (marque, resto, personne, appli, site) tel qu'il apparaît dans la conversation. "
                "Réponds uniquement par le titre.\n\n" + ctx)
    t = haiku(consigne).splitlines()
    return nettoyer(t[-1] if t else "")


def main(conv, force=False):
    dossier = os.path.join(CONVS, conv)
    m = lire(os.path.join(dossier, "meta.json"), {})
    evts = evenements(conv)
    n = a_titrer(m, evts, force)
    if not n:
        titre = ""
    elif n > PALIERS[-1] and m.get("titre_auto"):
        titre = reverifier(m.get("titre") or "", contexte_recent(evts))
        if not titre:  # titre gardé : on note quand même le passage pour ne pas redemander avant 4 messages
            with open(os.path.join(dossier, ".verrou"), "a") as v:
                fcntl.flock(v, fcntl.LOCK_EX)
                m2 = lire(os.path.join(dossier, "meta.json"), {})
                if m2.get("titre") == m.get("titre") and not m2.get("titre_manuel"):
                    m2["titre_auto"] = n
                    ecrire(os.path.join(dossier, "meta.json"), m2)
    else:
        titre = demander(contexte(evts))
    if titre:
        # écrit sous le même verrou que claude_cockpit.py, et seulement si personne n'a changé le titre entre-temps
        with open(os.path.join(dossier, ".verrou"), "a") as v:
            fcntl.flock(v, fcntl.LOCK_EX)
            m2 = lire(os.path.join(dossier, "meta.json"), {})
            if m2.get("titre_manuel") or m2.get("titre") != m.get("titre"):
                titre = ""
            else:
                m2["titre"], m2["titre_auto"] = titre, n
                ecrire(os.path.join(dossier, "meta.json"), m2)
        if titre:
            print(f"{conv} : {m.get('titre')!r} → {titre!r}")
            m["titre"] = titre


if __name__ == "__main__":
    if len(sys.argv) >= 2:
        main(sys.argv[1], "--force" in sys.argv)
