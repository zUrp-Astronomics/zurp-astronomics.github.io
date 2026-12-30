---
date: 2026-12-27
last_revision: 2026-12-30
status: active
referenced_by: usage.fr.md
---

**seedfault est le projet d'homologation de zurp-o-matic**, le moteur qui publie cette page. Il sert à
vérifier que le moteur s'est bien déployé : à chaque déploiement, zurp-o-matic doit découvrir
seedfault, le contrôler et publier sa page en entier, ce manuel compris. Si vous lisez ceci sur le
site, le manuel a été publié.

Le projet soumis à l'homologation est un planteur automatique de fraises des bois. Il traverse une
clairière, choisit un emplacement, y pose un plant de fraisier des bois, et passe à l'emplacement
suivant. Il n'abat pas d'arbre en chemin.

Le planteur n'est pas commencé : il n'y a ni code, ni matériel, ni planteur. Nous avons écrit le
manuel d'abord, pour fixer le niveau : au planteur de se montrer à la hauteur.

## Ce que le planteur fait

- Il pose des plants de fraisier des bois, un par emplacement.
- Il va d'une lisière à l'autre de la clairière, en contournant les arbres.
- Il sonne avant de bouger, par égard pour le castor.

## Ce que le planteur ne fait pas

- Il ne plante pas de fraises de jardin.
- Il ne récolte pas. Ce qui pousse appartient à la clairière.
- Il ne remplace pas le castor, qui a moins de dents : 20, contre 48 sur notre affiche. Le
  décompte est décrit dans [`BENCHMARKS.md`](../../BENCHMARKS.md#dents).

## Par où commencer

1. [Assemblage](assembly.fr.md) : monter un planteur qui n'existe pas.
2. [Mise en route](setup.fr.md) : s'entendre avec le castor à qui appartient la clairière.
3. [Utilisation](usage.fr.md) : goûter, planter, peser.
