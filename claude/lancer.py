#!/usr/bin/python3
"""Un tour de Claude Code pour l'écran « Claude » du Cockpit, avec la rotation des comptes (claude/bin/claude).

Installé en $COCKPIT_HOME/claude/lancer.py. Lancé par claude_cockpit.py dans sa propre unité systemd
(systemd-run), pour survivre à un redémarrage du Cockpit : python3 lancer.py <conv>

Lit    $COCKPIT_DATA/convs/<conv>/demande.json  {texte, autoriser: [outils permis pour ce message seulement]}
Écrit  convs/<conv>/evenements.jsonl  ce que le Cockpit affiche, une ligne par événement simplifié ;
       convs/<conv>/brut.jsonl        la sortie complète de `claude -p --output-format stream-json`, sans les images
                                      (un repère les remplace, l'original est dans sessions/) ;
       convs/<conv>/meta.json         titre, session, statut, compte.

Rotation : l'enveloppe claude/bin/claude choisit le compte à l'appel. Si le compte bloque (quota, connexion),
elle le met de côté 10 min et on refait l'appel sur le suivant.
Les conversations de tous les comptes sont rangées au même endroit (sessions/), pour garder le fil d'un compte à l'autre.
"""
import base64
import contextlib
import fcntl
import hashlib
import json
import os
import re
import subprocess
import sys
import threading
import time

CODE = os.path.dirname(os.path.abspath(__file__))  # …/claude
sys.path.insert(0, os.path.join(os.path.dirname(CODE), "cockpit"))
import kitconf  # noqa: E402

ICI = kitconf.DATA
RE_AVIS_LIMITE = re.compile(r"(you've |you have )?hit your (session |weekly |daily )?limit\b.{0,80}$|(claude )?usage limit reached.{0,80}$|api error: (5\d\d|529|429)\b.{0,200}$", re.I | re.S)
RE_LIMITE_AGENT = re.compile(r"hit your (session |weekly )?limit|usage limit|rate_limit", re.I)  # agent de fond coupé (04/11)
ESPACE = kitconf.ESPACE  # dossier de travail de Claude (avec son CLAUDE.md)
SESSIONS = os.path.join(ICI, "sessions")
ENVELOPPE = os.path.join(CODE, "bin", "claude")
JOURNAL_COMPTES = os.path.join(ICI, "comptes", "journal.jsonl")
MCP = os.path.join(CODE, "mcp.json")  # vide (--strict-mcp-config : aucun outil MCP chargé à chaque tour)
REGLAGES = os.path.join(ICI, "reglages-francais.json")  # écrit au premier tour (chemin du hook selon l'installation)
PRENOM = kitconf.PRENOM or "la personne"
ECONOME = kitconf.ECONOME  # petit abonnement : Sonnet par défaut, contexte résumé plus tôt, pas d'assistants en parallèle
# taille à laquelle Claude Code résume lui-même la conversation : plus elle est grande, plus chaque message relit et use de quota
FENETRE_RESUME = 200000 if ECONOME else 1000000


def reglages():
    """Les hooks (toujours en français, alertes de contexte et de durée), avec le bon chemin de cette installation."""
    modele = lire(os.path.join(CODE, "reglages-francais.json"), {})
    txt = json.dumps(modele).replace("__CODE__", CODE)
    try:
        if not os.path.exists(REGLAGES) or open(REGLAGES).read() != txt:
            with open(f"{REGLAGES}.{os.getpid()}", "w") as f:
                f.write(txt)
            os.replace(f"{REGLAGES}.{os.getpid()}", REGLAGES)
    except OSError:
        pass
    return REGLAGES


def a_part(script, conv, delai=None):
    """Lance un petit script (choix.py, titrer.py, claude_cockpit.py suivant) dans sa propre unité systemd, avec les réglages du kit."""
    args = ["systemd-run", "--quiet", "--collect", "--no-block", "-p", "CPUWeight=20", "--setenv=HOME=/root",
            "--setenv=PATH=" + kitconf.PATH_ROBOTS] + [f"--setenv={k}={v}" for k, v in kitconf.env_tour().items()]
    if delai:
        args.append(f"--on-active={delai}")
    subprocess.Popen(args + ["/usr/bin/python3", script] + conv,
                     stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL, start_new_session=True)


def est_erreur(v):
    """is_error arrive parfois en texte (« False » dans les résultats des agents) : bool("False") vaudrait vrai."""
    return v is True or str(v).lower() == "true"


def modele_complet(m):
    """« fable », « opus »… → le modèle le plus récent de la famille, d'après $COCKPIT_DATA/modeles.json s'il existe.
    Sans la liste : le nom tel quel (Claude Code choisit)."""
    try:
        with open(os.path.join(kitconf.DATA, "modeles.json")) as f:
            return next((p["id"] for p in json.load(f)["principaux"] if p["alias"] == m), m)
    except Exception:
        return m

# permis sans demander : lire, chercher, modifier des fichiers, le web, les commandes qui ne changent rien.
# En mode « manuel » (dontAsk), tout le reste est refusé. « Accepter les modifications » (acceptEdits) laisse passer
# touch, mv, rm… sur tout le disque (--add-dir /) : c'est un choix explicite dans le Cockpit, jamais le défaut.
AUTORISES = [
    "Read", "Glob", "Grep", "Edit", "Write", "NotebookEdit", "TodoWrite", "WebFetch", "WebSearch", "Agent", "Task", "Skill",
    "Bash(ls:*)", "Bash(cat:*)", "Bash(head:*)", "Bash(tail:*)", "Bash(grep:*)", "Bash(rg:*)", "Bash(find:*)", "Bash(wc:*)",
    "Bash(du:*)", "Bash(df:*)", "Bash(free:*)", "Bash(ps:*)", "Bash(uptime)", "Bash(date)", "Bash(stat:*)", "Bash(file:*)",
    "Bash(systemctl status:*)", "Bash(systemctl list-units:*)", "Bash(systemctl list-timers:*)", "Bash(journalctl:*)",
    "Bash(git status:*)", "Bash(git diff:*)", "Bash(git log:*)", "Bash(git show:*)", "Bash(python3 -m json.tool:*)",
]
CONSIGNE = (f"Tu es lancé depuis l'écran « Claude » du Cockpit de {PRENOM}, souvent sur son téléphone. Réponds en français simple, "
            "sans jargon, et court. "
            # garde-fou en plus : hook_francais.py (Stop) renvoie réécrire une réponse partie en anglais
            f"Tout ce que tu écris à {PRENOM} est en français, du premier au dernier mot, y compris les petites phrases pendant le "
            "travail (jamais « Now… », « Done », « Let me… »), même quand les fichiers ou les pages lus sont en anglais. "
            f"{PRENOM} voit tes messages et une ligne par action. Quand un outil t'est refusé, dis en une "
            f"phrase ce que tu voulais faire et pourquoi : {PRENOM} peut toucher « Autoriser » pour te le permettre sur ce message. "
            "Une clé ou un mot de passe peut être montré dans la conversation s'il le demande, jamais écrit dans un fichier publié. "
            # lancer.py repère cette ligne : la conversation passe en « À toi »
            f"Dès que ton message attend quelque chose de {PRENOM} (une réponse, une confirmation, un choix, une action : "
            "ouvrir un lien, scanner, valider…), termine-le par une ligne qui commence par « 👉 À toi : » suivie de ce qu'il doit "
            "faire ou dire : le Cockpit met alors la conversation en « À toi » jusqu'à sa réponse. "
            # le Cockpit fait des boutons avec ce bloc, et le cache du texte
            "Juste après cette ligne « 👉 À toi », ajoute un bloc ```choix avec 2 à 4 réponses qu'il pourrait toucher, une par ligne, "
            "courtes (6 mots au plus), écrites comme s'il les disait lui-même et adaptées à ta question (ex. « Oui, on teste », "
            "« Non, trop risqué », « Explique-moi d'abord ») ; jamais de réponse vague comme « Go » ou « Ok ». "
            # le Cockpit affiche « fini vers HH:MM » avec cette ligne
            "Pour un travail de plus de quelques minutes, commence ta première réponse par une ligne seule "
            "« ⏱️ ≈ <durée> · c'est fini quand <critère vérifiable> » : le Cockpit en tire l'heure de fin prévue. "
            # la barre d'avancement du Cockpit se remplit avec cette liste (lancer.py la suit)
            "Dès qu'un travail demande plus de 3 actions, commence par faire ta liste d'étapes avec l'outil TaskCreate (une tâche par "
            "étape, 3 à 8, titres courts en français), puis tiens-la à jour avec TaskUpdate (in_progress quand tu commences une étape, "
            "completed quand elle est finie et vérifiée) : c'est la barre d'avancement du Cockpit. "
            # une fois la réponse finie, Claude ne reparle plus jusqu'au retour de l'assistant
            "Quand tu confies une tâche à un assistant (outil Agent) et que tu as besoin de son résultat, ne termine jamais ta réponse "
            "avant de l'avoir reçu. Le plus simple : lance-le sans arrière-plan ; pendant qu'il travaille, le Cockpit écrit tout seul "
            "un point toutes les 3 minutes."
            + (f" Le quota de l'abonnement est petit : pas d'assistants en parallèle sauf si {PRENOM} le demande, et lis seulement les "
               "parties utiles des fichiers." if ECONOME else ""))

