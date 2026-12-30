#!/usr/bin/env python3
"""Met à jour un Cockpit déjà installé, sans perdre ce qui a été ajouté ou modifié sur ce serveur.
  python3 mettre-a-jour.py              prépare, sauvegarde, installe, vérifie
  python3 mettre-a-jour.py --voir       dit ce qui serait gardé ou mélangé, ne change rien
  python3 mettre-a-jour.py --revenir    remet la version d'avant (dernière sauvegarde)
  --neuf <fichier>=<début du sha256>    prend la nouvelle version entière de ce fichier, seulement si celui d'ici a bien cette empreinte
  --aussi <dossier>                     à ajouter à la sauvegarde complète (ex. le dossier d'un projet), répétable
  --forfait pro|max                     ton abonnement Claude (sinon : réglage gardé, « pro » la première fois)
Conversations, comptes, clés, dictionnaire et CLAUDE.md ne sont jamais réécrits. Une page modifiée ici ET dans la nouvelle version est
mélangée toute seule ; si c'est impossible, rien n'est installé et le script dit quels fichiers régler (code 2)."""
import glob, hashlib, os, re, shutil, sqlite3, subprocess, sys, tarfile, tempfile, time
KIT = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.join(KIT, "cockpit"))
sys.dont_write_bytecode = True
import kitconf  # noqa: E402

V1 = "264f855"  # version installée quand rien ne le dit (la première publiée)
MODULES = ("cockpit", "claude", "jetons", "dictee", "raccourcis")
HOME, DATA, ESPACE = kitconf.HOME, kitconf.DATA, kitconf.ESPACE
VERSION = os.path.join(HOME, "version-kit")
SAUVES = os.path.join(DATA, "sauvegardes-maj")
RESOLU = os.path.join(DATA, "fusion-a-regler")
UNITES = "/etc/systemd/system"
SERVICES = ("cockpit-web", "jetons-web", "dictee")


def git(*a):
    return subprocess.run(["git", "-C", KIT, *a], capture_output=True)


def fichiers(racine):
    """Les fichiers des modules (chemins relatifs), sans les restes de Python, les sauvegardes ni l'outil téléchargé des raccourcis."""
    for m in MODULES:
        for d, sous, noms in os.walk(os.path.join(racine, m)):
            sous[:] = [s for s in sous if s not in ("__pycache__", "node_modules", ".git")]
            rel = os.path.relpath(d, racine)
            if rel.startswith("raccourcis/bin"):
                continue
            for n in noms + [s for s in sous if os.path.islink(os.path.join(d, s))]:
                if not n.endswith(".pyc"):
                    yield os.path.join(rel, n)


def octets(p):
    try:
        with open(p, "rb") as f:
            return f.read()
    except OSError:
        return None


