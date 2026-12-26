# Défi du jour, version 1

Corpus cible et dictionnaire figés à la mise en service du défi quotidien.
La synchronisation du jeu libre ne doit jamais modifier ces fichiers.
Les cibles sont triées par graphie normalisée puis mélangées par un
générateur déterministe; la date civile en Europe/Paris sélectionne un
mot dans le cycle (sans répétition avant d'avoir parcouru le corpus).
Les indices sont déterministes à partir de la date, de leur rang et des
lettres encore inconnues.

Le navigateur mémorise chaque tentative, indice et résultat dans
localStorage. Une partie commencée peut être reprise le jour même.
La protection contre la rejouabilité est locale et non inviolable.
Une future version doit choisir une date de bascule explicite et conserver
les défis déjà attribués.