# modes du Cockpit → --permission-mode de Claude Code (« ignorer » : refusé en root sans IS_SANDBOX=1)
MODES = {"auto": "auto", "manuel": "dontAsk", "modifs": "acceptEdits", "plan": "plan", "ignorer": "bypassPermissions"}
REPRISE_QUOTA = ("Reprise automatique : la limite d'utilisation du compte Claude a été atteinte au milieu de ta réponse, tu peux "
                 "maintenant continuer. Reprends exactement là où tu t'es arrêté : relis d'abord l'état réel des "
                 "fichiers, relance avec SendMessage les équipes coupées s'il y en a, termine le travail demandé, puis fais le point.")
PANNE = [
    (re.compile(r"authentication_error|oauth|token has (expired|been revoked)|could not be refreshed|failed to authenticate|"
                r"invalid bearer|run /login|\"api_error_status\":\s*(401|403)", re.I), "connexion"),
    (re.compile(r"rate_limit_error|usage limit|hit your (session |weekly |daily )?limit|limit reached|out of extra usage|\"api_error_status\":\s*429|"
                r"status code 429|api error: 429", re.I), "quota"),
    # 04/11 : surcharge ou panne passagère du service
    (re.compile(r"overloaded_error|\"api_error_status\":\s*5\d\d|api error: 5\d\d|internal server error|econnreset|socket hang up|"
                r"fetch failed|request timed out|connection error|network error", re.I), "passagere"),
]


def compte_unique():
    return len(lire(kitconf.COMPTES, {}).get("comptes") or []) <= 1


def connexion_morte(nom):
    """Connexion normale coupée par Anthropic (~30 jours) : l'enveloppe part alors directement en longue durée, sans connecteurs."""
    try:
        for c in json.load(open(kitconf.COMPTES)).get("comptes", []):
            if c.get("nom") == nom:
                o = json.load(open(os.path.join(c["dossier"], ".credentials.json"))).get("claudeAiOauth") or {}
                return not o.get("refreshToken")
    except (OSError, ValueError, KeyError):
        pass
    return False


def lire(chemin, defaut):
    try:
        with open(chemin, encoding="utf-8") as f:
            return json.load(f)
    except Exception:
        return defaut


def ecrire(chemin, obj):
    tmp = chemin + ".tmp"
    with open(tmp, "w", encoding="utf-8") as f:
        json.dump(obj, f, ensure_ascii=False, indent=1)
    os.replace(tmp, chemin)


def court(s, n=220):
    s = " ".join(str(s).split())
    return s if len(s) <= n else s[:n - 1] + "…"


def resume_outil(nom, e):
    """Ce que fait un appel d'outil, en une ligne (le Cockpit ajoute le verbe)."""
    e = e or {}
    for cle in ("command", "file_path", "notebook_path", "url", "query", "pattern", "description", "skill", "prompt"):
        if e.get(cle):
            return court(e[cle])
    return court(json.dumps(e, ensure_ascii=False), 160)


def nom_court(chemin, n=28):
    """Juste le nom du fichier (jamais le chemin complet), raccourci."""
    nom = os.path.basename(str(chemin).rstrip("/")) or "un fichier"
    return nom if len(nom) <= n else nom[:n - 1] + "…"


BASH_DEBUT = [  # selon la première vraie commande de la ligne (après cd, variables, sauvegardes…) : la première qui correspond gagne
    (r"(node|python3?)\b.*(playwright|screenshot|\.mjs\b)", "prend une capture"),
    (r"systemctl\s+(restart|start|stop|reload)\b", "redémarre un service"),
    (r"(systemctl|journalctl)\b", "vérifie un service"),
    (r"cp\b.*sauvegardes", "fait une sauvegarde"),
    (r"(sed\s+-i|perl\s+-pi|tee|patch)\b", "modifie un fichier"),
    (r"(grep|rg|egrep|find|locate|fd)\b", "cherche dans le code"),
    (r"(cat|head|tail|less|sed|awk|jq|wc|diff|file|stat|du|df|tree)\b", "lit un fichier"),
    (r"ls\b", "regarde un dossier"),
    (r"(curl|wget|openssl|ping|dig|nc)\b", "vérifie une page"),
    (r"git\b", "range les versions"),
    (r"(pip3?|npm|npx|apt(-get)?|uv)\s+(install|i|add)\b", "installe un outil"),
    (r"(python3?|node|bash|sh|deno|bun)\b", "lance un script"),
    (r"(cp|mv|mkdir|rm|ln|touch|chmod|chown|tar|zip|unzip)\b", "range des fichiers"),
    (r"(ps|top|free|uptime|ss|lsof|kill|pkill)\b", "vérifie le serveur"),
    (r"sleep\b", "attend un peu"),
]
OUTIL_ACTIONS = {
    "Grep": "cherche dans le code", "Glob": "cherche des fichiers", "WebFetch": "lit une page web", "WebSearch": "cherche sur le web",
    "TodoWrite": "organise son travail", "Agent": "confie une tâche à un assistant", "Task": "confie une tâche à un assistant",
    "Skill": "suit une méthode", "ToolSearch": "prépare ses outils", "Monitor": "attend la fin d'une tâche", "BashOutput": "attend la fin d'une tâche",
    "TaskOutput": "attend la fin d'une tâche", "KillShell": "arrête une tâche", "TaskStop": "arrête une tâche", "AskUserQuestion": "te pose une question",
    "ExitPlanMode": "termine son plan", "TaskCreate": "organise son travail", "TaskUpdate": "organise son travail", "TaskList": "organise son travail", "EnterPlanMode": "prépare un plan", "SendMessage": "écrit à un assistant",
}


