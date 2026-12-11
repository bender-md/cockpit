#!/usr/bin/env python3
"""Garde-fou « toujours en français » des Claude du Cockpit.
Hook Stop de Claude Code (lancer.py le passe par --settings) : à la fin d'un tour, si la dernière réponse est surtout en
anglais, Claude est renvoyé la réécrire en français. Les citations (> …), le code et les liens ne comptent pas."""
import json, re, sys

EN = set("the and is are was were with this that these those it's i'll i'm i've let's let now here's there's what which "
         "will would should can could have has had not but for from your you into still only just done found works".split())
FR = set("le la les et est une des pour avec dans je tu c'est ce cette qui que pas sur au aux du il elle on mais ou "
         "ton ta tes mon ma mes plus fait sont été très bien".split())


def langue(texte):
    t = re.sub(r"```.*?```", " ", texte, flags=re.S)
    t = "\n".join(l for l in t.splitlines() if not l.lstrip().startswith(">"))
    t = re.sub(r"`[^`]*`|https?://\S+|\[[^\]]*\]\([^)]*\)", " ", t)
    mots = re.findall(r"[a-zA-Zàâçéèêëîïôûùüÿœ']+", t.lower())
    en, fr = sum(m in EN for m in mots), sum(m in FR for m in mots)
    return "en" if en >= 5 and en > 1.5 * fr else "fr"


def dernier_texte(chemin):
    dernier = ""
    try:
        with open(chemin, encoding="utf-8") as f:
            for l in f:
                try:
                    e = json.loads(l)
                except Exception:
                    continue
                if e.get("type") == "user" and isinstance(e.get("message", {}).get("content"), str):
                    dernier = ""  # un nouveau message : on repart de zéro
                if e.get("type") != "assistant":
                    continue
                for b in e.get("message", {}).get("content") or []:
                    if isinstance(b, dict) and b.get("type") == "text" and b.get("text", "").strip():
                        dernier = b["text"]
    except Exception:
        pass
    return dernier


def main():
    try:
        d = json.load(sys.stdin)
    except Exception:
        return
    if d.get("stop_hook_active"):
        return  # déjà renvoyé une fois : on ne boucle pas
    texte = d.get("last_assistant_message") or dernier_texte(d.get("transcript_path") or "")
    if texte and langue(texte) == "en":
        print(json.dumps({"decision": "block", "reason": "Ta dernière réponse est en anglais. On ne lit que le français ici : "
                          "réécris-la entièrement en français (même contenu, même mise en forme, sans t'excuser longuement)."}, ensure_ascii=False))


if __name__ == "__main__":
    if len(sys.argv) > 1 and sys.argv[1] == "--essai":
        print(langue(sys.stdin.read()))
    else:
        main()
