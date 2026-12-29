#!/usr/bin/env python3
"""Réponses rapides de secours : des boutons adaptés à la question, jamais génériques.
python3 choix.py <conv> : lancé par lancer.py quand la dernière réponse attend une réponse sans bloc ```choix. Sonnet (Haiku avec
un petit abonnement, kitconf.ECONOME) lit cette réponse et propose 2 à 4 réponses courtes, rangées dans meta.choix = {"t": heure de la réponse, "liste": [...]} ; claude.js en
fait les boutons (seulement pour cette réponse-là)."""
import fcntl, json, os, re, subprocess, sys

sys.path.insert(0, os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "cockpit"))
import kitconf  # noqa: E402

CONVS = os.path.join(kitconf.DATA, "convs")
CLAUDE = kitconf.CLAUDE_BIN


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


def derniere_reponse(conv):
    der = None
    with open(os.path.join(CONVS, conv, "evenements.jsonl"), encoding="utf-8", errors="ignore") as f:
        for l in f:
            try:
                e = json.loads(l)
            except Exception:
                continue
            if e.get("k") == "texte":
                der = e
    return der


def proposer(texte):
    consigne = ("Tu écris les boutons de réponse rapide d'une messagerie. Voici la fin d'un message d'un assistant ; il attend une réponse de "
                "la personne. Écris 2 à 4 réponses que la personne elle-même pourrait envoyer d'un toucher : courtes (6 mots au plus), "
                "en français, à la première personne, qui répondent directement à la dernière demande (« 👉 À toi ») : accepter, "
                "dire que c'est fait, refuser, demander une précision. Tu ne donnes aucun avis sur la demande et tu n'ajoutes "
                "aucune mise en garde : tu proposes seulement ce que la personne répondrait. Jamais « Go », « Ok » ou « Continue » seuls. "
                "Une réponse par ligne, rien d'autre.\n\n" + texte[-1500:])
    env = dict(os.environ, HOME="/root", PATH=kitconf.PATH_ROBOTS)
    r = subprocess.run([CLAUDE, "-p", "--model", "haiku" if kitconf.ECONOME else "sonnet", "--strict-mcp-config", "--tools", ""], input=consigne,
                       capture_output=True, text=True, timeout=120, cwd="/tmp", env=env)
    if r.returncode != 0 or re.search(r"authenticat|api error|rate limit|usage limit|hit your .{0,20}limit", r.stdout or "", re.I):
        print(f"IA en panne (code {r.returncode}) : pas de boutons", file=sys.stderr)
        return []
    l = []
    for x in (r.stdout or "").splitlines():
        x = re.sub(r"^\s*(?:[-•*]|\d+[.)])\s*", "", x).strip().strip("«»\"“”").strip().rstrip(".")
        if 1 <= len(x) <= 40 and x.lower() not in (y.lower() for y in l):
            l.append(x)
    return l[:4]


def main(conv):
    e = derniere_reponse(conv)
    if not e:
        return
    liste = proposer(e.get("texte") or "")
    if len(liste) < 2:
        return
    dossier = os.path.join(CONVS, conv)
    with open(os.path.join(dossier, ".verrou"), "a") as v:
        fcntl.flock(v, fcntl.LOCK_EX)
        m = lire(os.path.join(dossier, "meta.json"), {})
        m["choix"] = {"t": e.get("t"), "liste": liste}
        ecrire(os.path.join(dossier, "meta.json"), m)
    print(conv, liste)


if __name__ == "__main__":
    if len(sys.argv) == 2:
        main(sys.argv[1])
