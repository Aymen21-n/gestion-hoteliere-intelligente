-- V2 completes the AI integration without altering V1.
-- V1 already contains the prediction storage columns; V2 adds indexes for score recalculation,
-- active-night overbooking queries and risk dashboards.
CREATE INDEX idx_reservations_prediction_status ON reservations (prediction_status);
CREATE INDEX idx_reservations_status_checkin ON reservations (status, check_in_date, check_out_date);
CREATE INDEX idx_reservations_prediction_risk ON reservations (risk_level, cancellation_probability);

