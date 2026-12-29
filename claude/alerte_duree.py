#!/usr/bin/env python3
"""Alerte « ça dure trop ». Hook PostToolUse (reglages-francais.json). Quand le travail dépasse la durée annoncée (⏱️) de 25 %, puis à
2 et 3 fois, ou 20 min sans annonce, Claude est prévenu : il le dit et va au plus court. Une fois par palier. Ne bloque jamais rien."""
import json, os, re, sys, time

sys.path.insert(0, os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "cockpit"))
import kitconf  # noqa: E402

CONVS = os.path.join(kitconf.DATA, "convs")
PRENOM = kitconf.PRENOM or "la personne"


def palier(ecoule, prevu):
    r = ecoule / max(prevu, 4)   # une annonce de 1 ou 2 min ne déclenche rien avant 5 min
    return 3 if r >= 3 else 2 if r >= 2 else 1 if r >= 1.25 else 0


def main():
    d = json.load(sys.stdin)
    conv = os.environ.get("LC_COCKPIT_CONV", "")
    if d.get("agent_id") or not re.fullmatch(r"[a-z0-9-]{1,60}", conv):
        return   # un assistant : c'est à la conversation principale d'être prévenue
    dossier = os.path.join(CONVS, conv)
    with open(os.path.join(dossier, "meta.json"), encoding="utf-8") as f:
        m = json.load(f)
    memo = os.path.join(dossier, "alerte-duree.json")
    try:
        with open(memo) as f:
            s = json.load(f)
    except (OSError, ValueError):
        s = {}
    est, tour = m.get("estimation") or {}, m.get("unite_systemd") or ""
    cle = f"{tour}|{est.get('le', '')}"
    if s.get("cle") != cle:
        s = {"cle": cle, "vu": time.time(), "palier": 0}
    debut, prevu = (est["le"], est["minutes"]) if est.get("le") else (s["vu"], 16)
    ecoule = (time.time() - debut) / 60
    p = palier(ecoule, prevu)
    if p > s["palier"]:
        annonce = f"tu avais annoncé {prevu} min" if est.get("le") else "tu n'as annoncé aucune durée"
        t = (f"Durée : {ecoule:.0f} min de travail, {annonce}. Écris maintenant à {PRENOM}, en une ligne : ce qui est fait, ce qui prend du "
             "temps, puis une nouvelle ligne ⏱️ avec le temps restant. Ensuite va au plus court : garde ce qui est demandé, regroupe les "
             "tests restants, pas de nouvelle relecture ni d'amélioration en plus. Les contrôles avant un paiement, un envoi à quelqu'un "
             "ou une suppression restent obligatoires.")
        if p >= 2:
            t += " Si un résultat utilisable existe déjà, livre-le maintenant et liste ce qui reste."
        s["palier"] = p
        print(json.dumps({"hookSpecificOutput": {"hookEventName": "PostToolUse", "additionalContext": t}}, ensure_ascii=False))
    with open(memo + ".tmp", "w") as f:
        json.dump(s, f)
    os.replace(memo + ".tmp", memo)


if __name__ == "__main__":
    try:
        main()
    except Exception as e:
        print("alerte_duree :", e, file=sys.stderr)
