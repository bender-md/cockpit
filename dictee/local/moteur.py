#!/usr/bin/env python3
"""Dictée sans clé, gratuite et sans limite : Parakeet v3 (NVIDIA, licence CC-BY-4.0) gardé chaud sur ce serveur.
Rien ne sort de la machine. Service dictee-local, 127.0.0.1:$PORT_DICTEE_LOCAL (9152).
  POST /transcrire?qui=dictee|avance&deux=1   corps = audio (tout format) → {"texte", "court", "segments", "secondes", "ms"}
     texte : morceaux de ≈ 20 s ; court (deux=1) : 2e écoute en morceaux de ≈ 10 s. Le moteur ne se trompe pas aux mêmes
     endroits dans les deux : l'étape de correction compare.
  GET /sante   {"ok": true, "pret": bool, "erreur"} (le modèle se charge en quelques secondes : une demande reçue avant attend)
Une dictée finie (qui=dictee) passe devant le reste, qui rend la main entre deux morceaux.
Modèle et amorce : $COCKPIT_DATA/dictee/parakeet, posés par installer.sh (local/modele.py)."""
import json, os, re, subprocess, sys, threading, time, wave
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from urllib.parse import urlparse, parse_qs
import numpy as np

ICI = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.join(ICI, "..", "..", "cockpit"))
import kitconf

MODELE = os.path.join(kitconf.DATA, "dictee", "parakeet")
PORT = int(kitconf.get("PORT_DICTEE_LOCAL", "9152"))
TAUX = 16000
AUDIO_MAXI = 60 * 1024 * 1024
COEURS = min(4, len(os.sched_getaffinity(0)))
M, AMORCE = None, np.zeros(0, np.float32)
PRET, ECHEC = threading.Event(), {"erreur": None}
cond, occupe, pressees = threading.Condition(), False, 0


def charger():
    global M, AMORCE
    import onnx_asr, onnxruntime as rt
    o = rt.SessionOptions()
    o.intra_op_num_threads = COEURS
    o.enable_cpu_mem_arena = False  # sinon la mémoire gonfle à chaque durée nouvelle
    o.enable_mem_pattern = False
    o.add_session_config_entry("session.intra_op.allow_spinning", "0")  # ne chauffe pas le processeur entre deux dictées
    M = onnx_asr.load_model("nemo-parakeet-tdt-0.6b-v3", MODELE, quantization="int8",
                            sess_options=o, providers=["CPUExecutionProvider"]).with_timestamps()
    AMORCE = lire_amorce(os.path.join(MODELE, "amorce.wav"))
    entendre(np.zeros(TAUX, np.float32), True)  # chauffe
    PRET.set()


