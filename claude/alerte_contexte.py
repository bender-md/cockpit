#!/usr/bin/env python3
"""Alerte « conversation longue ». Hook UserPromptSubmit (reglages-francais.json) : chaque message relit toute la conversation, donc une
longue conversation use le quota plus vite. Claude prévient, une fois par palier, et signale un changement de sujet.
Paliers : 40, 60, 80 et 90 % de la taille maximale ; avec un petit abonnement (kitconf.ECONOME), 60 000, 100 000 et 150 000 jetons.
Ne bloque jamais un message."""
import json, os, re, sys

sys.path.insert(0, os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "cockpit"))
import kitconf  # noqa: E402

CONVS = os.path.join(kitconf.DATA, "convs")
PRENOM = kitconf.PRENOM or "la personne"
NOTES = os.path.join(kitconf.ESPACE, "NOTES.md")
PALIERS = (60000, 100000, 150000) if kitconf.ECONOME else (40, 60, 80, 90)
DEBUT = 45000 if kitconf.ECONOME else 15  # en dessous, rien n'est dit (une conversation neuve fait déjà ≈ 30 000 jetons)


def message(taille, deja):
    """(texte pour Claude, palier à retenir). taille : en jetons (mode économe) ou en % ; deja : dernier palier annoncé."""
    if taille < DEBUT:
        return "", 0
    palier = max([p for p in PALIERS if p <= taille], default=0)
    dit = f"{round(taille / 1000)} 000 jetons" if kitconf.ECONOME else f"{taille} %"
    t = (f"Taille de cette conversation : {dit}. Si ce message lance une vraie tâche sans rapport avec le sujet de la conversation, "
         f"dis-le à {PRENOM} en une ligne et suis la règle « Une conversation par sujet » de CLAUDE.md. Sinon, n'en parle pas.")
    if palier > deja:
        t += (f" Palier franchi : finis d'abord ce qui est demandé, note dans {NOTES} ce qui est fait, décidé, à faire (quelques lignes "
              "datées), puis termine en proposant, en une ligne, de continuer dans une nouvelle conversation, avec la phrase à y coller")
        t += (" : chaque message relit toute la conversation, donc plus elle est longue, plus elle use le quota de l'abonnement."
              if kitconf.ECONOME else f" (« Contexte : {taille} %. »).")
        t += f" C'est {PRENOM} qui choisit : si la conversation continue ici, n'insiste pas avant le palier suivant."
        if palier == PALIERS[-1]:
            t += " Précise que la conversation sera bientôt résumée automatiquement, avec un risque de perdre des détails anciens."
    return t, palier


def main():
    conv = os.environ.get("LC_COCKPIT_CONV", "")
    if not re.fullmatch(r"[a-z0-9-]{1,60}", conv):
        return
    d = os.path.join(CONVS, conv)
    try:
        with open(os.path.join(d, "meta.json"), encoding="utf-8") as f:
            c = json.load(f).get("contexte") or {}
    except (OSError, ValueError):
        return
    jetons = c.get("tokens") or 0
    taille = jetons if kitconf.ECONOME else round(100 * jetons / (c.get("max") or 1000000))
    memo = os.path.join(d, "alerte-contexte.json")
    try:
        with open(memo) as f:
            deja = json.load(f).get("palier", 0)
    except (OSError, ValueError):
        deja = 0
    t, palier = message(taille, deja)
    if palier != deja:  # redescend aussi après un nouveau départ ou un résumé automatique
        with open(memo + ".tmp", "w") as f:
            json.dump({"palier": palier}, f)
        os.replace(memo + ".tmp", memo)
    if t:
        print(json.dumps({"hookSpecificOutput": {"hookEventName": "UserPromptSubmit", "additionalContext": t}}, ensure_ascii=False))


if __name__ == "__main__":
    try:
        main()
    except Exception as e:
        print("alerte_contexte :", e, file=sys.stderr)
