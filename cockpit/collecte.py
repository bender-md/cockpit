#!/usr/bin/env python3
"""Collecte du Cockpit Kit : lit le VPS et écrit $COCKPIT_DATA/data.json (servi en /data.json par serveur.py).

Lecture seule : processeur, mémoire, disque, charge, trafic, mises à jour, services en échec, services du Cockpit,
conteneurs Docker (s'il est installé), vitesse Internet (vitesse.py), place prise (dossiers.py), sauvegarde (si activée),
historique 7 jours dans $COCKPIT_DATA/historique/. Lancée toutes les 5 min par cockpit-collecte.timer.
Fait aussi le ménage des fichiers partagés (« AirDrop maison ») de plus de 7 jours.
"""
import json
import os
import re
import shutil
import subprocess
import time

import kitconf

SORTIE = os.path.join(kitconf.DATA, "data.json")
HISTO = os.path.join(kitconf.DATA, "historique")
SEMAINE = 7 * 86400
UNITE = kitconf.UNITE
# services suivis sur la page Serveur (absents = pas installés : affichés « absent »)
SERVICES = [s.strip() for s in kitconf.get("COCKPIT_SERVICES", "cockpit-web,cockpit-collecte.timer,jetons-web,jetons-collecte.timer,dictee,dictee-local,tailscaled").split(",") if s.strip()]


def lire_json(chemin, defaut=None):
    try:
        with open(chemin, encoding="utf-8") as f:
            return json.load(f)
    except Exception:
        return defaut


def etat_services(noms):
    if not noms:
        return {}
    r = subprocess.run(["systemctl", "is-active", *[n if n.endswith((".timer", ".service")) else n + ".service" for n in noms]],
                       capture_output=True, text=True, timeout=10)
    etats = dict(zip(noms, r.stdout.split()))
    # une tâche « oneshot » lancée par un minuteur est arrêtée entre deux passages : pas en panne si le dernier a réussi
    for n, e in etats.items():
        if e == "inactive" and not n.endswith(".timer"):
            u = n if n.endswith(".service") else n + ".service"
            p = subprocess.run(["systemctl", "show", "-p", "Type", "-p", "Result", "--value", u],
                               capture_output=True, text=True, timeout=10).stdout.split()
            if p[:2] == ["oneshot", "success"]:
                etats[n] = "active"
    return etats


def etat_docker():
    """{nom: {etat, statut}} des conteneurs ; {} si Docker n'est pas installé."""
    if not shutil.which("docker"):
        return None
    try:
        r = subprocess.run(["docker", "ps", "-a", "--format", "{{.Names}}|{{.State}}|{{.Status}}"],
                           capture_output=True, text=True, timeout=15)
    except Exception:
        return None
    if r.returncode != 0:
        return None
    res = {}
    for l in r.stdout.splitlines():
        nom, etat, statut = (l.split("|") + ["", ""])[:3]
        res[nom] = {"etat": etat, "statut": statut}
    return res


def octets(txt):
    """« 94.32MiB » → octets (sortie de docker stats)."""
    import re as _re
    m = _re.match(r"([\d.]+)\s*([KMGT]?i?B)", txt.strip())
    if not m:
        return 0
    return int(float(m.group(1)) * {"B": 1, "KiB": 1024, "MiB": 1024 ** 2, "GiB": 1024 ** 3, "TiB": 1024 ** 4,
                                    "KB": 1e3, "MB": 1e6, "GB": 1e9, "TB": 1e12}.get(m.group(2), 1))


def memoire_unites(noms, user=False):
    if not noms:
        return {}
    env = {**os.environ, "XDG_RUNTIME_DIR": "/run/user/0"} if user else None
    r = subprocess.run(["systemctl"] + (["--user"] if user else []) + ["show", "-p", "Id,MemoryCurrent", *noms],
                       capture_output=True, text=True, timeout=15, env=env)
    # un bloc par unité, séparés par une ligne vide (l'ordre des lignes dans un bloc n'est pas garanti)
    res = {}
    for bloc in r.stdout.strip().split("\n\n"):
        champs = dict(l.split("=", 1) for l in bloc.splitlines() if "=" in l)
        if champs.get("Id") and champs.get("MemoryCurrent", "").isdigit():
            res[champs["Id"]] = int(champs["MemoryCurrent"])
    return res


