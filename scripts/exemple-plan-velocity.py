# Plan de montage Velocity (120 BPM : un temps = 15 images). Ce qu'une IA devra écrire toute seule.
import json
T=15
morceaux=[]; textes=[]; coups=[]
def piece(de,duree,src,debut,vitesse):
    morceaux.append(dict(de=de,duree=duree,src=src,debut_s=round(debut,3),vitesse=vitesse))
    return debut+duree/30*vitesse
def station(de,src,debut,texte,rapide=2.2,lent=0.45,fin=1.3):
    coups.append(de)
    d=piece(de,T,src,debut,rapide)          # 1 temps accéléré
    coups.append(de+T)
    d=piece(de+T,2*T,src,d,lent)            # 2 temps au ralenti sur le moment fort
    piece(de+3*T,T,src,d,fin)               # 1 temps qui relance
    textes.append(dict(de=de+T,duree=3*T-2,texte=texte))
# Intro (4 temps) : le décompte, la montée
piece(0,4*T,"rushs/v6.mp4",3.1,1.0)
# Le drop : départ dans la fumée, au ralenti
coups.append(4*T); piece(4*T,2*T,"rushs/v6.mp4",5.15,0.6)
textes.append(dict(de=4*T,duree=2*T-2,texte="HYROX"))
station(6*T,"rushs/v6.mp4",6.0,"8 × 1 KM|de course")
station(10*T,"rushs/v1.mp4",3.2,"1 000 M|de rameur")
station(14*T,"rushs/v2.mp4",22.6,"100 M|de fentes")
station(18*T,"rushs/v3.mp4",28.6,"80 M|de burpees")
station(22*T,"rushs/v4.mp4",3.0,"1 KM|le dernier",rapide=2.0,lent=0.5)
# La chute : le sourire, très ralenti
coups.append(26*T); piece(26*T,int(2.8*T),"rushs/v5.mp4",2.95,0.25)
textes.append(dict(de=26*T+4,duree=int(2.8*T)-6,texte="ET LE SOURIRE|jusqu'au bout",bas=True))
fin=int(28.8*T); coups.append(fin)
json.dump(dict(morceaux=morceaux,textes=textes,coups=coups,musique="beat.m4a",compte="magwear",fin_de=fin,serveur=True),open('/home/claude/rendu-public/velocity.json','w'),ensure_ascii=False,indent=1)
print(len(morceaux),'morceaux, fin',fin,'images =',(fin+48)/30,'s')
