# Gestion hôtelière intelligente

Application web de gestion hôtelière avec **prédiction des annulations** et **aide à la décision pour l'overbooking**.

> Projet de fin d'année (PFA) et projet DevOps · EMSI · 5DSIO · Année universitaire 2026/2027

## Sommaire

- [Équipe](#équipe)
- [Problématique](#problématique)
- [Fonctionnalités](#fonctionnalités)
- [Architecture](#architecture)
- [Stack technique](#stack-technique)
- [Partie intelligence artificielle](#partie-intelligence-artificielle)
- [Sécurité et tests](#sécurité-et-tests)
- [Installation et lancement](#installation-et-lancement)
- [Avancement](#avancement)
- [Documentation](#documentation)

## Équipe

| Membre | Établissement |
|---|---|
| Manal Lahmer | EMSI |
| Aymen Nafis | EMSI |

Encadrante PFA : Mme Ounacer Soumia

## Problématique

Les annulations de dernière minute laissent des chambres vides, tandis qu'un overbooking mal dimensionné oblige à reloger des clients.

**Comment aider un hôtel à anticiper les annulations et à décider du nombre de réservations à accepter au-delà de sa capacité ?**

## Fonctionnalités

**Socle de gestion** : clients, réservations, disponibilité des chambres, check-in / check-out, extras et facturation.

**Paiements et facturation** : paiements en MAD (acompte ou solde), factures et avoirs immuables, export PDF. La passerelle est simulée : `4111111111111111` est accepté et `4000000000000002` est refusé. Ces numéros sont réservés aux tests ; aucune donnée de carte n'est enregistrée ni journalisée. Les webhooks utilisent un HMAC-SHA256 configurable par `HOTEL_PAYMENT_WEBHOOK_SECRET`.

**Aide à la décision** (six axes) :

| Axe | Rôle |
|---|---|
| Analyse prédictive | Probabilité d'annulation de chaque réservation |
| Aide à l'overbooking | Nombre de réservations supplémentaires à accepter selon un seuil de risque réglable |
| Simulation | Scénarios « et si » par simulation Monte Carlo |
| Analyse des risques | Classes de risque et alertes |
| Aide à la prise de décision | Recommandations expliquées |
| Business Intelligence | Tableaux de bord construits en React |

**Rôles utilisateurs** : réceptionniste, responsable / revenue manager, administrateur.

## Architecture

```mermaid
flowchart LR
    U[Utilisateur] --> F[Front-end<br/>React]
    F --> B[Back-end<br/>Spring Boot]
    B --> D[(MySQL)]
    B --> M[Service IA<br/>FastAPI]
```

Principes de conception :

- le front ne communique qu'avec l'API Spring Boot, seul point d'entrée ;
- seule l'API Spring Boot accède à la base MySQL ;
- le service IA est sans état : il reçoit les données dans la requête et renvoie un résultat ;
- si le service IA est indisponible, la réservation reste possible et le score est marqué « non calculé ».

## Stack technique

| Composant | Technologie |
|---|---|
| Front-end | React, Recharts |
| Back-end | Spring Boot, JPA, JWT |
| Service IA | FastAPI, scikit-learn, XGBoost / LightGBM, SHAP |
| Base de données | MySQL, migrations Flyway |
| Documentation API | Swagger / OpenAPI |
| Livraison | Docker Compose |

## Partie intelligence artificielle

- **Problème** : classification binaire (réservation annulée ou non), avec une probabilité calibrée en sortie.
- **Données** : [Hotel Booking Demand](https://www.sciencedirect.com/science/article/pii/S2352340918315191), 119 390 réservations de deux hôtels portugais (2015-2017), 87 396 lignes après suppression des doublons.
- **Variables** : 23 variables explicatives retenues sur 32 colonnes, en excluant les fuites de données (`reservation_status`, `reservation_status_date`).
- **Évaluation** : découpage temporel (entraînement 2015-2016, test 2017) ; objectif AUC-ROC ≥ 0,85, supérieure à la baseline en régression logistique.
- **Overbooking** : simulation Monte Carlo à partir des probabilités d'annulation, avec capacité et coûts réglables par le directeur.

## Sécurité et tests

- Authentification JWT, mots de passe hachés (BCrypt), contrôle d'accès par rôle côté serveur.
- Validation des entrées, requêtes paramétrées, CORS restreint, service IA non exposé.
- Tests : unitaires, concurrence, intégration, modèle IA, décision et interface.

## Installation et lancement

### Lancement avec Docker

Prérequis : Docker Desktop (ou Docker Engine) avec Docker Compose v2. Le modèle
entraîné `ai-service/models/model.joblib` doit être présent localement ; il est
embarqué dans l'image IA, alors que les données brutes et les rapports ne le sont
pas. Le dépôt ne versionne pas cet artefact. Les commandes de vérification
ci-dessous utilisent également `curl` et `jq`.

```sh
cp .env.example .env
```

Remplacez les valeurs d'exemple dans `.env`, notamment `JWT_SECRET` (secret
aléatoire d'au moins 32 caractères). Pour créer le jeu de démonstration, activez
`DEMO_SEED_ENABLED=true` et définissez `SEED_ADMIN_PASSWORD`,
`SEED_MANAGER_PASSWORD` et `SEED_RECEPTIONIST_PASSWORD` avec des mots de passe
choisis par vous. Le seed est désactivé par défaut et n'écrase pas les données
existantes.
Configurez également `HOTEL_PAYMENT_WEBHOOK_SECRET` avec un secret aléatoire.
Les paramètres de facturation par défaut sont `HOTEL_PAYMENT_DEPOSIT_PERCENT=30`,
`HOTEL_BILLING_VAT_RATE=0.10` et
`HOTEL_BILLING_TOURIST_TAX_PER_PERSON_NIGHT=15` (MAD). Le prix des nuits est HT ;
la taxe de séjour est calculée séparément et n'est pas soumise à TVA.

Depuis la racine du dépôt, construisez et démarrez les services :

```sh
docker compose up --build
```

Les migrations Flyway s'exécutent au démarrage du backend. Le backend est
accessible sur `http://localhost:8080`, sa documentation Swagger UI sur
`http://localhost:8080/swagger-ui/index.html`, la documentation FastAPI sur
`http://localhost:8000/docs` et le healthcheck IA sur
`http://localhost:8000/health`. MySQL est publié sur le port hôte `3307`.

#### Vérification de bout en bout

Activez le seed de démonstration comme décrit ci-dessus et démarrez la pile.
Dans un second terminal Bash, fournissez le mot de passe réceptionniste sans
l'écrire dans une commande ou dans le dépôt, puis obtenez un jeton :

```sh
read -rsp "Mot de passe réceptionniste : " RECEPTIONIST_PASSWORD
echo
TOKEN=$(curl -fsS http://localhost:8080/api/auth/login \
  -H 'Content-Type: application/json' \
  -d "{\"username\":\"demo-receptionist\",\"password\":\"$RECEPTIONIST_PASSWORD\"}" \
  | jq -r '.accessToken')
```

Sur un volume de démonstration neuf, le premier client et le premier type de
chambre créés par le seed ont les identifiants `1`. Créez une réservation future
et vérifiez son résultat de prédiction :

```sh
RESERVATION=$(curl -fsS http://localhost:8080/api/reservations \
  -H "Authorization: Bearer $TOKEN" -H 'Content-Type: application/json' \
  -d '{"clientId":1,"roomTypeId":1,"checkInDate":"2027-01-15","checkOutDate":"2027-01-17","adults":2,"children":0,"babies":0,"mealPlan":"BB","depositType":"NO_DEPOSIT","marketSegment":"DIRECT","distributionChannel":"DIRECT","customerType":"TRANSIENT","nightlyRate":100.00,"specialRequests":0,"parkingSpaces":0}')
echo "$RESERVATION" | jq '{id, prediction}'
```

Avec le modèle présent, `prediction.status` doit être `COMPUTED` et
`cancellationProbability` doit contenir un score. Arrêtez ensuite uniquement le
service IA et créez une autre réservation :

```sh
docker compose stop ai-service
curl -fsS http://localhost:8080/api/reservations \
  -H "Authorization: Bearer $TOKEN" -H 'Content-Type: application/json' \
  -d '{"clientId":2,"roomTypeId":1,"checkInDate":"2027-01-18","checkOutDate":"2027-01-20","adults":2,"children":0,"babies":0,"mealPlan":"BB","depositType":"NO_DEPOSIT","marketSegment":"DIRECT","distributionChannel":"DIRECT","customerType":"TRANSIENT","nightlyRate":100.00,"specialRequests":0,"parkingSpaces":0}' \
  | jq '{id, prediction}'
```

Cette seconde réservation doit être créée avec `prediction.status` égal à
`NOT_COMPUTED`, démontrant le repli si l'IA est indisponible.

Arrêtez les conteneurs en conservant les données avec `docker compose down`.
Pour tout supprimer, y compris les données MySQL persistées, utilisez
`docker compose down -v`.

## Avancement

- [x] Cahier des charges validé
- [x] Document de conception validé
- [ ] Développement en cours
- [ ] Volet DevOps (à venir)

## Documentation

Le cahier des charges et le document de conception seront ajoutés dans ce dépôt.
