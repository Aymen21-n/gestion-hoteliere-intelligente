# Backtest overbooking — test v4

Test chronologique : **2017-06-02 à 2017-08-31**.

## Hypothèses

- Modèle v4 calibré chargé depuis `models/model.joblib` ; le split chronologique 70/15/15 est réutilisé depuis `app.data.split_v4`.
- Capacité retenue : maximum des présents réels par hôtel et par nuit sur train + validation (2015-07-01 à 2017-06-14).
- La capacité reste une hypothèse : le dataset ne contient pas le nombre de chambres des hôtels.
- Une réservation représente une chambre ; les nuits sont comptées de l'arrivée incluse au départ exclu.
- Les présences des réservations supplémentaires sont simulées, avec la probabilité moyenne d'annulation prédite pour la nuit ; elles ne sont pas des observations historiques.
- Seuil de risque : 5.0% ; stratégie fixe : +5.0% de capacité, arrondi au supérieur ; revenu par chambre : 100.00 ; coût de relogement : 150.00.
- 1000 simulations Monte-Carlo par nuit pour la recommandation.

## Comparatif

| Stratégie | Refus (nuits > capacité) | Taux de refus | Chambres vides évitées | Chambres refusées | Gain net |
|---|---:|---:|---:|---:|---:|
| Sans overbooking | 7 | 3.85% | 0 | 15 | 3189750.00 |
| Recommandation du moteur | 11 | 6.04% | 924 | 23 | 3280950.00 |
| k fixe (+5%) | 57 | 31.32% | 1002 | 248 | 3255000.00 |

## Sensibilité à la capacité

Capacités calculées par hôtel sur train + validation ; les percentiles sont arrondis à l'entier supérieur.

| Niveau de capacité | Stratégie | Refus (nuits > capacité) | Taux de refus | Chambres refusées | Chambres vides évitées | Gain net |
|---|---|---:|---:|---:|---:|---:|
| P90 | Sans overbooking | 83 | 45.60% | 580 | 0 | 3048500.00 |
| P90 | Recommandation du moteur | 86 | 47.25% | 589 | 493 | 3096450.00 |
| P90 | k fixe (+5%) | 111 | 60.99% | 1217 | 486 | 3001550.00 |
| P95 | Sans overbooking | 51 | 28.02% | 258 | 0 | 3129000.00 |
| P95 | Recommandation du moteur | 53 | 29.12% | 267 | 597 | 3187350.00 |
| P95 | k fixe (+5%) | 90 | 49.45% | 759 | 674 | 3121250.00 |
| P99 | Sans overbooking | 21 | 11.54% | 59 | 0 | 3178750.00 |
| P99 | Recommandation du moteur | 25 | 13.74% | 73 | 739 | 3250550.00 |
| P99 | k fixe (+5%) | 71 | 39.01% | 370 | 864 | 3218500.00 |
| max | Sans overbooking | 7 | 3.85% | 15 | 0 | 3189750.00 |
| max | Recommandation du moteur | 11 | 6.04% | 23 | 924 | 3280950.00 |
| max | k fixe (+5%) | 57 | 31.32% | 248 | 1002 | 3255000.00 |

Taux de refus sans overbooking par niveau : P90 : 45.60% ; P95 : 28.02% ; P99 : 11.54% ; max : 3.85%.

## Conclusion

- La recommandation évite 924 chambres vides par rapport au sans-overbooking ; le k fixe en évite 1002.
- Les nuits avec refus et leurs taux sont : sans-overbooking 7 (3.85%), recommandation 11 (6.04%), k fixe 57 (31.32%).
- Le meilleur gain net observé est celui de « Recommandation du moteur » (3280950.00) ; gains des trois stratégies : 3189750.00, 3280950.00 et 3255000.00.

Le détail par hôtel et par nuit est disponible dans `overbooking_backtest_v4.json`.
