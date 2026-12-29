#!/usr/bin/env python3
"""Télécharge le modèle Parakeet v3 int8 (≈ 660 Mo) dans le dossier donné, de façon sûre.
  modele.py <dossier>             télécharge ce qui manque (reprend où il s'était arrêté), vérifie, sort 0 si tout est bon
  modele.py <dossier> --verifier  vérifie seulement les tailles
Source : huggingface.co/istupakov/parakeet-tdt-0.6b-v3-onnx (celle de la bibliothèque onnx-asr), révision figée ; modèle
d'origine : nvidia/parakeet-tdt-0.6b-v3, licence CC-BY-4.0. Un fichier dont l'empreinte ne correspond pas n'est jamais gardé."""
import hashlib, os, subprocess, sys

ADRESSE = "https://huggingface.co/istupakov/parakeet-tdt-0.6b-v3-onnx/resolve/14bad591109f9512ad41f964d38c55b3c5d4a67e/"
FICHIERS = {  # nom → (taille, sha256)
    "config.json": (221, "eaab520009b972fb278a2ecdadb80661031aac7d14cda8b23b6a89eefe1ddd1c"),
    "vocab.txt": (93939, "d58544679ea4bc6ac563d1f545eb7d474bd6cfa467f0a6e2c1dc1c7d37e3c35d"),
    "nemo128.onnx": (138778, "52a876971ab68a567d3654ae5790234601146ca2808381204e00fdc5b99a3c07"),
    "decoder_joint-model.int8.onnx": (23543873, "4a4a463225c6fb65618ce2d26b4a38e825a372a170b7dcbc1cd23a3e6d6dc5b0"),
    "encoder-model.int8.onnx": (636386400, "9aae7296cc0207f48dab8f983a8a359ec21cf7bdc224d0e70af1a817681cc441"),
}


def empreinte(chemin):
    h = hashlib.sha256()
    with open(chemin, "rb") as f:
        while bloc := f.read(1 << 20):
            h.update(bloc)
    return h.hexdigest()


def taille(chemin):
    try:
        return os.path.getsize(chemin)
    except OSError:
        return -1


def telecharger(dossier, nom, attendue, sha):
    final, partiel = os.path.join(dossier, nom), os.path.join(dossier, nom + ".partiel")
    if taille(final) == attendue and empreinte(final) == sha:
        return
    if taille(partiel) >= attendue and empreinte(partiel) != sha:
        os.remove(partiel)
    for _ in range(2):  # (la limite de taille laisse une marge : elle compte aussi les pages de redirection)
        if taille(partiel) != attendue:
            r = subprocess.run(["curl", "-fsSL", "--proto", "=https", "--retry", "4", "--retry-all-errors", "--connect-timeout", "20", "--speed-limit", "20000",
                                "--speed-time", "60", "--max-filesize", str(attendue + 1_000_000), "-C", "-", "-o", partiel, ADRESSE + nom])
            if r.returncode:
                raise RuntimeError(f"{nom} : téléchargement interrompu (curl {r.returncode})")
        if taille(partiel) == attendue and empreinte(partiel) == sha:
            os.replace(partiel, final)
            return
        os.remove(partiel)
    raise RuntimeError(f"{nom} : le fichier reçu n'est pas celui attendu (empreinte différente), il n'est pas gardé")


if __name__ == "__main__":
    dossier = sys.argv[1]
    if "--verifier" in sys.argv:
        manque = [n for n, (t, _) in FICHIERS.items() if taille(os.path.join(dossier, n)) != t]
        print("modèle Parakeet complet" if not manque else "modèle Parakeet incomplet : " + ", ".join(manque))
        sys.exit(1 if manque else 0)
    os.makedirs(dossier, exist_ok=True)
    try:
        for nom, (t, sha) in FICHIERS.items():
            telecharger(dossier, nom, t, sha)
    except (RuntimeError, OSError) as e:
        print(f"Modèle Parakeet : {e}", file=sys.stderr)
        sys.exit(1)
    print("Modèle Parakeet : complet et vérifié")