def preparer(tmp, base, neufs):
    """Un kit prêt à installer = nouvelle version + ce qui a été changé ici. Rend (dossier, ajoutés, mélangés, conflits)."""
    neuf, anc = os.path.join(tmp, "kit"), os.path.join(tmp, "base")
    shutil.copytree(KIT, neuf, ignore=shutil.ignore_patterns(".git", "__pycache__", "bin.tmp"))
    os.mkdir(anc)
    r = git("archive", base)
    if r.returncode:
        sys.exit(f"Version de départ {base} introuvable : lance « git fetch --unshallow » dans {KIT} puis recommence.")
    subprocess.run(["tar", "x", "-C", anc], input=r.stdout, check=True)
    ajoutes, melanges, conflits, remplaces = [], [], [], []
    for f in fichiers(HOME):
        ici, av, ap = (os.path.join(d, f) for d in (HOME, anc, neuf))
        if os.path.islink(ici):  # un lien posé ici reste un lien
            if not os.path.lexists(ap):
                os.makedirs(os.path.dirname(ap), exist_ok=True)
                os.symlink(os.readlink(ici), ap)
                ajoutes.append(f)
            continue
        a, b, c = octets(ici), octets(av), octets(ap)
        if a == b or a == c or a is None:
            continue
        if f in neufs and c is not None:
            if not hashlib.sha256(a).hexdigest().startswith(neufs[f]):
                sys.exit(f"{f} a changé depuis qu'il a été regardé : rien n'est installé.")
            remplaces.append(f)
            continue
        if c is None:  # ajouté ici, ou retiré de la nouvelle version mais modifié ici : gardé
            os.makedirs(os.path.dirname(ap), exist_ok=True)
            shutil.copy2(ici, ap)
            ajoutes.append(f)
            continue
        if b == c:  # la nouvelle version n'y touche pas (un logo remplacé ici, par exemple) : la version de ce serveur reste
            shutil.copyfile(ici, ap)
            melanges.append(f)
            continue
        regle = os.path.join(RESOLU, f)  # conflit déjà réglé à la main
        if os.path.exists(regle):
            txt = octets(regle)
            if b"<<<<<<< " in txt or b">>>>>>> " in txt:
                conflits.append(f)
            else:
                shutil.copyfile(regle, ap)
                melanges.append(f)
            continue
        r = subprocess.run(["git", "merge-file", "-p", "--diff3", "-L", "ICI", "-L", "AVANT", "-L", "NOUVEAU", ici,
                            av if b is not None else os.devnull, ap], capture_output=True)
        if r.returncode == 0:
            with open(ap, "wb") as g:
                g.write(r.stdout)
            melanges.append(f)
        else:
            os.makedirs(os.path.dirname(regle), exist_ok=True)
            with open(regle, "wb") as g:
                g.write(r.stdout if r.returncode < 128 else a)
            conflits.append(f)
    for m in ("cockpit", "jetons", "dictee"):  # services réglés directement dans systemd : même traitement
        d = os.path.join(neuf, m, "systemd")
        for n in sorted(os.listdir(d)):
            rel = f"{m}/systemd/{n}"
            a, b = octets(os.path.join(UNITES, n)), octets(os.path.join(anc, rel))
            if m == "jetons" and a:  # l'installateur y remplace le chemin du code
                a = a.replace(f"{HOME}/jetons".encode(), b"/opt/cockpit/jetons")
            if a is None or b is None or a == b or a == octets(os.path.join(d, n)):
                continue
            ici = os.path.join(tmp, n)
            with open(ici, "wb") as g:
                g.write(a)
            regle = os.path.join(RESOLU, rel)
            if os.path.exists(regle) and b"<<<<<<< " not in octets(regle):
                shutil.copyfile(regle, os.path.join(d, n))
                melanges.append(rel)
                continue
            r = subprocess.run(["git", "merge-file", "-p", "--diff3", "-L", "ICI", "-L", "AVANT", "-L", "NOUVEAU", ici,
                                os.path.join(anc, rel), os.path.join(d, n)], capture_output=True)
            if r.returncode == 0:
                with open(os.path.join(d, n), "wb") as g:
                    g.write(r.stdout)
                melanges.append(rel)
            else:
                os.makedirs(os.path.dirname(regle), exist_ok=True)
                with open(regle, "wb") as g:
                    g.write(r.stdout)
                conflits.append(rel)
    return neuf, ajoutes, melanges, conflits, remplaces


def verifier_code(neuf, liste):
    """Un mélange qui ne se lit plus n'est jamais installé."""
    rates = []
    for f in liste:
        p = os.path.join(neuf, f)
        if f.endswith(".py"):
            r = subprocess.run([sys.executable, "-c", "import ast,sys; ast.parse(open(sys.argv[1]).read())", p], capture_output=True)
        elif f.endswith(".js") and shutil.which("node"):
            r = subprocess.run(["node", "--check", p], capture_output=True)
        else:
            continue
        if r.returncode:
            rates.append(f)
    return rates


