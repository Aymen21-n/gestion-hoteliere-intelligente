# Service de prédiction des annulations

Service FastAPI pour préparer les données de réservations et, dans une étape ultérieure, prédire leur probabilité d'annulation.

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

## Tests

```powershell
pytest
```

## Jeu de données

Placer le fichier `hotel_bookings.xlsx` dans `ai-service/data/`. Ce fichier ainsi que les caches de données sont ignorés par Git et ne doivent jamais être commités. Le rapport réel s'exécute depuis `ai-service` avec :

```powershell
python -m scripts.data_report
```
