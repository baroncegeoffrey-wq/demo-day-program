-- Les comptes de référence de la niche, lus chaque lundi pour trouver les idées.
--
-- Exemple : pour Magwear, on lit @gymshark, @fabletics... La fonction
-- « chercher-idees » regarde leurs derniers posts et propose ceux qui
-- marchent mieux que d'habitude.
--
-- On les range dans univers_marque : c'est « ce que l'app sait de la marque »,
-- écrit par le serveur. Le front peut les lire (RLS existante), pas les modifier.

alter table public.univers_marque
  add column comptes_reference text[] not null default '{}';

comment on column public.univers_marque.comptes_reference is
  'Pseudos Instagram (sans @) de comptes pro de la niche, lus par la fonction chercher-idees via Business Discovery.';