def sauvegarder(aussi=()):
    d = os.path.join(SAUVES, time.strftime("%Y%m%d-%H%M%S"))
    os.makedirs(d, mode=0o700)
    with tarfile.open(os.path.join(d, "avant.tgz"), "w:gz", compresslevel=3) as t:
        t.add(HOME, HOME.lstrip("/"), filter=lambda x: None if x.name.split("/")[-1] in (".venv", "__pycache__") else x)
        t.add("/etc/cockpit", "etc/cockpit")
        for n in sorted(os.listdir(UNITES)):
            if n.startswith(("cockpit-", "jetons-", "dictee")) and n.endswith((".service", ".timer")):
                t.add(os.path.join(UNITES, n), f"{UNITES[1:]}/{n}")
        md = os.path.join(ESPACE, "CLAUDE.md")
        if os.path.exists(md):
            t.add(md, md.lstrip("/"))
    os.chmod(os.path.join(d, "avant.tgz"), 0o600)
    # copie entière en plus : données du Cockpit, dossier de travail et dossiers demandés (jamais remise toute seule par --revenir)
    lourds = {SAUVES, os.path.join(DATA, "dictee", "parakeet")}
    with tarfile.open(os.path.join(d, "tout.tgz"), "w:gz", compresslevel=3) as t:
        for x in dict.fromkeys([DATA, ESPACE, *aussi]):
            if os.path.exists(x):
                t.add(x, x.lstrip("/"), filter=lambda i: None if "/" + i.name in lourds or i.name.split("/")[-1] == "node_modules" else i)
    os.chmod(os.path.join(d, "tout.tgz"), 0o600)
    # les bases en cours d'usage : une copie faite par SQLite lui-même, donc toujours lisible
    for x in dict.fromkeys([DATA, *aussi]):
        for p in glob.glob(os.path.join(x, "**", "*"), recursive=True):
            if p.startswith(SAUVES) or not p.endswith((".db", ".sqlite", ".sqlite3")) or not os.path.isfile(p):
                continue
            dest = os.path.join(d, "bases", p.lstrip("/"))
            os.makedirs(os.path.dirname(dest), mode=0o700, exist_ok=True)
            de, vers = sqlite3.connect(f"file:{p}?mode=ro", uri=True, timeout=20), sqlite3.connect(dest)
            de.backup(vers)
            ok = vers.execute("pragma quick_check").fetchone()[0]
            de.close(), vers.close()
            os.chmod(dest, 0o600)
            if ok != "ok":
                sys.exit(f"La base {p} ne se copie pas proprement : rien n'est installé.")
    for n in ("avant.tgz", "tout.tgz"):  # une sauvegarde qui ne se relit pas arrête tout
        if subprocess.run(["tar", "tzf", os.path.join(d, n)], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL).returncode:
            sys.exit(f"La sauvegarde {n} ne se relit pas : rien n'est installé.")
    return d


def port_dictee():
    """Le service, installé à part sur ce serveur, qui occupe déjà le port du moteur de dictée (sinon le nouveau ne démarre pas)."""
    r = subprocess.run(["ss", "-ltnpH", f"sport = :{kitconf.get('PORT_DICTEE_LOCAL', '9152')}"], capture_output=True, text=True).stdout
    m = re.search(r"pid=(\d+)", r)
    if not m:
        return ""
    u = re.search(r"/([\w@.-]+\.service)", (octets(f"/proc/{m.group(1)}/cgroup") or b"").decode())
    return u.group(1) if u and u.group(1) != "dictee-local.service" else ""


def revenir():
    tous = sorted(d for d in os.listdir(SAUVES)) if os.path.isdir(SAUVES) else []
    if not tous:
        sys.exit("Aucune sauvegarde : rien à remettre.")
    arch = os.path.join(SAUVES, tous[-1], "avant.tgz")
    with tarfile.open(arch) as t:
        noms = t.getnames()
        hors = HOME.lstrip("/")
        # l'ancien code est mis de côté, pas effacé : une page ajoutée depuis la mise à jour s'y retrouve
        cote = os.path.join(SAUVES, tous[-1], "remplace-" + time.strftime("%H%M%S"))
        os.makedirs(cote, mode=0o700)
        for m in MODULES:
            if any(n.startswith(f"{hors}/{m}") for n in noms) and os.path.exists(os.path.join(HOME, m)):
                shutil.move(os.path.join(HOME, m), os.path.join(cote, m))
        avait_version = f"{hors}/version-kit" in noms
        t.extractall("/", filter="fully_trusted")
    if not avait_version and os.path.exists(VERSION):
        os.remove(VERSION)
    if f"{UNITES[1:]}/dictee-local.service" not in noms:  # le moteur de dictée n'existait pas avant
        subprocess.run(["systemctl", "disable", "--now", "dictee-local"], capture_output=True)
    subprocess.run(["systemctl", "daemon-reload"])
    autre = (octets(os.path.join(SAUVES, tous[-1], "service-arrete")) or b"").decode()
    if autre:
        subprocess.run(["systemctl", "enable", "--now", autre], capture_output=True)
    subprocess.run(["systemctl", "restart", *SERVICES])
    print(f"Version d'avant remise ({tous[-1]}). Ce qui était en place est gardé dans {cote}.")