def lire_amorce(chemin):
    """Parakeet devine la langue seul et bascule parfois en anglais : on lui fait d'abord entendre quelques secondes de français
    (voix de synthèse fabriquée à l'installation), puis on jette les mots de cette amorce grâce au minutage."""
    try:
        with wave.open(chemin) as w:
            if w.getframerate() != TAUX or w.getnchannels() != 1:
                raise ValueError("format inattendu")
            son = np.frombuffer(w.readframes(w.getnframes()), np.int16).astype(np.float32) / 32768
    except (OSError, EOFError, ValueError, wave.Error) as e:
        print(f"amorce française absente ({e}) : la dictée marche, avec un risque de passages en anglais", flush=True)
        return np.zeros(0, np.float32)
    return np.concatenate([son, np.zeros(TAUX // 2, np.float32)])


def ecouter(a, amorce):
    r = M.recognize(np.concatenate([amorce, a]), sample_rate=TAUX)
    debut = len(amorce) / TAUX - 0.25 if len(amorce) else -1
    x = "".join(k for k, s in zip(r.tokens or [], r.timestamps or []) if s >= debut)
    return re.sub(r"^[\s?.!,]+", "", x).strip()


def entendre(a, presse):
    global occupe
    with cond:
        while occupe or (not presse and pressees):
            cond.wait()
        occupe = True
    try:
        x, n = ecouter(a, AMORCE), 0
        # derrière l'amorce, Parakeet saute parfois une phrase entière : trop peu de mots pour la durée → 2e écoute sans elle
        if len(AMORCE) and len(a) > 2 * TAUX and (n := len(x.split())) < len(a) / TAUX and len((y := ecouter(a, AMORCE[:0])).split()) > n + 2:
            x = y
        return x
    finally:
        with cond:
            occupe = False
            cond.notify_all()


def couper(a, cible):
    """Bornes de morceaux d'environ `cible` secondes, coupés à l'endroit le plus silencieux (fenêtres de 0,2 s)."""
    pas, n = TAUX // 50, len(a)
    if n <= cible * 1.4 * TAUX:
        return [(0, n)]
    e = np.convolve(np.square(a[:n // pas * pas]).reshape(-1, pas).mean(1), np.ones(10) / 10, "same")
    bornes, d = [], 0
    while n - d > cible * 1.4 * TAUX:
        i, j = int((d + cible * .6 * TAUX) / pas), int((d + cible * 1.3 * TAUX) / pas)
        f = (i + int(np.argmin(e[i:j]))) * pas
        bornes.append((d, f))
        d = f
    return bornes + [(d, n)]


def transcrire(octets, presse, deux):
    global pressees
    p = subprocess.run(["ffmpeg", "-nostdin", "-loglevel", "error", "-i", "pipe:0", "-vn", "-ac", "1", "-ar", str(TAUX), "-f", "s16le", "-"],
                       input=octets, capture_output=True)
    if p.returncode or not p.stdout:
        raise ValueError("audio illisible : " + p.stderr.decode(errors="replace")[-150:])
    a = np.frombuffer(p.stdout, np.int16).astype(np.float32) / 32768
    if presse:
        with cond:
            pressees += 1
    try:
        def passe(cible):
            return [{"start": round(d / TAUX, 2), "end": round(f / TAUX, 2), "text": x} for d, f in couper(a, cible)
                    if f - d > TAUX // 10 and (x := entendre(a[d:f], presse))]
        s = passe(20)
        long = " ".join(x["text"] for x in s)
        court = " ".join(x["text"] for x in passe(10)) if deux and len(a) > 14 * TAUX else ""
    finally:
        if presse:
            with cond:
                pressees -= 1
                cond.notify_all()
    return {"texte": long, "court": court, "segments": s, "secondes": round(len(a) / TAUX, 1)}


class G(BaseHTTPRequestHandler):
    def rendre(self, code, d):
        b = json.dumps(d, ensure_ascii=False).encode()
        self.send_response(code)
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(b)))
        self.end_headers()
        self.wfile.write(b)

    def do_GET(self):
        self.rendre(200, {"ok": not ECHEC["erreur"], "pret": PRET.is_set(), "coeurs": COEURS, "amorce": len(AMORCE) > 0, **ECHEC})

    def do_POST(self):
        t = time.time()
        q = parse_qs(urlparse(self.path).query)
        n = int(self.headers.get("Content-Length") or 0)
        if not 0 < n <= AUDIO_MAXI:
            return self.rendre(400, {"erreur": "pas d'audio"})
        octets = self.rfile.read(n)
        if not PRET.wait(60):
            return self.rendre(503, {"erreur": "le modèle est encore en train de se charger"})
        try:
            r = transcrire(octets, q.get("qui", [""])[0] == "dictee", q.get("deux", [""])[0] == "1")
            self.rendre(200, dict(r, ms=int((time.time() - t) * 1000)))
        except Exception as e:
            self.rendre(500, {"erreur": str(e)[:200]})

    def log_message(self, *a):
        pass


if __name__ == "__main__":
    # le port s'ouvre tout de suite : « connexion refusée » veut donc dire « moteur éteint », pas « il se charge »
    serveur = ThreadingHTTPServer(("127.0.0.1", PORT), G)
    threading.Thread(target=serveur.serve_forever, daemon=True).start()
    try:
        charger()
    except Exception as e:
        print(f"Parakeet ne se charge pas : {e}", flush=True)
        sys.exit(1)
    print(f"Parakeet prêt (127.0.0.1:{PORT}, {COEURS} cœurs)", flush=True)
    threading.Event().wait()