def action_humaine(nom, e):
    """Ce que fait Claude, en mots simples (ligne d'avancement de la liste) :
    jamais de commande, d'adresse ni de chemin complet ; un nom de fichier court au plus."""
    e, nom = e or {}, str(nom or "")
    if nom == "Read":
        f = e.get("file_path") or ""
        return "regarde une image" if re.search(r"\.(png|jpe?g|gif|webp|heic)$", f, re.I) else "lit " + nom_court(f) if f else "lit un fichier"
    if nom in ("Edit", "MultiEdit"):
        return "modifie " + nom_court(e.get("file_path")) if e.get("file_path") else "modifie un fichier"
    if nom == "Write":
        return "écrit " + nom_court(e.get("file_path")) if e.get("file_path") else "écrit un fichier"
    if nom == "NotebookEdit":
        return "modifie un carnet"
    if nom == "Bash":
        c = str(e.get("command") or "")
        for morceau in re.split(r"[;&|\n()]+", c):
            m = re.sub(r"^((do|then|else|if|sudo|nice|time|timeout\s+\d+\w?|env)\s+)+", "", morceau.strip())
            m = re.sub(r"^(\w+=('[^']*'|\"[^\"]*\"|\S*)\s*)+", "", m)  # X=valeur commande
            if not m or re.match(r"(cd|export|set|echo|printf|true|false|source|for|while|done|fi|esac|local|read|wait|date|\[|\.)(\s|$)", m):
                continue
            for motif, action in BASH_DEBUT:
                if re.match(motif, m):
                    return action
            break
        return "lance une commande"
    if nom in OUTIL_ACTIONS:
        return OUTIL_ACTIONS[nom]
    m = re.match(r"mcp__(.+?)__(.+)$", nom)
    if m:
        serveur, outil = m.group(1), m.group(2)
        if "screenshot" in outil or outil.startswith("capture_"):
            return "prend une capture"
        return "utilise " + serveur.replace("claude_ai_", "").replace("_", " ")
    return "travaille"


def duree_humaine(s):
    s = max(0, int(s))
    if s < 60:
        return "moins d'une minute"
    if s < 3600:
        return f"{s // 60} min"
    return f"{s // 3600} h {s % 3600 // 60:02d}"


def extrait(contenu):
    if isinstance(contenu, list):
        contenu = " ".join(x.get("text", "") if isinstance(x, dict) else str(x) for x in contenu)
    return court(contenu or "", 600)


def estimation(texte):
    """La ligne « ⏱️ ≈ 20 min · c'est fini quand … » que Claude écrit en commençant (CLAUDE.md)
    → {le, minutes, fin, critere}. Durées comprises : « 20 min », « 1 h », « 1 h 30 », « 2h30 », « 45 minutes », « 1,5 h »."""
    m = re.search(r"(?m)^[ \t*_>-]*⏱\ufe0f?\s*(?:≈|~|env\.?|environ)?\s*([^·\n]{1,40}?)\s*(?:·|-|—|\n|$)\s*(.*)", str(texte or ""))
    if not m:
        return None
    d = m.group(1).lower().replace(",", ".")
    h = re.search(r"(\d+(?:\.\d+)?)\s*h(?:eures?)?\s*(\d{1,2})?", d)
    mn = re.search(r"(\d+)\s*(?:min|mn|minutes?)\b", d)
    minutes = (float(h.group(1)) * 60 + (int(h.group(2)) if h.group(2) else 0)) if h else (int(mn.group(1)) if mn else 0)
    if not 0 < minutes <= 24 * 60:
        return None
    critere = re.sub(r"^c['’]est fini quand\s*", "", m.group(2).split("\n")[0].strip(), flags=re.I)[:200]
    maintenant = time.time()
    return {"le": maintenant, "minutes": round(minutes), "fin": maintenant + minutes * 60, "critere": critere}


@contextlib.contextmanager
def verrou_conv(dossier):
    """Le même verrou que claude_cockpit.verrou (fichier .verrou de la conversation)."""
    with open(os.path.join(dossier, ".verrou"), "a") as f:
        fcntl.flock(f, fcntl.LOCK_EX)
        try:
            yield
        finally:
            fcntl.flock(f, fcntl.LOCK_UN)


def lire_lignes(chemin):
    out = []
    try:
        with open(chemin, encoding="utf-8") as f:
            for l in f:
                try:
                    out.append(json.loads(l))
                except ValueError:
                    pass
    except OSError:
        pass
    return out


def mettre_en_file(dossier, d):
    file = lire(os.path.join(dossier, "file.json"), [])
    file.append(dict(d, fid=d.get("fid") or str(int(time.time() * 1000)), le=d.get("le") or time.time()))
    ecrire(os.path.join(dossier, "file.json"), file)


RE_CHOIX = re.compile(r"```[ \t]*choix[^\n]*\n([\s\S]*?)(?:```|$)", re.I)


def pose_question(texte):
    """La réponse de Claude attend-elle une réponse ? Une de ses 3 dernières lignes finit par « ? »."""
    if RE_CHOIX.search(str(texte or "")):
        return True  # un bloc ```choix = des réponses proposées
    lignes = [l.strip(" \t*_»)`") for l in str(texte or "").strip()[-800:].splitlines() if l.strip(" \t*_»)`")]
    # ou une ligne « 👉 À toi : … » (une action attendue, sans point d'interrogation)
    demande = re.compile(r"\b(dis-moi|confirme[- ]moi|confirme si|préviens-moi|réponds|à toi de|c'était toi|est-ce toi)\b", re.I)
    return (any(l.endswith("?") for l in lignes[-3:]) or any(l.startswith("👉") or l.lower().startswith("à toi :") for l in lignes[-4:])
            or any(demande.search(l) for l in lignes[-3:]))


# un petit mot de fin (« ok merci » → « avec plaisir ») n'est pas une nouvelle réponse à lire
RE_CLOTURE = re.compile(r"\b(merci|laisse|laisser|oublie|plus tard|on verra|pas maintenant|c'est bon|c'est clair|parfait|je te (dis|dirai|dirais))\b", re.I)
RE_ORDRE = re.compile(r"\?|\b(peux-tu|tu peux|pourquoi|comment|combien|quand|quel|quelle|quels|quelles|est-ce|qu'est-ce|cherche|vérifie|regarde|envoie|fais|continue|(?<!ça )reprends?|corrige|montre|ajoute|dis-moi|explique)\b", re.I)
RE_A_LIRE = re.compile(r"https?://|```|\]\(|^\s*\||\berr(or|eur)|\béch(ec|ou)|\bimpossible|\brat[ée]|\bbloqu|\battention\b|\bn'ai pas (pu|réussi|trouvé)|\bn'a pas (pu|marché|fonctionné)|\bpas pu\b|\bproblème", re.I | re.M)


def sans_interet(demande, reponse, actions):
    """La réponse ne fait que clore l'échange : court message sans question ni ordre, courte réponse sans lien, alerte ni question.
    Sans mot de clôture (« merci », « laisse », « plus tard »…), il faut un message très court et une réponse sans action, ou
    minuscule. Dans le doute : False."""
    d, r = (" ".join(str(x or "").replace("’", "'").split()) for x in (demande, reponse))
    if not d or not r or len(d) > 80 or len(r) > 350 or "?" in r or pose_question(reponse):
        return False
    if RE_ORDRE.search(d) or RE_A_LIRE.search(str(reponse).replace("’", "'")):
        return False
    return bool(RE_CLOTURE.search(d)) or len(d) <= 45 and (not actions or len(r) <= 120)