def main():
    a = sys.argv[1:]
    if "-h" in a or "--help" in a:
        return print(__doc__)
    if os.geteuid():
        sys.exit("À lancer en root.")
    if "--revenir" in a:
        return revenir()
    if not os.path.isdir(os.path.join(HOME, "cockpit")):
        sys.exit("Aucun Cockpit installé ici : lance plutôt ./install.sh")
    base = (octets(VERSION) or V1.encode()).decode().strip()
    cible = git("rev-parse", "HEAD").stdout.decode().strip()
    with tempfile.TemporaryDirectory(prefix="cockpit-maj-") as tmp:
        neufs = dict(a[i + 1].split("=", 1) for i, x in enumerate(a[:-1]) if x == "--neuf")
        if any(len(e) < 12 for e in neufs.values()):
            sys.exit("--neuf <fichier>=<au moins 12 caractères de son sha256>")
        neuf, ajoutes, melanges, conflits, remplaces = preparer(tmp, base, neufs)
        conflits += [f for f in verifier_code(neuf, melanges) if f not in conflits]
        for titre, l in (("Ajouté ici, gardé", ajoutes), ("Modifié ici, mélangé avec la nouvelle version", melanges), ("Remplacé par la nouvelle version (l'ancien est dans la sauvegarde)", remplaces), ("À régler à la main", conflits)):
            if l:
                print(f"{titre} :\n  " + "\n  ".join(l))
        if not (ajoutes or melanges or conflits):
            print("Rien n'a été modifié sur ce serveur : mise à jour simple.")
        if conflits:
            print(f"\nRien n'est installé. Pour chaque fichier ci-dessus, ouvre {RESOLU}/<fichier> : garde les ajouts de ce serveur (ICI) "
                  "et la nouvelle version (NOUVEAU), retire les lignes <<<<<<<, |||||||, ======= et >>>>>>>, puis relance cette commande.")
            sys.exit(2)
        if "--voir" in a:
            return
        aussi = [a[i + 1] for i, x in enumerate(a[:-1]) if x == "--aussi"]
        absents = [x for x in aussi if not os.path.exists(x)]
        if absents:
            sys.exit("Dossier à sauvegarder introuvable : " + ", ".join(absents))
        d = sauvegarder(aussi)
        print(f"Sauvegarde : {d}", flush=True)
        autre = port_dictee()
        if autre:  # arrêté, pas effacé ; --revenir le relance
            with open(os.path.join(d, "service-arrete"), "w") as f:
                f.write(autre)
            subprocess.run(["systemctl", "disable", "--now", autre], capture_output=True)
            print(f"{autre} occupait la place du moteur de dictée : arrêté, ses fichiers restent.", flush=True)
        args = ["bash", os.path.join(neuf, "install.sh")]
        if "--forfait" in a:
            args += ["--forfait", a[a.index("--forfait") + 1]]
        r = subprocess.run(args)
        casse = r.returncode
        for _ in range(20):  # les pages doivent répondre, sinon retour automatique
            casse = casse or 0
            ko = [p for p in (f"http://127.0.0.1:{kitconf.PORT_COCKPIT}/version", f"http://127.0.0.1:{kitconf.PORT_COCKPIT}/claude/etat")
                  if subprocess.run(["curl", "-fsS", "-m", "10", "-o", "/dev/null", p], capture_output=True).returncode]
            if not ko or casse:
                break
            time.sleep(1)
        if casse or ko:
            print("La nouvelle version ne démarre pas : je remets celle d'avant.")
            revenir()
            sys.exit(1)
        with open(VERSION, "w") as f:
            f.write(cible + "\n")
        if os.path.isdir(RESOLU):
            shutil.move(RESOLU, os.path.join(d, "fusion-reglee"))
    print(f"\nMise à jour faite. Revenir en arrière : python3 {KIT}/mettre-a-jour.py --revenir")


if __name__ == "__main__":
    main()
