-- Le site internet de la créatrice (facultatif), demandé à l'écran « On fait connaissance ? ».
-- Exemple : Léa tape atelierlea.fr.
-- La table creatrice a déjà la RLS (chaque créatrice ne voit que sa ligne) et la lecture pour authenticated :
-- il suffit d'autoriser la modification de cette nouvelle colonne.

alter table public.creatrice add column site_web text;

grant update (site_web) on public.creatrice to authenticated;