def partager_sessions():
    """Chaque compte range ses conversations dans <dossier>/projects/<dossier de travail> : on fait pointer ce
    dossier vers sessions/ pour tous les comptes, sinon un changement de compte perdrait le fil."""
    os.makedirs(SESSIONS, exist_ok=True)
    nom = re.sub(r"[^A-Za-z0-9]", "-", ESPACE)
    comptes = lire(kitconf.COMPTES, {}).get("comptes") or [{"dossier": "/root/.claude"}]
    for c in comptes:
        projets = os.path.join(c["dossier"], "projects")
        lien = os.path.join(projets, nom)
        try:
            os.makedirs(projets, exist_ok=True)
            if not os.path.lexists(lien):
                os.symlink(SESSIONS, lien)
        except OSError:
            pass


def compte_de(conv, depuis):
    """Le compte choisi par l'enveloppe pour cet appel (elle note l'appelant : « python3 lancer.py <conv> »)."""
    try:
        with open(JOURNAL_COMPTES, encoding="utf-8") as f:
            lignes = f.readlines()[-60:]
        for l in reversed(lignes):
            d = json.loads(l)
            if d.get("t", 0) >= depuis - 2 and conv in d.get("appelant", ""):
                return d.get("compte")
    except Exception:
        pass
    return None


DEBUTS_IMAGE = ("iVBOR", "/9j/", "UklGR", "R0lGOD")  # png, jpeg, webp, gif en base64


def images_de(o):
    """Les images en base64 contenues dans un message de Claude Code : message…source.data et tool_use_result.file.base64."""
    if isinstance(o, dict):
        for k, v in o.items():
            if k in ("data", "base64") and isinstance(v, str):
                if len(v) > 2000 and v.startswith(DEBUTS_IMAGE):
                    yield v
            else:
                yield from images_de(v)
    elif isinstance(o, list):
        for v in o:
            yield from images_de(v)


def sans_images(ligne):
    """La ligne pour brut.jsonl, chaque image remplacée par un repère (une conversation qui lit des centaines d'images écrirait plus
    de 1 Go ici). L'image reste entière dans sessions/<session>.jsonl ; md5 = empreinte du texte base64, pour la retrouver. Le reste
    de la ligne ne change pas. Au moindre doute, la ligne part telle quelle."""
    if len(ligne) < 2000 or "base64" not in ligne:
        return ligne
    try:
        for v in set(images_de(json.loads(ligne))):
            ligne = ligne.replace(f'"{v}"', f'"[image retirée, {len(v)} caractères, md5 {hashlib.md5(v.encode()).hexdigest()}, voir sessions/]"')
    except (ValueError, RecursionError):
        pass
    return ligne


