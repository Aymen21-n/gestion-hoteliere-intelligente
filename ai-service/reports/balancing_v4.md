# Étude de rééquilibrage — protocole v4

Les métriques de classification utilisent le seuil F1 choisi sur la validation. La probabilité moyenne et le taux observé sont exprimés en pourcentage.

| Variante | Validation AUC-ROC | Validation AUC-PR | Validation rappel | Validation précision | Validation F1 | Validation Brier | Validation prob. moyenne / taux observé | Test AUC-ROC | Test AUC-PR | Test rappel | Test précision | Test F1 | Test Brier | Test prob. moyenne / taux observé |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| none | 0.8240 | 0.6645 | 0.7285 | 0.5789 | 0.6451 | 0.1519 | 30.96% / 30.96% | 0.7698 | 0.6198 | 0.6666 | 0.5700 | 0.6145 | 0.1828 | 33.52% / 35.43% |
| class_weight | 0.8174 | 0.6515 | 0.7349 | 0.5615 | 0.6366 | 0.1546 | 30.96% / 30.96% | 0.7634 | 0.6150 | 0.6930 | 0.5551 | 0.6164 | 0.1843 | 33.60% / 35.43% |
| undersample | 0.8224 | 0.6623 | 0.7114 | 0.5763 | 0.6368 | 0.1527 | 30.96% / 30.96% | 0.7690 | 0.6176 | 0.6402 | 0.5849 | 0.6113 | 0.1829 | 33.07% / 35.43% |
| smote | 0.8244 | 0.6640 | 0.7032 | 0.5892 | 0.6412 | 0.1524 | 30.96% / 30.96% | 0.7764 | 0.6280 | 0.6540 | 0.5808 | 0.6152 | 0.1809 | 33.36% / 35.43% |

**Meilleure sur AUC-PR (maximum) et Brier (minimum)** — validation : **none** sur les deux critères; test : **smote** sur les deux critères.
