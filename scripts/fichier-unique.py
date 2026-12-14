#!/usr/bin/env python3
"""Fabrique la version en un seul fichier de la fonction generer-aides,
pour la coller dans l'éditeur du tableau de bord Supabase (Edge Functions > Deploy a new function > Via Editor).

Usage : python3 scripts/fichier-unique.py  ->  écrit dist/generer-aides.ts
"""
from pathlib import Path

racine = Path(__file__).resolve().parent.parent
index = (racine / "supabase/functions/generer-aides/index.ts").read_text()
aides = (racine / "supabase/functions/_shared/aides.ts").read_text()

debut = index.index("import {\n  construirePrompt")
fin = index.index('from "../_shared/aides.ts";') + len('from "../_shared/aides.ts";')
index = index[:debut] + "// (le contenu de _shared/aides.ts est inclus plus bas dans ce fichier)" + index[fin:]

entete = (
    "// FICHIER GÉNÉRÉ par scripts/fichier-unique.py : ne pas modifier à la main.\n"
    "// Version en un seul fichier de generer-aides, pour l'éditeur du tableau de bord Supabase.\n"
    "// Source : supabase/functions/generer-aides/index.ts + supabase/functions/_shared/aides.ts\n\n"
)
sortie = racine / "dist/generer-aides.ts"
sortie.parent.mkdir(exist_ok=True)
sortie.write_text(entete + index + "\n\n// ===== _shared/aides.ts =====\n" + aides)
print(f"Écrit : {sortie.relative_to(racine)} ({sortie.stat().st_size} octets)")
