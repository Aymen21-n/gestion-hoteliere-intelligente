"""Explications SHAP ramenées aux variables compréhensibles du contrat."""

from collections.abc import Sequence
from typing import Any

import numpy as np
import pandas as pd
import shap


def _dense(values: Any) -> np.ndarray:
    """Convertit une matrice dense ou creuse en tableau numpy."""
    return values.toarray() if hasattr(values, "toarray") else np.asarray(values)


def _positive_class_shap_values(values: Any) -> np.ndarray:
    """Extrait les contributions de la classe annulée."""
    if isinstance(values, list):
        values = values[1] if len(values) > 1 else values[0]
    array = np.asarray(values)
    if array.ndim == 3:
        array = array[:, :, 1]
    return array


def original_feature_names(
    transformed_names: Sequence[str], features: Sequence[str]
) -> list[str]:
    """Associe chaque colonne transformée à sa variable source."""
    originals = sorted(features, key=len, reverse=True)
    result = []
    for transformed in transformed_names:
        match = next(
            (
                feature
                for feature in originals
                if transformed in {
                    f"numeric__{feature}",
                    f"adr__{feature}",
                    f"categorical__{feature}",
                    f"country__{feature}",
                    feature,
                }
                or transformed.startswith(f"categorical__{feature}_")
                or transformed.startswith(f"country__{feature}_")
                or f"__{feature}_" in transformed
                or transformed.endswith(f"__{feature}")
            ),
            None,
        )
        if match is None:
            raise ValueError(f"Colonne transformée non associée à une variable : {transformed}")
        result.append(match)
    return result


def aggregate_shap_values(
    values: Any, transformed_names: Sequence[str], features: Sequence[str]
) -> list[dict[str, float | str]]:
    """Additionne les contributions one-hot au niveau de la variable source."""
    shap_array = _positive_class_shap_values(values)
    if shap_array.ndim == 1:
        shap_array = shap_array.reshape(1, -1)
    if shap_array.shape[1] != len(transformed_names):
        raise ValueError("Le nombre de valeurs SHAP ne correspond pas aux colonnes transformées.")
    mapping = original_feature_names(transformed_names, features)
    aggregated = {feature: np.zeros(shap_array.shape[0]) for feature in features}
    for column_index, feature in enumerate(mapping):
        aggregated[feature] += shap_array[:, column_index]
    if shap_array.shape[0] != 1:
        raise ValueError("L'explication individuelle attend exactement une réservation.")
    return [
        {"feature": feature, "impact": float(impact[0])}
        for feature, impact in sorted(
            aggregated.items(), key=lambda item: abs(float(item[1][0])), reverse=True
        )
    ]


def _label(feature: str, value: Any) -> str:
    """Construit une étiquette française à partir de la valeur réellement observée."""
    if feature == "lead_time":
        return f"Délai de réservation de {int(value)} jours"
    if feature == "deposit_type":
        return {
            "No Deposit": "Type de dépôt : Sans acompte",
            "Non Refund": "Type de dépôt : Non remboursable",
            "Refundable": "Type de dépôt : Remboursable",
        }.get(str(value), f"Type de dépôt : {value}")
    if feature == "total_of_special_requests":
        return (
            "Aucune demande spéciale"
            if int(value) == 0
            else f"Demandes spéciales : {int(value)}"
        )
    numeric_labels = {
        "booking_changes": "Modifications de réservation",
        "required_car_parking_spaces": "Places de parking demandées",
        "previous_cancellations": "Annulations précédentes",
        "previous_bookings_not_canceled": "Réservations antérieures non annulées",
    }
    if feature in numeric_labels:
        return f"{numeric_labels[feature]} : {int(value)}"
    if feature == "adr":
        return f"Tarif par nuit : {float(value):.2f}"
    prefixes = {
        "market_segment": "Marché",
        "arrival_date_month": "Mois d'arrivée",
        "hotel": "Établissement",
        "country": "Pays",
        "meal": "Repas",
        "distribution_channel": "Canal de distribution",
        "reserved_room_type": "Type de chambre",
        "customer_type": "Type de client",
    }
    if feature in prefixes:
        return f"{prefixes[feature]} : {value}"
    readable = feature.replace("_", " ")
    if isinstance(value, (int, float, np.integer, np.floating)):
        return f"{readable.capitalize()} : {value:g}"
    return f"{readable.capitalize()} : {value}"


def explain_reservation(
    pipeline: Any, frame: pd.DataFrame, features: Sequence[str], top_n: int = 5
) -> list[dict[str, Any]]:
    """Retourne les variables sources ayant le plus fort impact SHAP."""
    if len(frame) != 1:
        raise ValueError("Une seule réservation peut être expliquée à la fois.")
    preprocessor = pipeline.named_steps["preprocessor"]
    classifier = pipeline.named_steps["classifier"]
    matrix = _dense(preprocessor.transform(frame))
    explainer = shap.TreeExplainer(classifier)
    shap_values = explainer.shap_values(matrix)
    contributions = aggregate_shap_values(
        shap_values, preprocessor.get_feature_names_out(), features
    )
    factors = []
    for item in contributions[:top_n]:
        impact = float(item["impact"])
        feature = str(item["feature"])
        # La calibration monotone préserve le sens positif ou négatif de ces impacts.
        factors.append(
            {
                "feature": feature,
                "label": _label(feature, frame.iloc[0][feature]),
                "impact": impact,
                "direction": (
                    "INCREASES_RISK" if impact >= 0 else "DECREASES_RISK"
                ),
            }
        )
    return factors


def global_shap_importance(
    pipeline: Any,
    frame: pd.DataFrame,
    features: Sequence[str],
    sample_size: int = 1000,
) -> dict[str, float]:
    """Calcule l'importance moyenne absolue SHAP par variable source."""
    sample = frame.iloc[:sample_size]
    preprocessor = pipeline.named_steps["preprocessor"]
    matrix = _dense(preprocessor.transform(sample))
    explainer = shap.TreeExplainer(pipeline.named_steps["classifier"])
    values = _positive_class_shap_values(explainer.shap_values(matrix))
    mapping = original_feature_names(preprocessor.get_feature_names_out(), features)
    aggregated = {feature: np.zeros(len(sample)) for feature in features}
    for column_index, feature in enumerate(mapping):
        aggregated[feature] += values[:, column_index]
    return {
        feature: float(np.mean(np.abs(contributions)))
        for feature, contributions in aggregated.items()
    }
