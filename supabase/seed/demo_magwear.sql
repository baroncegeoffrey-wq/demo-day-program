-- Program : donnees de demo (ticket SB-09)
-- Remplit la base pour le compte de demo, pour coder les ecrans et faire la demo
-- meme si l'API Meta et Make ne sont pas encore branches.
--
-- AVANT DE LANCER :
--   1. Creer le compte de demo dans Supabase : Authentication > Users > Add user,
--      avec l'email ci-dessous (le trigger cree la ligne creatrice tout seul).
--   2. Adapter les reglages ci-dessous si besoin (niche, comptes...).
--   3. Lancer ce fichier dans le SQL Editor de Supabase.
--
-- On peut le relancer : il efface d'abord les donnees de demo de CE compte
-- (idees, posts, medias, rappels, stats), puis les recree. Il ne touche a rien d'autre.
--
-- Les comptes sources et les liens des posts sont FICTIFS (lien en /p/DEMO...).
-- Ils seront remplaces par les vrais posts quand Business Discovery sera branche.
-- Les aides des 2 idees gardees sont au format JSON de la fonction generer-aides (storyboard, composition).

do $$
declare
  -- ===== REGLAGES =====
  v_email        text := 'magwearofficiel@gmail.com';
  v_prenom       text := 'Magwear';
  v_marque       text := 'Magwear';
  v_activite     text := 'Tenues de sport assorties pour les couples';
  v_cible        text := 'Couples 25-40 ans qui s''entraînent ensemble (running, salle, yoga)';
  v_ton          text := 'Complice, motivant, un peu d''humour';
  v_instagram    text := '@magwear';
  v_niche        text := 'Sport en couple';
  v_territoire   text := 'Le sport à deux : tenues assorties, complicité, motivation partagée';
  v_abonnes      int  := 1200;
  v_bio          text := 'Tenues de sport assorties pour les couples qui bougent ensemble.';
  -- ====================

  v_id     uuid;
  v_lundi  date := date_trunc('week', current_date)::date;
  v_idee_prog uuid;
  v_idee_pub  uuid;
  v_post_prog uuid;
  v_post_pub  uuid;
