# Backtest overbooking — test 2017

## Hypothèses

- Capacité par hôtel : 90e percentile des présents réels par nuit en 2017 (janvier à août), arrondi à l'entier supérieur, car le jeu de données ne contient pas la capacité.
- Une réservation représente une chambre ; les nuits sont comptées de l'arrivée incluse au départ exclu.
- Les probabilités d'annulation sont celles du modèle final calibré, sans réentraînement ni modification du pipeline.
- Les réservations supplémentaires hypothétiques sont annulées selon la probabilité moyenne prédite pour la nuit ; leurs présences ne sont donc pas des observations historiques.
- 1000 simulations Monte-Carlo par nuit, seuil de risque 5.0%, revenu par chambre 100.00, coût de relogement 150.00.

## Résultats agrégés

| Métrique | Sans overbooking | Avec recommandation |
|---|---:|---:|
| Refus observés | 172 | 436 |
| Refus moyens prédits | 745.47 | 754.68 |
| Chambres vides | 17445 | 13396 |
| Gain total | 7512300.00 | 7877600.00 |

Chambres vides évitées : **4049**.
Fiabilité du risque de refus : risque prédit moyen **14.91%**, fréquence observée avec les annulations hypothétiques simulées **13.79%** (erreur absolue **1.13%**).

Le détail par hôtel et par nuit est disponible dans `overbooking_backtest.json`.