class Tour:
    def __init__(self, conv):
        self.conv = conv
        self.dossier = os.path.join(ICI, "convs", conv)
        self.meta = lire(os.path.join(self.dossier, "meta.json"), {})
        self.demande = lire(os.path.join(self.dossier, "demande.json"), {})
        self.evts = open(os.path.join(self.dossier, "evenements.jsonl"), "a", encoding="utf-8")
        self.brut = open(os.path.join(self.dossier, "brut.jsonl"), "a", encoding="utf-8")
        self.derniere_action = "réfléchit"
        self.debut = time.time()
        self.creations = {}
        self.dits, self.compte_agent, self.derniers_points, self.dernier_res = {}, {}, {}, {}  # suivi des assistants pour les points (17/11)
        self.dernier_texte_le, self.nb_actions = 0, 0  # heure de cette réponse, et actions du tour (pour sans_interet)
        self.dernier_texte = ""  # la dernière réponse écrite, entière (pour savoir si elle pose une question)  # TaskCreate envoyés, en attendant leur numéro (« Task #3 created »)

    def evt(self, **e):
        e["t"] = round(time.time(), 1)
        self.evts.write(json.dumps(e, ensure_ascii=False) + "\n")
        self.evts.flush()
        if e.get("k") == "outil":
            self.nb_actions += 1

    def sauver(self, **maj):
        # titre, épingle… sont changés à côté (Cockpit, titrer.py) pendant le tour : on garde ce qui est sur le disque
        disque = lire(os.path.join(self.dossier, "meta.json"), {})
        for k in ("titre", "titre_manuel", "titre_auto", "epingle", "choix", "choix_demande"):
            if k in disque:
                self.meta[k] = disque[k]
            else:
                self.meta.pop(k, None)
        self.meta.update(maj, maj_le=time.time())
        ecrire(os.path.join(self.dossier, "meta.json"), self.meta)

    def compte_etapes(self):
        e = (self.meta.get("plan") or {}).get("etapes") or []
        return {"faits": sum(x["statut"] == "completed" for x in e), "total": len(e)} if e else {}

    def essai(self, connexions):
        """Un appel de la CLI par l'enveloppe. Renvoie (résultat final ou None, texte de la panne éventuelle)."""
        mode = MODES.get(self.demande.get("mode"), "auto")
        # le message part en stream-json sur l'entrée : texte et images jointes dans le même message
        args = [ENVELOPPE, "-p", "--input-format", "stream-json", "--output-format", "stream-json", "--verbose", "--permission-mode", mode,
                "--add-dir", "/", "--mcp-config", MCP, "--strict-mcp-config", "--settings", reglages(), "--append-system-prompt", CONSIGNE,
                "--allowedTools", ",".join(AUTORISES + list(self.demande.get("autoriser") or []))]
        if self.meta.get("session"):
            args += ["--resume", self.meta["session"]]
        # sans modèle choisi (vieux message en file, reprise) : le même défaut que claude_cockpit.py
        args += ["--model", modele_complet(self.demande.get("modele") or ("sonnet" if ECONOME else "opus"))]
        effort = self.demande.get("effort")
        args += ["--effort", effort if effort in ("low", "medium", "high", "xhigh", "max") else "medium"]
        env = {k: v for k, v in os.environ.items() if k not in ("CLAUDE_CONFIG_DIR", "CLAUDE_CODE_OAUTH_TOKEN", "CLAUDE_COMPTE")}
        env.update(HOME="/root", PATH=kitconf.PATH_ROBOTS,
                   MCP_CONNECTION_NONBLOCKING="false",  # attendre les connexions (connecteurs claude.ai) avant de répondre
                   # Claude Code arrête sinon les assistants de fond 10 min après la fin de la réponse ; 0 = attendre leur fin
                   CLAUDE_CODE_PRINT_BG_WAIT_CEILING_MS="0",
                   CLAUDE_CODE_AUTO_COMPACT_WINDOW=str(FENETRE_RESUME),  # taille à partir de laquelle Claude Code résume le début
                   LC_COCKPIT_CONV=self.conv)  # la conversation, pour les hooks (transmise aussi par ssh, comme tout LC_*)
        if connexions:
            env["CLAUDE_CONNEXIONS"] = "1"
        if self.demande.get("compte"):
            env["CLAUDE_COMPTE"] = self.demande["compte"]  # compte forcé depuis le Cockpit (sinon : rotation)
        if mode == "bypassPermissions":
            env["IS_SANDBOX"] = "1"
        debut = time.time()
        journal_err = os.path.join(self.dossier, "erreurs.log")  # dans un fichier : un tuyau plein bloquerait la CLI
        err = open(journal_err, "a+", encoding="utf-8")
        err.write(f"--- {time.strftime('%d/%m %H:%M:%S')} connexions={connexions}\n")
        err.flush()
        depart_err = err.tell()
        p = subprocess.Popen(args, cwd=ESPACE, env=env,
                             stdin=subprocess.PIPE, stdout=subprocess.PIPE, stderr=err, text=True, bufsize=1)
        # 04/11 : après une fin de quota en plein tour, le nouvel essai
        # (autre compte, même session) reçoit un message de reprise au lieu de la demande d'origine
        contenu = [{"type": "text", "text": REPRISE_QUOTA}] if getattr(self, "reprise_quota", False) else self.contenu()
        p.stdin.write(json.dumps({"type": "user", "message": {"role": "user", "content": contenu}}) + "\n")
        p.stdin.flush()
        # 31/10 : l'entrée reste ouverte pendant le tour ; un message écrit dans le Cockpit pendant que Claude
        # travaille (claude_cockpit.message → glisser.jsonl) lui est glissé à sa prochaine étape, sans l'arrêter. Fermée au résultat.
        fin_glisser = threading.Event()
        threading.Thread(target=self.glisser, args=(p, fin_glisser), daemon=True).start()
        compte_note = False
        resultat = None
        # 01/11 : Claude a répondu mais une tâche de fond tourne encore (attente d'un
        # accord bancaire, agent…) : la CLI reste en vie jusqu'à sa fin. L'entrée reste ouverte tant qu'il en reste une, sinon un
        # message écrit entre-temps attendait en file jusqu'à 30 min. Fermée quand la réponse est là ET qu'aucune tâche de fond ne tourne.
        fond, repondu, minuteur, vide = [], False, None, False
        for ligne in p.stdout:
            self.brut.write(sans_images(ligne))
            self.brut.flush()
            # 04/11 : un agent de fond coupé par la limite du compte ne fait pas
            # échouer le tour, donc la rotation ne s'en apercevait pas. On le note pour relancer la conversation sur un autre compte.
            if not compte_note:
                nom = compte_de(self.conv, debut)
                if nom:
                    compte_note = True
                    self.evt(k="compte", nom=nom, connexions=connexions and not connexion_morte(nom))
                    self.sauver(compte=nom)
            try:
                d = json.loads(ligne)
            except ValueError:
                continue
            # agent de fond coupé : seulement l'avis officiel de la CLI (pas le texte d'un outil qui citerait ces mots, faux départ du 04/11)
            if d.get("type") == "system" and d.get("subtype") in ("task_notification", "task_updated"):
                st = d.get("status") or (d.get("patch") or {}).get("status")
                if st == "failed" and RE_LIMITE_AGENT.search(str(d.get("summary") or "") + str((d.get("patch") or {}).get("error") or "")):
                    self.agents_coupes = True
            resultat = self.traiter(d) or resultat
            # 04/11 : une fin de quota peut arriver au milieu du tour ; la CLI continue (tâches de fond) et son DERNIER résultat
            # n'est alors plus en erreur : la coupure passait pour une réponse normale. On la note dès qu'elle passe.
            if d.get("type") == "result" and d.get("is_error") and PANNE[1][0].search(json.dumps(d, ensure_ascii=False)):
                self.quota_coupe = True
            if d.get("type") == "system" and d.get("subtype") == "background_tasks_changed":
                fond = d.get("tasks") or []
            # à la reprise d'une session, Claude Code renvoie d'abord un résultat vide (num_turns 0, avis d'anciennes tâches) : fermer
            # l'entrée à ce moment enverrait tout message du tour dans la file. Claude qui repart (début, nouvelle réponse, avis de fin
            # d'un assistant) annule la fin : on ferme 5 s après un résultat sans rien de neuf (30 s s'il est vide).
            if d.get("type") == "result":
                repondu = True
                vide = not d.get("num_turns") and not d.get("is_error")
            elif d.get("type") == "assistant" or (d.get("type") == "system" and d.get("subtype") == "init"):
                repondu = False
            if minuteur:
                minuteur.cancel()
                minuteur = None
            if repondu and not fond and not fin_glisser.is_set():
                minuteur = threading.Timer(30 if vide else 5, self.fermer_glisser, args=(p, fin_glisser))
                minuteur.daemon = True
                minuteur.start()
        if minuteur:
            minuteur.cancel()
        if not fin_glisser.is_set():
            self.fermer_glisser(p, fin_glisser)
        code = p.wait()
        err.seek(depart_err)
        erreurs = err.read()
        err.close()
        if getattr(self, "quota_coupe", False):
            self.quota_coupe = False
            nom = compte_de(self.conv, debut)
            if nom and not self.demande.get("compte"):
                try:  # le compte est mis de côté (10 min) : l'essai suivant part sur le compte d'après
                    sys.path.insert(0, CODE)
                    import priorite
                    priorite.marquer_panne(nom, "quota (limite atteinte en plein tour, vue par le Cockpit)")
                except Exception:
                    pass
            return resultat, "quota"
        if resultat and not resultat.get("is_error"):
            return resultat, ""
        zone = json.dumps(resultat, ensure_ascii=False) if resultat else erreurs[-3000:]
        for motif, genre in PANNE:
            if motif.search(zone):
                return resultat, genre
        if not resultat:
            self.evt(k="info", texte=f"Claude s'est arrêté (code {code}) : " + court(erreurs.strip().splitlines()[-1] if erreurs.strip() else "sans message", 300))
        return resultat, ""

    def glisser(self, p, fin):
        """Toutes les secondes : les messages glissés par le Cockpit partent dans l'entrée de Claude (lus à sa prochaine étape)."""
        chemin = os.path.join(self.dossier, "glisser.jsonl")
        self.sauver(glisser_ouvert=True)
        while not fin.wait(1):
            with verrou_conv(self.dossier):
                if fin.is_set():
                    return
                lignes = lire_lignes(chemin)
                if not lignes:
                    continue
                os.remove(chemin)
                for d in lignes:
                    try:
                        p.stdin.write(json.dumps({"type": "user", "message": {"role": "user", "content": self.contenu(d)}}) + "\n")
                        p.stdin.flush()
                        self.evt(k="moi", texte=d.get("texte", ""), glisse=True, autoriser=[], images=[im["nom"] for im in d.get("images") or []],
                                 fichiers=[fi["nom"] for fi in d.get("fichiers") or []], mode=d.get("mode", ""), modele=d.get("modele", ""))
                    except (OSError, ValueError):  # Claude vient de finir : le message rejoint la file, il partira juste après
                        mettre_en_file(self.dossier, d)

    def fermer_glisser(self, p, fin):
        """Résultat reçu (ou Claude arrêté) : plus rien n'est glissé ; ce qui attendait encore part dans la file normale."""
        with verrou_conv(self.dossier):
            fin.set()
            chemin = os.path.join(self.dossier, "glisser.jsonl")
            for d in lire_lignes(chemin):
                mettre_en_file(self.dossier, d)
            if os.path.exists(chemin):
                os.remove(chemin)
            self.sauver(glisser_ouvert=False)
        try:
            p.stdin.close()
        except (OSError, ValueError):
            pass

    def contenu(self, demande=None):
        """Le message pour Claude : les images jointes (lues sur le disque), puis le texte avec leurs chemins."""
        demande = demande or self.demande
        blocs, chemins = [], []
        for im in demande.get("images") or []:
            try:
                with open(im["chemin"], "rb") as f:
                    donnees = base64.b64encode(f.read()).decode()
            except OSError:
                continue
            blocs.append({"type": "image", "source": {"type": "base64", "media_type": im["type"], "data": donnees}})
            chemins.append(im["chemin"])
        texte = demande.get("texte", "")
        fichiers = [fi["chemin"] for fi in demande.get("fichiers") or []]
        if fichiers:  # pas des images : Claude les lit lui-même sur le serveur (PDF, texte, tableur…)
            texte += "\n\n(Fichier" + ("s" if len(fichiers) > 1 else "") + " joint" + ("s" if len(fichiers) > 1 else "") + \
                     " depuis le Cockpit, à lire sur le serveur : " + ", ".join(fichiers) + ")"
        if chemins:
            texte += "\n\n(Image" + ("s" if len(chemins) > 1 else "") + " jointe" + ("s" if len(chemins) > 1 else "") + \
                     " depuis le Cockpit, enregistrée" + ("s" if len(chemins) > 1 else "") + " sur le serveur : " + ", ".join(chemins) + ")"
        return blocs + [{"type": "text", "text": texte}]

    # ---- où on en est (29/10) : les étapes que Claude tient (TaskCreate/TaskUpdate ou TodoWrite) et ses agents en parallèle,
    # gardés dans meta["plan"] pour la barre d'avancement du Cockpit : {etapes: [{id, titre, actif, statut}], agents: [{id, titre,
    # action, fini, fond}]}. statut : pending | in_progress | completed.
    def plan(self):
        p = self.meta.setdefault("plan", {})
        p.setdefault("etapes", []); p.setdefault("agents", [])
        return p

    def plan_appel(self, nom, e, ident):
        p, e = self.plan(), e or {}
        if nom == "TodoWrite" and isinstance(e.get("todos"), list):
            p["etapes"] = [{"id": str(i + 1), "titre": court(x.get("content", ""), 120), "actif": court(x.get("activeForm", ""), 120),
                            "statut": x.get("status", "pending")} for i, x in enumerate(e["todos"]) if isinstance(x, dict)]
        elif nom == "TaskCreate":
            self.creations[ident] = {"titre": court(e.get("subject", ""), 120), "actif": court(e.get("activeForm", ""), 120)}
        elif nom == "TaskUpdate":
            x = next((x for x in reversed(p["etapes"]) if x["id"] == str(e.get("taskId"))), None)   # 06/11 : la plus récente portant ce numéro
            if x and e.get("status") == "deleted":
                p["etapes"].remove(x)
            elif x:
                if e.get("status"):
                    x["statut"] = e["status"]
                if e.get("subject"):
                    x["titre"] = court(e["subject"], 120)
                if e.get("activeForm"):
                    x["actif"] = court(e["activeForm"], 120)
        elif nom in ("Agent", "Task"):
            p["agents"].append({"id": ident, "titre": court(e.get("description") or e.get("prompt") or "un agent", 70), "action": "",
                                "fini": False, "fond": bool(e.get("run_in_background")), "debut": time.time()})

    def suivi_fond(self, d):
        """Un assistant peut passer en arrière-plan sans que Claude l'ait demandé : task_started le dit, task_notification annonce sa
        fin. Tant qu'il travaille, « Envoyer maintenant » ne coupe rien (claude_cockpit.assistant_au_travail)."""
        a = next((a for a in self.plan()["agents"] if d.get("tool_use_id") and a["id"] == d["tool_use_id"]), None)
        if not a:
            return
        if d["subtype"] == "task_started" and d.get("is_backgrounded"):
            a["fond"] = True
        elif d["subtype"] == "task_notification":
            a["fini"] = True
        else:
            return
        self.sauver()

    # 17/11 : pendant qu'un assistant travaille, le
    # Cockpit écrit lui-même un point toutes les 3 minutes dans la conversation (depuis quand, combien d'actions, ce qu'il dit
    # ou fait), que Claude l'attende en silence ou non
    def point_assistant(self, ident):
        actifs = [a for a in self.plan()["agents"] if not a.get("fini") and a["id"] in self.compte_agent]
        if not actifs:
            return
        maintenant = time.time()
        depart = min(a.get("debut") or self.debut for a in actifs)
        if maintenant - max(self.derniers_points.get("tour", 0), depart) < 180:  # un seul point toutes les 3 min, tous assistants confondus
            return
        self.derniers_points["tour"] = maintenant
        # 17/11 : un événement « point » structuré, dessiné en pastille par claude.js
        lignes = []
        for a in actifs:
            dit = court(re.sub(r"\s+", " ", self.dits.get(a["id"], "")), 200)
            res = court(re.sub(r"\s+", " ", self.dernier_res.get(a["id"], "")), 120)
            if re.match(r"(Command |Shell |Output |Tool |<|\[)", res):  # avis techniques de Claude Code, en anglais : pas pour l'écran
                res = ""
            detail = f"Il dit : « {dit} »" if dit else f"Dernier résultat : « {res} »" if res and len(actifs) == 1 else \
                (f"En ce moment, il {a['action']}" if a.get("action") else "")
            lignes.append({"titre": a["titre"], "actions": self.compte_agent.get(a["id"], 0), "detail": detail})
        duree = duree_humaine(maintenant - depart)
        self.evt(k="point", duree=duree, assistants=lignes,
                 texte=f"Point · {len(actifs)} assistant{'s' if len(actifs) > 1 else ''} au travail depuis {duree}")
        for a in actifs:
            self.dits.pop(a["id"], None)

    def plan_resultat(self, ident, contenu):
        p = self.plan()
        if ident in self.creations:
            m = re.search(r"Task #(\d+)", extrait(contenu) or "")
            if m:
                # 06/11 : après un changement de compte, la liste de Claude repart à « Task #1 » ; un numéro déjà
                # présent = nouvelle liste → on repart de zéro, sinon les mises à jour tombaient sur les anciennes étapes du même numéro
                if any(x["id"] == m.group(1) for x in p["etapes"]):
                    p["etapes"] = []
                p["etapes"].append(dict(self.creations.pop(ident), id=m.group(1), statut="pending"))
        a = next((a for a in p["agents"] if a["id"] == ident), None)
        if a and not a.get("fond"):
            a["fini"] = True

    # contexte : sa taille au dernier appel (entrée + cache lu + cache écrit), la taille maximale du
    # modèle (contextWindow du résultat) et les compressions automatiques (compact_boundary), gardés dans meta.json → l'écran Claude
    def contexte(self, tokens=None, maxi=None, compression=None):
        c = dict(self.meta.get("contexte") or {})
        if tokens:
            c["tokens"] = int(tokens)
        if maxi:
            c["max"] = min(int(maxi), FENETRE_RESUME)  # la jauge suit la taille où la conversation sera résumée
        if not c.get("max"):  # avant le premier résultat : d'après le modèle (Opus/Sonnet 5 et plus, ou « [1m] » : 1 million ; sinon 200 000)
            mod = str(self.meta.get("modele") or "")
            c["max"] = min(1000000 if re.search(r"\[1m\]|opus-5|sonnet-5|fable-5", mod) else 200000, FENETRE_RESUME)
        if compression:
            c["compressions"] = (c.get("compressions") or [])[-19:] + [compression]
        c["maj"] = int(time.time())
        self.meta["contexte"] = c

    def traiter(self, d):
        t = d.get("type")
        if not d.get("parent_tool_use_id"):
            u = (d.get("message") or {}).get("usage") if t == "assistant" else None
            if u:
                self.contexte(tokens=(u.get("input_tokens") or 0) + (u.get("cache_read_input_tokens") or 0) + (u.get("cache_creation_input_tokens") or 0))
            if t == "system" and d.get("subtype") == "compact_boundary":
                cm = d.get("compact_metadata") or {}
                self.contexte(compression={"le": int(time.time()), "avant": cm.get("pre_tokens"), "declencheur": cm.get("trigger")})
                self.evt(k="info", texte="Contexte compressé : Claude a résumé le début de la conversation pour continuer"
                         + (f" (il faisait {int(cm['pre_tokens']) // 1000} k jetons)" if cm.get("pre_tokens") else "") + ".")
                self.sauver()
            if t == "result":
                mu = d.get("modelUsage") or {}
                fen = max([v.get("contextWindow") or 0 for v in mu.values()] or [0])
                if fen:
                    self.contexte(maxi=fen)
        if d.get("parent_tool_use_id"):  # ce que font les agents lancés par Claude : leurs actions et leurs résultats
            contenu = (d.get("message") or {}).get("content")
            for b in contenu if isinstance(contenu, list) else []:
                # 17/11 : les résultats des agents n'étaient pas
                # enregistrés, l'écran marquait donc « coupé » sur toutes leurs actions (8 077 sur 7 jours) alors qu'elles avaient abouti
                if isinstance(b, dict) and b.get("type") == "tool_result":
                    self.evt(k="resultat", id=b.get("tool_use_id"), erreur=est_erreur(b.get("is_error")), extrait=extrait(b.get("content")), agent=True)
                    self.dernier_res[d.get("parent_tool_use_id")] = extrait(b.get("content")) or ""
                elif t == "assistant" and isinstance(b, dict) and b.get("type") == "text" and b.get("text", "").strip():
                    self.dits[d.get("parent_tool_use_id")] = b["text"].strip()  # ce que l'assistant dit en travaillant, pour le point
                elif isinstance(b, dict) and b.get("type") == "tool_use":
                    self.compte_agent[d.get("parent_tool_use_id")] = self.compte_agent.get(d.get("parent_tool_use_id"), 0) + 1
                    self.evt(k="outil", id=b.get("id"), nom=b.get("name"), resume=resume_outil(b.get("name"), b.get("input")), agent=True)
                    self.derniere_action = "un assistant " + action_humaine(b.get("name"), b.get("input"))
                    a = next((a for a in self.plan()["agents"] if a["id"] == d.get("parent_tool_use_id")), None)
                    if a:
                        a["action"] = court(action_humaine(b.get("name"), b.get("input")), 80)
                    self.sauver()
            self.point_assistant(d.get("parent_tool_use_id"))
            return None
        if t == "system" and d.get("subtype") in ("task_started", "task_notification"):
            self.suivi_fond(d)
        elif t == "system" and d.get("subtype") == "init":
            # 06/11 : après « repartir à neuf » (ou toute nouvelle session),
            # les étapes de l'ancienne session restaient affichées, figées sur « 17/28 » ; les numéros repartent à 1 dans une session neuve
            p, sid = self.plan(), d.get("session_id")
            if sid and sid != (p.get("session") or self.meta.get("session")):
                p["etapes"], p["agents"] = [], []
            if sid:
                p["session"] = sid
            serveurs = [m.get("name") for m in d.get("mcp_servers") or [] if m.get("status") == "connected"]
            self.sauver(session=d.get("session_id"), modele=d.get("model"), connexions=serveurs)
            self.evt(k="debut", modele=d.get("model"), connexions=serveurs, mode=d.get("permissionMode"))
        elif t == "assistant":
            for b in (d.get("message") or {}).get("content") or []:
                if b.get("type") == "text" and b.get("text", "").strip():
                    if RE_AVIS_LIMITE.match(b["text"].strip()):
                        continue  # 04/11 : « You've hit your session limit · resets … » : avis de la CLI, remplacé par notre message en français
                    self.evt(k="texte", texte=b["text"])
                    self.derniere_action = "écrit sa réponse"
                    self.dernier_texte, self.dernier_texte_le = b["text"], time.time()
                    self.sauver(dernier=court(b["text"], 400))  # le début de la dernière réponse
                    est = estimation(b["text"])  # 30/10 (n° 3) : « ⏱️ ≈ 20 min · c'est fini quand … » → heure de fin prévue
                    if est:
                        self.sauver(estimation=est)
                elif b.get("type") == "tool_use":
                    r = resume_outil(b.get("name"), b.get("input"))
                    self.derniere_action = action_humaine(b.get("name"), b.get("input"))
                    self.evt(k="outil", id=b.get("id"), nom=b.get("name"), resume=r)
                    self.plan_appel(b.get("name"), b.get("input"), b.get("id"))
                    self.sauver()
        elif t == "user":
            contenu = (d.get("message") or {}).get("content")
            for b in contenu if isinstance(contenu, list) else []:
                if isinstance(b, dict) and b.get("type") == "tool_result":
                    self.evt(k="resultat", id=b.get("tool_use_id"), erreur=est_erreur(b.get("is_error")), extrait=extrait(b.get("content")))
                    self.plan_resultat(b.get("tool_use_id"), b.get("content"))
                    self.sauver()
        elif t == "result":
            if d.get("session_id"):
                self.sauver(session=d["session_id"])
            return d
        return None

    def lancer(self):
        partager_sessions()
        self.evt(k="moi", texte=self.demande.get("texte", ""), autoriser=self.demande.get("autoriser") or [],
                 images=[im["nom"] for im in self.demande.get("images") or []],
                 fichiers=[fi["nom"] for fi in self.demande.get("fichiers") or []],
                 mode=self.demande.get("mode", "auto"), modele=self.demande.get("modele", ""), compte_force=self.demande.get("compte", ""),
                 **({"relance": True} if self.demande.get("relance") else {}))  # 01/11 : renvoyé par « Arrêter et envoyer maintenant »
        # 31/10 : une nouvelle demande efface l'heure de fin de la précédente (sinon « en retard de 20 min » sur une réponse d'une ligne) ;
        # si Claude réécrit une ligne ⏱️ pour cette demande, elle revient
        if self.meta.pop("estimation", None) is not None:
            self.sauver()
        p = self.plan()
        for a in p["agents"]:
            a["fini"] = True
        if p["etapes"] and all(x["statut"] == "completed" for x in p["etapes"]):
            p["etapes"] = []
        p["agents"] = [a for a in p["agents"] if not a["fini"]]
        self.sauver(statut="en_cours", question=False, sans_interet=False)  # réponse reçue : plus rien n'attend ici
        # 04/11 :
        # jusqu'à 6 essais (5 comptes + une connexion de secours) ; connexion refusée deux fois = compte mis de côté et suivant ;
        # panne passagère = 20 s de pause puis reprise ; tous les comptes au bout = reprise toute seule dans 30 min
        connexions, essais, resultat, panne, quotas, passageres = True, 0, None, "", 0, 0
        while essais < 6:
            essais += 1
            debut_essai = time.time()
            resultat, panne = self.essai(connexions)
            if panne == "connexion" and connexions:
                self.evt(k="info", texte="La connexion normale de ce compte est refusée : je reprends avec sa connexion longue durée, sans les connecteurs claude.ai pour ce message.")
                connexions = False
                continue
            if panne in ("quota", "connexion") and self.demande.get("compte"):
                self.evt(k="info", texte=f"Le compte {self.demande['compte']} est {'à court de quota' if panne == 'quota' else 'déconnecté'}. Choisis « Rotation » ou un autre compte.")
                break
            if panne == "connexion":
                self.mettre_de_cote(debut_essai, "connexion refusée (vue par le Cockpit)")
                self.evt(k="info", texte="Ce compte n'arrive plus à se connecter : je le mets de côté et je reprends sur le suivant, là où j'en étais.")
                connexions, self.reprise_quota = True, True
                continue
            if panne == "quota":
                quotas += 1
                if compte_unique():  # un seul abonnement : un 2e essai (limite passagère), puis on attend le retour du quota
                    if quotas >= 2:
                        self.reprendre_plus_tard(self.minutes_avant_retour())
                        break
                    time.sleep(20)
                    self.reprise_quota = True
                    continue
                if quotas >= 3 and self.tous_au_bout():
                    self.reprendre_plus_tard(self.minutes_avant_retour())
                    break
                self.evt(k="info", texte="Ce compte est à court de quota : la rotation le met de côté et je reprends sur le suivant, là où j'en étais.")
                self.reprise_quota = True
                continue
            if panne == "passagere" and passageres < 2:
                passageres += 1
                self.evt(k="info", texte="Le service de Claude a eu un raté passager : je réessaie dans 20 secondes, là où j'en étais.")
                time.sleep(20)
                self.reprise_quota = True
                continue
            break
        ok = bool(resultat) and not resultat.get("is_error")
        refus = [{"outil": x.get("tool_name"), "resume": resume_outil(x.get("tool_name"), x.get("tool_input"))}
                 for x in (resultat or {}).get("permission_denials") or []]
        self.evt(k="fin", ok=ok, refus=refus, cout=(resultat or {}).get("total_cost_usd"),
                 duree=(resultat or {}).get("duration_ms"), tours=(resultat or {}).get("num_turns"),
                 erreur="" if ok else getattr(self, "pause", "") or court((resultat or {}).get("result") or panne or "échec", 300))
        for a in self.plan()["agents"]:
            if not a.get("fond"):
                a["fini"] = True
        # « interrompu » : pas d'alerte rouge dans le Cockpit quand on attend simplement qu'un compte revienne (reprise programmée)
        self.sauver(statut="pret" if ok else "erreur", fin="terminé" if ok else "interrompu" if getattr(self, "pause", "") else "en erreur", refus=refus,
                    question=ok and not refus and (pose_question(self.dernier_texte) or self.demande.get("mode") == "plan"),
                    texte_le=self.dernier_texte_le,  # l'heure où la réponse s'est affichée (la fin du tour vient quelques secondes après)
                    sans_interet=ok and not refus and not self.demande.get("images") and not self.demande.get("fichiers")
                    and sans_interet(self.demande.get("texte"), self.dernier_texte, self.nb_actions))
        if ok and getattr(self, "agents_coupes", False):
            self.reprise_auto()
        if ok and not refus:  # des messages envoyés pendant ce tour attendent : le premier part tout de suite
            subprocess.run(["/usr/bin/python3", os.path.join(kitconf.HOME, "cockpit", "claude_cockpit.py"), "suivant", self.conv], capture_output=True)
        if ok and not refus and not RE_CHOIX.search(self.dernier_texte) and pose_question(self.dernier_texte):
            # Claude attend une réponse mais n'a pas proposé de boutons : choix.py les écrit (meta.choix), à part
            a_part(os.path.join(CODE, "choix.py"), [self.conv])
        if ok:  # titre court quand la conversation a assez de contexte (titrer.py), en arrière-plan, dans sa propre unité :
            # l'unité de ce tour s'arrête juste après et emporterait tout ce qu'elle a lancé
            a_part(os.path.join(CODE, "titrer.py"), [self.conv])

    def mettre_de_cote(self, depuis, raison):
        nom = compte_de(self.conv, depuis)
        if nom:
            try:
                sys.path.insert(0, CODE)
                import priorite
                priorite.marquer_panne(nom, raison)
            except Exception:
                pass

    def tous_au_bout(self):
        """Plus aucun compte Claude disponible (rotation : « tous les comptes épuisés »)."""
        try:
            sys.path.insert(0, CODE)
            import priorite
            return priorite.choisir()[1].startswith("tous")
        except Exception:
            return False

    def minutes_avant_retour(self):
        """Dans combien de minutes un compte retrouve son quota (5 h 10 au plus : on réessaie alors) ; 30 si on ne le sait pas."""
        try:
            sys.path.insert(0, CODE)
            import priorite
            fins = [max(j.get("reset") or 0 for j in detail) for _, s, detail in priorite.choisir()[2] if s == "epuise" and detail]
            fins = [f - time.time() for f in fins if f > time.time()]
            return int(min(310, max(5, min(fins) / 60 + 2))) if fins else 30
        except Exception:
            return 30

    def reprendre_plus_tard(self, minutes):
        """04/11 : tous les comptes sont au bout : un message de reprise attend en tête de file et repart tout seul plus tard."""
        d = {k: self.demande.get(k) for k in ("mode", "modele", "effort")}
        d.update(texte=REPRISE_QUOTA, images=[], fichiers=[], autoriser=[], compte="", fid=str(int(time.time() * 1000)), le=time.time())
        chemin = os.path.join(self.dossier, "file.json")
        ecrire(chemin, [d] + lire(chemin, []))
        heure = time.strftime("%H:%M", time.localtime(time.time() + minutes * 60))
        a_part(os.path.join(kitconf.HOME, "cockpit", "claude_cockpit.py"), ["suivant", self.conv], delai=f"{minutes}m")
        qui = "ton quota Claude est utilisé" if compte_unique() else "tous les comptes Claude sont au bout"
        self.pause = f"En pause : {qui}, reprise toute seule vers {heure}."
        self.evt(k="info", texte=f"{qui[0].upper()}{qui[1:]} pour l'instant : je reprends tout seul vers {heure}, là où j'en étais.")

    def reprise_auto(self):
        """04/11 : des agents de fond ont été coupés par la limite du compte. On met en tête de la file un message de reprise ;
        il part tout de suite (suivant) par la rotation, qui choisit un compte disponible. Deux reprises de suite au plus."""
        n = int(self.demande.get("reprise_auto") or 0)
        if n >= 2 or self.demande.get("compte"):
            if n >= 2:
                self.evt(k="info", texte="Des équipes ont encore été coupées par la limite du compte : je m'arrête là, dis-moi quand reprendre.")
            return
        d = {k: self.demande.get(k) for k in ("mode", "modele", "effort")}
        d.update(texte="Reprise automatique (rotation des comptes) : des équipes en arrière-plan ont été coupées par la limite "
                       "d'utilisation du compte. Relance-les avec SendMessage là où elles se sont arrêtées (relis d'abord l'état réel des "
                       "fichiers), puis continue le travail et fais le point.",
                 images=[], fichiers=[], autoriser=[], compte="", fid=str(int(time.time() * 1000)), le=time.time(), reprise_auto=n + 1)
        chemin = os.path.join(self.dossier, "file.json")
        ecrire(chemin, [d] + lire(chemin, []))
        self.evt(k="info", texte="Des équipes ont été coupées par la limite du compte : je relance la conversation sur un autre compte.")


if __name__ == "__main__":
    conv = sys.argv[1] if len(sys.argv) > 1 else ""
    if not re.fullmatch(r"[a-z0-9-]{1,60}", conv):
        raise SystemExit("conversation inconnue")
    Tour(conv).lancer()