begin
  select id into v_id from auth.users where email = v_email;
  if v_id is null then
    raise exception 'Aucun compte avec l''email %. Crée-le d''abord : Authentication > Users > Add user.', v_email;
  end if;

  -- Au cas ou le compte existait avant le trigger
  insert into public.creatrice (id) values (v_id) on conflict (id) do nothing;

  -- 1. Le profil
  update public.creatrice set
    prenom = v_prenom, nom_marque = v_marque, activite = v_activite, cible = v_cible,
    ton = v_ton, posts_par_semaine = 3, compte_instagram = v_instagram
  where id = v_id;

  -- 2. L'univers de marque
  insert into public.univers_marque (creatrice_id, territoire_marque, niche, nb_abonnes, bio)
  values (v_id, v_territoire, v_niche, v_abonnes, v_bio)
  on conflict (creatrice_id) do update set
    territoire_marque = excluded.territoire_marque, niche = excluded.niche,
    nb_abonnes = excluded.nb_abonnes, bio = excluded.bio, date_analyse = current_date;

  -- On repart de zero pour les idees de ce compte (les posts, medias, rappels et stats suivent en cascade)
  delete from public.idee where creatrice_id = v_id;

  -- 3. Les idees : 8 a swiper cette semaine, 2 gardees la semaine derniere
  insert into public.idee (creatrice_id, url_post, compte_source, format, ambiance, nb_jaime, nb_vues, titre, pourquoi_proposee, semaine, statut) values
  (v_id, 'https://www.instagram.com/p/DEMO01/', '@duo.fit', 'reel', 'Rythmé, complice', 3400, 72000,
   'Notre séance à deux en 30 secondes', 'Les Reels « séance en duo » font 3 fois plus de vues que la moyenne dans ta niche', v_lundi, 'proposee'),
  (v_id, 'https://www.instagram.com/p/DEMO02/', '@run.together', 'reel', 'Humour', 4100, 88000,
   'Lui vs elle : l''échauffement', 'Le format « lui vs elle » avec humour est le plus partagé chez les couples sportifs', v_lundi, 'proposee'),
  (v_id, 'https://www.instagram.com/p/DEMO03/', '@matching.sport', 'carrousel', 'Lumineux, éditorial', 1200, 15800,
   '3 façons d''assortir vos tenues', 'Les carrousels conseils sont les plus enregistrés dans ta niche', v_lundi, 'proposee'),
  (v_id, 'https://www.instagram.com/p/DEMO04/', '@yoga.a.deux', 'reel', 'Doux, ralenti', 2200, 41000,
   'Une posture de yoga à deux', 'Les postures en duo fascinent : les gens regardent jusqu''à la fin', v_lundi, 'proposee'),
  (v_id, 'https://www.instagram.com/p/DEMO05/', '@duo.fit', 'photo', 'Lumière naturelle', 980, 9400,
   'Le gros plan sur la matière', 'Montrer que le tissu respire et ne bouge pas rassure avant l''achat', v_lundi, 'proposee'),
  (v_id, 'https://www.instagram.com/p/DEMO06/', '@couple.running.club', 'reel', 'Motivant', 2700, 53000,
   'Notre premier 10 km ensemble', 'Les histoires de défis à deux génèrent beaucoup de commentaires', v_lundi, 'proposee'),
  (v_id, 'https://www.instagram.com/p/DEMO07/', '@matching.sport', 'carrousel', 'Avant / après', 1500, 19900,
   'Avant / après : la tenue qui change tout', 'Le format avant / après fait rester les gens jusqu''à la dernière image', v_lundi, 'proposee'),
  (v_id, 'https://www.instagram.com/p/DEMO08/', '@run.together', 'photo', 'Street, contrasté', 870, 8100,
   'Votre duo en plein effort', 'Les photos en situation convertissent mieux que les photos produit', v_lundi, 'proposee');

  insert into public.idee (creatrice_id, url_post, compte_source, format, ambiance, nb_jaime, nb_vues, titre, pourquoi_proposee, semaine, statut, jour_prevu, storyboard)
  values (v_id, 'https://www.instagram.com/p/DEMO09/', '@duo.fit', 'reel', 'Rythmé', 3900, 67000,
   'La nouvelle collection en 15 secondes', 'Les présentations de collection courtes font le plus de vues chez toi', v_lundi - 7, 'gardee', current_date + 3,
   '{"version":1,"type":"video","video_source_analysee":true,"titre":"La nouvelle collection en 15 secondes","pourquoi_ca_marche":"Un départ calme, une action à deux bien synchronisée, puis une chute rythmée : on veut voir la fin.","duree_totale_s":11,"plans":[{"numero":1,"debut_source":"0:00","duree_s":2,"cadrage":"large","angle":"dessus","mouvement":"fixe","figures":[],"action":"Les deux tenues pliées côte à côte sur un fond clair.","texte_ecran":"Nouvelle collection duo","astuce":"Lumière du jour, pas de flash."},{"numero":2,"debut_source":"0:02","duree_s":3,"cadrage":"moyen","angle":"face","mouvement":"fixe","figures":[{"label":"Lui","position":"gauche"},{"label":"Elle","position":"droite"}],"action":"Vous enfilez la veste en même temps, en vous regardant.","texte_ecran":null,"astuce":"Comptez 3-2-1 ensemble pour être synchro."},{"numero":3,"debut_source":"0:05","duree_s":4,"cadrage":"large","angle":"cote_gauche","mouvement":"main","figures":[{"label":"Lui","position":"gauche"},{"label":"Elle","position":"droite"}],"action":"Départ de course côte à côte, filmé de côté.","texte_ecran":null,"astuce":"Ralentis ce plan au montage."},{"numero":4,"debut_source":"0:09","duree_s":2,"cadrage":"gros_plan","angle":"face","mouvement":"zoom","figures":[{"label":"Vos mains","position":"centre"}],"action":"High five, puis zoom sur le logo Magwear.","texte_ecran":"On s''entraîne à deux","astuce":null}],"montage":{"rythme":"Calme au début, rapide à partir du plan 3","transitions":"Coupe sèche sur chaque temps fort de la musique","musique":"Son tendance rythmé, énergie sport","sous_titres":true,"outil":"CapCut ou l''éditeur Instagram"},"materiel":["Téléphone sur trépied","Lumière du jour","Les deux tenues"],"legende_suggeree":"La nouvelle collection duo est là. Parce qu''on s''entraîne mieux à deux.","hashtags":["#magwear","#sportencouple","#tenuesassorties","#fitcouple","#runningensemble"]}')
  returning id into v_idee_prog;

  insert into public.idee (creatrice_id, url_post, compte_source, format, ambiance, nb_jaime, nb_vues, titre, pourquoi_proposee, semaine, statut, jour_prevu, composition_image)
  values (v_id, 'https://www.instagram.com/p/DEMO10/', '@matching.sport', 'photo', 'Lumière naturelle', 1600, 18500,
   'Les deux tenues à plat, côte à côte', 'Les photos à plat épurées sont très enregistrées dans ta niche', v_lundi - 7, 'gardee', current_date - 4,
   '{"version":1,"type":"photo","titre":"Les deux tenues à plat, côte à côte","pourquoi_ca_marche":"Une photo épurée et symétrique se lit en une seconde et donne envie d''enregistrer le post.","images":[{"numero":1,"cadrage":"large","angle":"dessus","sujet":"Les deux tenues à plat, symétriques","position_sujet":"centre","lumiere":"Lumière du jour venant de la gauche, sans soleil direct","decor":"Fond clair uni (drap, parquet clair)","pose":"Tenues bien à plat, manches alignées","accessoires":["Une gourde","Des baskets"],"a_eviter":"Les plis, les ombres dures et le fouillis autour"}],"retouche":"Un peu plus de lumière et de contraste, pas de filtre coloré.","legende_suggeree":"Deux tenues, une même énergie.","hashtags":["#magwear","#sportencouple","#matchingoutfits","#fitcouple","#sportwear"]}')
  returning id into v_idee_pub;

  -- 4. Les posts : un programme (dans 3 jours), un publie (il y a 4 jours)
  insert into public.post (creatrice_id, idee_id, date_publication, description, statut)
  values (v_id, v_idee_prog, ((current_date + 3) + time '18:00') at time zone 'Europe/Paris',
   'La nouvelle collection duo est là. Parce qu''on s''entraîne mieux à deux. #magwear #sportencouple #tenuesassorties #fitcouple #runningensemble',
   'programme')
  returning id into v_post_prog;

  insert into public.post (creatrice_id, idee_id, date_publication, description, statut, instagram_url)
  values (v_id, v_idee_pub, ((current_date - 4) + time '18:00') at time zone 'Europe/Paris',
   'Deux tenues, une même énergie. #magwear #sportencouple #matchingoutfits #fitcouple #sportwear',
   'publie', 'https://www.instagram.com/p/DEMO_PUBLIE/')
  returning id into v_post_pub;

  -- 5. Les medias (chemins dans le bucket "medias", fichiers a envoyer plus tard)
  insert into public.media (post_id, type, fichier, ordre) values
  (v_post_prog, 'video', v_id || '/' || v_post_prog || '/plan1.mp4', 1),
  (v_post_prog, 'video', v_id || '/' || v_post_prog || '/plan2.mp4', 2),
  (v_post_prog, 'video', v_id || '/' || v_post_prog || '/plan3.mp4', 3),
  (v_post_pub,  'photo', v_id || '/' || v_post_pub  || '/a-plat.jpg', 1);

  -- 6. Le rappel du post programme (1 h avant)
  insert into public.rappel (post_id, envoyer_a, message)
  values (v_post_prog, ((current_date + 3) + time '17:00') at time zone 'Europe/Paris', 'Ton Reel « Nouvelle collection duo » part à 18 h.');

  -- 7. Les stats du post publie : 4 jours de releves, qui montent
  insert into public.statistique (post_id, date_releve, vues, jaime, commentaires) values
  (v_post_pub, current_date - 3,  420,  38,  4),
  (v_post_pub, current_date - 2,  980,  81,  9),
  (v_post_pub, current_date - 1, 1650, 132, 14),
  (v_post_pub, current_date,     2140, 167, 19);

  raise notice 'Données de démo créées pour % : 10 idées, 2 posts, 4 médias, 1 rappel, 4 jours de stats.', v_email;
end $$;
