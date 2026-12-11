#!/usr/bin/env python3
"""Signe un raccourci compilé par Cherri (fichier .plist XML écrit par `cherri -d --skip-sign`) avec HubSign (RoutineHub),
le même service que `cherri --hubsign` : POST {"shortcutName", "shortcut": <plist XML>} → fichier signé (commence par AEA1).

Avant de signer, corrige un défaut de Cherri v2.3.0 : `const x = rawAction("is.workflow.actions.downloadurl", {…})`
perd l'identifiant (il écrit « is.workflow.actions.rawaction », action inconnue sur l'iPhone). On le remet d'après
les paramètres (WFHTTPBodyType → downloadurl). Sans ça, « Envoyer au Cockpit » ne pourrait pas envoyer le fichier
lui-même (fileRequest() de Cherri n'accepte qu'un dictionnaire comme corps).

Usage : signer.py <entree.plist> <sortie.shortcut> <nom du raccourci>
"""
import json, plistlib, sys, time, urllib.error, urllib.request

HUBSIGN = "https://hubsign.routinehub.services/sign"


def corriger(d):
    n = 0
    for a in d.get("WFWorkflowActions", []):
        p = a.get("WFWorkflowActionParameters") or {}
        if a.get("WFWorkflowActionIdentifier") == "is.workflow.actions.rawaction" and "WFHTTPBodyType" in p:
            a["WFWorkflowActionIdentifier"] = "is.workflow.actions.downloadurl"
            n += 1
    restes = [a for a in d.get("WFWorkflowActions", []) if a.get("WFWorkflowActionIdentifier") == "is.workflow.actions.rawaction"]
    if restes:
        sys.exit(f"signer : {len(restes)} action(s) brute(s) sans identifiant connu, raccourci non signé")
    return n


def signer(xml, nom):
    corps = json.dumps({"shortcutName": nom, "shortcut": xml.decode()}).encode()
    for essai in range(3):  # HubSign refuse parfois une fois (charge) : on réessaie après une pause
        req = urllib.request.Request(HUBSIGN, data=corps, headers={"Content-Type": "application/json", "User-Agent": "cherri/2.3.0"})
        try:
            with urllib.request.urlopen(req, timeout=60) as r:
                signe = r.read()
            if signe[:4] == b"AEA1":
                return signe
            err = "réponse qui ne ressemble pas à un raccourci signé"
        except urllib.error.HTTPError as e:
            err = f"HTTP {e.code} : {e.read()[:200].decode(errors='replace')}"
        except Exception as e:
            err = str(e)[:200]
        print(f"signer : essai {essai + 1} raté ({err})", file=sys.stderr)
        time.sleep(10 * (essai + 1))
    sys.exit("signer : HubSign n'a pas signé « " + nom + " » : " + err)


if __name__ == "__main__":
    if len(sys.argv) != 4:
        sys.exit(__doc__)
    entree, sortie, nom = sys.argv[1:]
    with open(entree, "rb") as f:
        d = plistlib.load(f)
    corriger(d)
    signe = signer(plistlib.dumps(d, fmt=plistlib.FMT_XML), nom)
    with open(sortie, "wb") as f:
        f.write(signe)
    print(f"signé : {sortie} ({len(signe) // 1024} Ko)")
