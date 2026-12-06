# Rapport d'évaluation — protocole v4

## Résumé du split

| Ensemble | Bornes d'arrivée | Effectif | Taux d'annulation |
|---|---|---:|---:|
| train | 2015-07-01 – 2017-02-24 | 60,639 | 25.33% |
| validation | 2017-02-25 – 2017-06-01 | 13,047 | 30.96% |
| test | 2017-06-02 – 2017-08-31 | 12,952 | 35.43% |

## Métriques

| Ensemble | Modèle | AUC-ROC | AUC-PR | Rappel | Précision | F1 | Brier |
|---|---|---:|---:|---:|---:|---:|---:|
| validation | Régression logistique | 0.8201 | 0.6555 | 0.7562 | 0.5493 | 0.6363 | 0.1542 |
| validation | Modèle final calibré | 0.8284 | 0.6609 | 0.7547 | 0.5509 | 0.6369 | 0.1508 |
| test | Régression logistique | 0.7816 | 0.6375 | 0.7548 | 0.5529 | 0.6383 | 0.1782 |
| test | Modèle final calibré | 0.7743 | 0.6222 | 0.7108 | 0.5455 | 0.6173 | 0.1806 |

Les courbes de calibration (baseline et modèle final, validation et test) sont incluses dans le JSON v4 et dans `calibration_curve_v4.png`.
Le test est évalué une seule fois après l'entraînement sur le train et l'ajustement de la calibration sur la validation.
