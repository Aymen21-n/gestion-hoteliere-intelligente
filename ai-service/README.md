# Service de prédiction des annulations

Service FastAPI de prédiction de la probabilité d'annulation des réservations.

## Préparer l'environnement (Windows)

Depuis le dossier `ai-service` :

```powershell
py -3.11 -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -r requirements.txt
```

## Démarrer l'API

```powershell
uvicorn app.main:app --reload --port 8000
```

La vérification de disponibilité est accessible sur `http://127.0.0.1:8000/health`.
L'API reste disponible si aucun modèle n'est installé : `/health` indique alors
`"modelLoaded": false`, `/model/info` renvoie `{"available": false}` et
`/predict` répond avec le statut HTTP 503.

## Entraîner le modèle

Placer `hotel_bookings.xlsx` dans `ai-service/data/`, puis lancer depuis ce dossier :

```powershell
python -m scripts.train_model
```

Le protocole v4 découpe chronologiquement les réservations en train (70 %),
validation (15 %) et test (15 %), sans répartir une même date d'arrivée entre
plusieurs ensembles. Les hyperparamètres sont sélectionnés par quatre folds
temporels dans le train uniquement. Le modèle est entraîné sur le train et sa
calibration isotone est ajustée sur la validation ; le test est réservé à
l'évaluation finale. Une analyse de sensibilité rapporte l'effet de variables
potentiellement indisponibles au moment de la réservation.
Le modèle utilise 22 variables explicatives, et les analyses de sensibilité ne servent pas à sélectionner le modèle.
La variable `required_car_parking_spaces` est exclue car aucun des 7 290 séjours avec une place de parking demandée n'a été annulé.
Ce champ n'est renseigné que pour les clients effectivement arrivés, ce qui en fait une fuite de cible.
Le modèle entraîné et ses métadonnées sont versionnés dans le dépôt dans
`models/model.joblib`. Pour le réentraîner, depuis le dossier `ai-service`, lancer
`python -m scripts.train_model`. Les métriques JSON et les graphiques sont écrits
dans `reports/` et suivis par Git.

## Prédire une réservation

Après démarrage de l'API, envoyer le contrat de réservation en snake_case :

```powershell
Invoke-RestMethod -Method Post -Uri http://127.0.0.1:8000/predict `
  -ContentType "application/json" -Body '{
    "lead_time_days": 240,
    "check_in_date": "2017-06-15",
    "check_out_date": "2017-06-18",
    "adults": 2,
    "children": 0,
    "babies": 0,
    "meal_plan": "BB",
    "deposit_type": "NON_REFUND",
    "market_segment": "ONLINE_TA",
    "distribution_channel": "TA_TO",
    "customer_type": "TRANSIENT",
    "room_type_code": "A",
    "nightly_rate": 125.5,
    "special_requests": 0,
    "parking_spaces": 0,
    "booking_changes": 0,
    "is_repeated_guest": false,
    "previous_cancellations": 0,
    "previous_bookings_not_canceled": 0,
    "country": "FRA",
    "hotel": "City Hotel",
    "has_company": false
  }'
```

La réponse contient `cancellationProbability`, jusqu'à cinq facteurs explicatifs
SHAP dans `topFactors`, et `modelVersion`. Les facteurs positifs augmentent le
risque estimé d'annulation.

## Overbooking et occupation

Ces routes ne conservent aucun état et ne consultent pas la base : elles attendent
les probabilités d'annulation calculées par le backend. Pour `POST /overbooking`,
chaque entrée de `bookings` est de la forme `{"cancel_probability": 0.2}` ;
la réponse comprend l'espérance des présences, le niveau supplémentaire
recommandé et le tableau de risque/gain pour chaque `k`. Sans
`extra_cancel_probability`, les réservations supplémentaires reprennent la
probabilité moyenne des réservations fournies (0 si la liste est vide).

`POST /simulate` accepte les mêmes champs, ainsi que `extra_bookings`, pour
simuler un scénario imposé. L'histogramme associe chaque nombre de présents à
son nombre de tirages. `POST /forecast` attend des réservations avec
`arrival_date`, `departure_date` et `cancel_probability`, plus `start_date` ;
les nuits d'arrivée sont incluses et les nuits de départ exclues. Les quantiles
p10/p90 et le risque de dépassement sont estimés par Monte-Carlo.

Les paramètres sont configurables avec les variables d'environnement
`AI_SERVICE_RISK_THRESHOLD` (0.05), `AI_SERVICE_N_SIMULATIONS` (10000),
`AI_SERVICE_RANDOM_SEED` (42), `AI_SERVICE_MAX_EXTRA` (20),
`AI_SERVICE_ROOM_REVENUE` (100) et `AI_SERVICE_RELOCATION_COST` (150).
Les routes acceptent aussi des paramètres par requête.

## Backtest de l'overbooking

Avec le modèle final dans `models/model.joblib` et les données locales, exécuter
depuis `ai-service` :

```powershell
python -m scripts.overbooking_backtest
```

Le rapport couvre les nuits de janvier à août 2017. Comme aucune capacité
historique n'est fournie, elle est estimée pour chaque hôtel au 90e percentile
des présences réelles par nuit, arrondi à l'entier supérieur. Les annulations
des réservations ajoutées sont simulées à partir de la probabilité moyenne du
modèle par nuit. Les détails et hypothèses sont écrits dans
`reports/overbooking_backtest.json` et `reports/overbooking_backtest.md`.

## Tests

```powershell
pytest
```

## Jeu de données

Placer le fichier `hotel_bookings.xlsx` dans `ai-service/data/`. Ce fichier ainsi que les caches de données sont ignorés par Git et ne doivent jamais être commités. Le rapport réel s'exécute depuis `ai-service` avec :

```powershell
python -m scripts.data_report
```