def lire_machine():
    os.makedirs(HISTO, exist_ok=True)
    maintenant = time.time()
    with open("/proc/stat") as f:
        v = [int(x) for x in f.readline().split()[1:]]
    repos, total = v[3] + v[4], sum(v[:8])
    prec = lire_json(os.path.join(HISTO, "cpu.json"), {}) or {}
    cpu = None
    if prec.get("total") and total > prec["total"]:
        cpu = round(100 * (1 - (repos - prec["repos"]) / (total - prec["total"])), 1)
    with open(os.path.join(HISTO, "cpu.json"), "w") as f:
        json.dump({"repos": repos, "total": total}, f)
    mem = {}
    with open("/proc/meminfo") as f:
        for l in f:
            k, _, val = l.partition(":")
            mem[k] = int(val.split()[0]) * 1024
    disque = shutil.disk_usage("/")
    with open("/proc/uptime") as f:
        depuis = maintenant - float(f.read().split()[0])
    with open("/proc/loadavg") as f:
        charge = [float(x) for x in f.read().split()[:3]]

    # qui consomme la mémoire : les services du Cockpit et les tours de Claude en cours
    conso = {}
    for u, m in memoire_unites(SERVICES).items():
        conso[u.replace(".service", "")] = m
    try:
        r = subprocess.run(["systemctl", "list-units", "--type=service", "--state=active", "--no-legend", "--plain", UNITE + "-*"],
                           capture_output=True, text=True, timeout=10)
        tours = [l.split()[0] for l in r.stdout.splitlines() if l.strip()]
        total = sum(memoire_unites(tours).values())
        if total:
            conso[f"Claude ({len(tours)} en cours)"] = total
    except Exception:
        pass
    if shutil.which("docker"):  # la mémoire des conteneurs Docker
        try:
            r = subprocess.run(["docker", "stats", "--no-stream", "--format", "{{.Name}}|{{.MemUsage}}"],
                               capture_output=True, text=True, timeout=30)
            for l in r.stdout.splitlines():
                n, _, u = l.partition("|")
                conso["Docker : " + n] = conso.get("Docker : " + n, 0) + octets(u.split("/")[0])
        except Exception:
            pass

    point = {"t": round(maintenant), "cpu": cpu, "charge": charge[0],
             "mem": round(100 * (1 - mem["MemAvailable"] / mem["MemTotal"]), 1),
             "disque": round(100 * disque.used / disque.total, 1)}
    # historique sur 7 jours glissants (un point toutes les 5 min)
    fichier = os.path.join(HISTO, "machine.jsonl")
    points = []
    try:
        with open(fichier) as f:
            points = [json.loads(l) for l in f if l.strip()]
    except Exception:
        pass
    points = [p for p in points if p["t"] > maintenant - SEMAINE] + [point]
    with open(fichier + ".tmp", "w") as f:
        f.write("".join(json.dumps(p) + "\n" for p in points))
    os.replace(fichier + ".tmp", fichier)
    # 24 h en détail, 7 jours en moyennes par heure
    jour = [p for p in points if p["t"] > maintenant - 86400]
    heures = {}
    for p in points:
        heures.setdefault(p["t"] // 3600, []).append(p)
    moy = lambda l, k: round(sum(p[k] for p in l if p.get(k) is not None) / max(1, sum(1 for p in l if p.get(k) is not None)), 1)
    semaine = [{"t": h * 3600, **{k: moy(l, k) for k in ("cpu", "mem", "disque", "charge")}} for h, l in sorted(heures.items())]
    return {
        "cpu": cpu, "coeurs": os.cpu_count(), "charge": charge,
        "mem_total": mem["MemTotal"], "mem_dispo": mem["MemAvailable"],
        "swap_total": mem.get("SwapTotal", 0), "swap_libre": mem.get("SwapFree", 0),
        "disque_total": disque.total, "disque_utilise": disque.used, "disque_libre": disque.free,
        "demarre": depuis,
        "conso": sorted(([k, v] for k, v in conso.items() if v > 1024 ** 2), key=lambda x: -x[1])[:12],
        "jour": jour, "semaine": semaine,
        "dossiers": lire_json(os.path.join(HISTO, "dossiers.json"), None),
    }


def passage_auto_maj():
    """L'installation automatique des mises à jour de sécurité (chaque matin) : {prevue, dernier} en secondes ; prevue = 0 si elle est coupée."""
    try:
        r = subprocess.run(["systemctl", "list-timers", "apt-daily-upgrade.timer", "--output=json"], capture_output=True, text=True, timeout=10)
        t = (json.loads(r.stdout) or [{}])[0]  # liste vide = minuterie arrêtée
        c = subprocess.run(["apt-config", "dump", "APT::Periodic::Unattended-Upgrade"], capture_output=True, text=True, timeout=10).stdout
        allume = bool(t.get("next")) and '"' in c and c.split('"')[1] not in ("", "0")
        return {"prevue": (t.get("next") or 0) // 10**6 if allume else 0, "dernier": (t.get("last") or 0) // 10**6}
    except Exception:
        return {"prevue": 0, "dernier": 0}


def etat_maj(maj, auto, maintenant):
    """Une mise à jour qui va s'installer seule n'allume pas de pastille. a_faire = celles qui demandent une action : installation
    automatique coupée, ou mise à jour déjà là au dernier passage et toujours pas installée."""
    n = maj.get("securite") or 0
    if auto["prevue"] <= maintenant:
        return {"a_faire": n, "prevue": 0}
    ratees = sum(1 for vu in (maj.get("vus") or {}).values() if vu < auto["dernier"] and maj.get("t", 0) >= auto["dernier"] + 600)
    return {"a_faire": ratees, "prevue": auto["prevue"] if n > ratees else 0}


def lire_systeme():
    """Ce qui mérite d'être suivi en plus des jauges : trafic, mises à jour, pannes, services du Cockpit."""
    maintenant = time.time()
    res = {}
    # trafic réseau de la carte qui sort sur Internet (route par défaut)
    try:
        iface = next(l.split()[0] for l in open("/proc/net/route") if l.split()[1:2] == ["00000000"])
        ligne = next(l for l in open("/proc/net/dev") if l.strip().startswith(iface + ":"))
        champs = ligne.split(":", 1)[1].split()
        rx, tx = int(champs[0]), int(champs[8])
        prec = lire_json(os.path.join(HISTO, "reseau.json"), {}) or {}
        trafic = lire_json(os.path.join(HISTO, "trafic.json"), {}) or {}
        jour = time.strftime("%Y-%m-%d")
        if prec.get("t"):
            # compteurs remis à zéro au redémarrage : on repart du compteur actuel
            drx = rx - prec["rx"] if rx >= prec["rx"] else rx
            dtx = tx - prec["tx"] if tx >= prec["tx"] else tx
            dt = maintenant - prec["t"]
            res["reseau"] = {"entrant_bits": round(drx * 8 / dt) if dt > 0 else None,
                             "sortant_bits": round(dtx * 8 / dt) if dt > 0 else None}
            j = trafic.setdefault(jour, [0, 0])
            j[0] += drx
            j[1] += dtx
        trafic = dict(sorted(trafic.items())[-62:])
        with open(os.path.join(HISTO, "reseau.json"), "w") as f:
            json.dump({"t": maintenant, "rx": rx, "tx": tx}, f)
        with open(os.path.join(HISTO, "trafic.json"), "w") as f:
            json.dump(trafic, f)
        mois = jour[:7]
        res["trafic"] = {"jour": trafic.get(jour, [0, 0]),
                         "mois": [sum(v[0] for k, v in trafic.items() if k.startswith(mois)),
                                  sum(v[1] for k, v in trafic.items() if k.startswith(mois))]}
    except Exception:
        pass
    # mises à jour en attente (relu une fois par heure : apt est lent)
    maj = lire_json(os.path.join(HISTO, "maj.json"), {}) or {}
    auto = passage_auto_maj()
    dernier = auto["dernier"] + 600  # 10 min laissées à l'installation du matin, puis on relit sans attendre l'heure
    if maintenant - maj.get("t", 0) > 3600 or maj.get("t", 0) < dernier <= maintenant:
        try:
            r = subprocess.run(["apt", "list", "--upgradable"], capture_output=True, text=True, timeout=60, check=True)
            lignes = [l for l in r.stdout.splitlines() if "/" in l]
            secu = [" ".join(l.split()[:2]) for l in lignes if "-security" in l]
            vus = maj.get("vus") or {}
            maj = {"t": maintenant, "total": len(lignes), "securite": len(secu), "vus": {p: vus.get(p, maintenant) for p in secu}}
            with open(os.path.join(HISTO, "maj.json"), "w") as f:
                json.dump(maj, f)
        except Exception:
            pass
    res["maj"] = {k: v for k, v in maj.items() if k != "vus"} | etat_maj(maj, auto, maintenant)
    res["redemarrage"] = os.path.exists("/var/run/reboot-required")
    # services en échec (tout le serveur)
    r = subprocess.run(["systemctl", "--failed", "--plain", "--no-legend"], capture_output=True, text=True, timeout=15)
    res["echecs"] = [l.split()[0] for l in r.stdout.splitlines() if l.strip()]
    # les services du Cockpit Kit : état et mémoire
    etats, memoire = etat_services(SERVICES), memoire_unites([s for s in SERVICES if not s.endswith(".timer")])
    res["services"] = [{"nom": s, "etat": etats.get(s) or "absent", "ok": etats.get(s) == "active",
                        "memoire": memoire.get(s if s.endswith((".service", ".timer")) else s + ".service")} for s in SERVICES]
    # conteneurs Docker (seulement si Docker est installé) ; une tâche ponctuelle terminée sans erreur n'est pas « arrêtée »
    docker = etat_docker()
    if docker:
        ponctuels = [n for n, d in docker.items() if d.get("etat") == "exited" and str(d.get("statut", "")).startswith("Exited (0)")]
        services = {n: d for n, d in docker.items() if n not in ponctuels}
        res["conteneurs"] = {"total": len(services), "en_marche": sum(1 for d in services.values() if d.get("etat") == "running"),
                             "ponctuels": ponctuels, "arretes": []}
    # vitesse Internet (vitesse.py, toutes les 6 h ou bouton de la page Serveur)
    try:
        with open(os.path.join(HISTO, "vitesse.jsonl")) as f:
            mesures = [json.loads(l) for l in f if l.strip()]
    except Exception:
        mesures = []
    res["vitesse"] = mesures[-28:]
    # sauvegarde chiffrée (option : sauvegarde/activer.sh) ; état écrit par sauvegarde/sauvegarder.sh
    sv = lire_json(os.path.join(kitconf.DATA, "sauvegarde", "etat.json"), {}) or {}
    res["sauvegarde_option"] = {"active": os.path.isfile("/etc/cockpit/sauvegarde.env"), "le": sv.get("reussie"),
                                "taille": sv.get("taille"), "essai": sv.get("t"),
                                "erreur": None if sv.get("ok", True) else (sv.get("message") or "échec")[-200:]}
    # disque : à ce rythme, plein dans combien de jours. Rythme = médiane des variations jour par jour sur 7 jours (une seule journée
    # ne fait pas la tendance) ; les journées avec un saut de plus de 8 Go en une heure (grand ménage, gros fichier) sont écartées.
    try:
        with open(os.path.join(HISTO, "machine.jsonl")) as f:
            pts = [json.loads(l) for l in f if l.strip()]
        d0 = shutil.disk_usage("/")
        pts = [(p["t"], p["disque"] / 100 * d0.total / 1e9) for p in pts if p.get("disque") is not None and p["t"] >= maintenant - SEMAINE]
        jour_de = lambda t: time.strftime("%Y-%m-%d", time.localtime(t))
        ecartes = {jour_de(t2) for (t1, g1), (t2, g2) in zip(pts, pts[1:]) if abs(g2 - g1) > 8 and t2 - t1 <= 3600}
        par_jour = {jour_de(t): go for t, go in pts}  # dernière mesure de chaque jour
        cles = sorted(par_jour)
        deltas = sorted(par_jour[y] - par_jour[x] for x, y in zip(cles, cles[1:]) if y not in ecartes)
        if len(deltas) >= 3:
            rythme = deltas[len(deltas) // 2]  # Go par jour
            res["disque_rythme_go_jour"] = round(rythme, 2)
            res["disque_plein_jours"] = round(d0.free / 1e9 / rythme) if rythme > 0.05 else None
    except Exception:
        pass
    return res



def main():
    os.makedirs(kitconf.DATA, exist_ok=True)
    data = {"genere": time.time(), "machine": {**lire_machine(), **lire_systeme()}}
    tmp = SORTIE + ".tmp"
    with open(tmp, "w", encoding="utf-8") as f:
        json.dump(data, f, ensure_ascii=False)
    os.replace(tmp, SORTIE)
    try:
        import claude_cockpit
        claude_cockpit.menage_partages()
    except Exception:
        pass


if __name__ == "__main__":
    main()
