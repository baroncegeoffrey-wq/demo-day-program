#!/usr/bin/env python3
"""Fabrique la version en un seul fichier d'une fonction Supabase,
pour la coller dans l'éditeur du tableau de bord (Edge Functions > Code).

Usage : python3 scripts/fichier-unique.py [nom-de-la-fonction]
        (par défaut : generer-aides)  ->  écrit dist/<nom>.ts
"""
import re
import sys
from pathlib import Path

nom = sys.argv[1] if len(sys.argv) > 1 else "generer-aides"
racine = Path(__file__).resolve().parent.parent
index = (racine / f"supabase/functions/{nom}/index.ts").read_text()

# Chaque import de ../_shared/xxx.ts est remplacé par le contenu du fichier, ajouté à la fin.
# Les fichiers partagés peuvent s'importer entre eux (./aides.ts) : on suit les imports, sans doublon.
IMPORT = r'import (?:type )?\{[^}]*\} from "(?:\.\./_shared/|\./)([\w-]+\.ts)";'
partages = []
def remplacer(m):
    fichier = m.group(1)
    if fichier not in partages:
        partages.append(fichier)
    return f"// (le contenu de _shared/{fichier} est inclus plus bas dans ce fichier)"
index = re.sub(IMPORT, remplacer, index, flags=re.S)
contenus = {}
k = 0
while k < len(partages):
    texte = (racine / f"supabase/functions/_shared/{partages[k]}").read_text()
    contenus[partages[k]] = re.sub(IMPORT, remplacer, texte, flags=re.S)
    k += 1

entete = (
    "// FICHIER GÉNÉRÉ par scripts/fichier-unique.py : ne pas modifier à la main.\n"
    f"// Version en un seul fichier de {nom}, pour l'éditeur du tableau de bord Supabase.\n"
    f"// Source : supabase/functions/{nom}/index.ts + " + " + ".join(f"supabase/functions/_shared/{p}" for p in partages) + "\n\n"
)
corps = entete + index
for p in partages:
    corps += f"\n\n// ===== _shared/{p} =====\n" + contenus[p]

sortie = racine / f"dist/{nom}.ts"
sortie.parent.mkdir(exist_ok=True)
sortie.write_text(corps)
print(f"Écrit : {sortie.relative_to(racine)} ({sortie.stat().st_size} octets)")
