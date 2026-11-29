CREATE TABLE users (
  id            BIGINT AUTO_INCREMENT PRIMARY KEY,
  username      VARCHAR(50)  NOT NULL,
  password_hash VARCHAR(100) NOT NULL,
  full_name     VARCHAR(100) NOT NULL,
  role          VARCHAR(20)  NOT NULL,
  active        BOOLEAN      NOT NULL DEFAULT TRUE,
  created_at    DATETIME(6)  NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
  CONSTRAINT uk_users_username UNIQUE (username),
  CONSTRAINT ck_users_role CHECK (role IN ('RECEPTIONIST','MANAGER','ADMIN'))
);

CREATE TABLE room_types (
  id         BIGINT AUTO_INCREMENT PRIMARY KEY,
  code       VARCHAR(10)   NOT NULL,
  name       VARCHAR(100)  NOT NULL,
  max_guests INT           NOT NULL,
  base_rate  DECIMAL(10,2) NOT NULL,
  CONSTRAINT uk_room_types_code UNIQUE (code),
  CONSTRAINT ck_room_types_guests CHECK (max_guests >= 1),
  CONSTRAINT ck_room_types_rate CHECK (base_rate >= 0)
);

CREATE TABLE rooms (
  id           BIGINT AUTO_INCREMENT PRIMARY KEY,
  number       VARCHAR(20) NOT NULL,
  floor        INT NULL,
  room_type_id BIGINT      NOT NULL,
  status       VARCHAR(20) NOT NULL DEFAULT 'AVAILABLE',
  CONSTRAINT uk_rooms_number UNIQUE (number),
  CONSTRAINT fk_rooms_room_type FOREIGN KEY (room_type_id) REFERENCES room_types (id),
  CONSTRAINT ck_rooms_status CHECK (status IN ('AVAILABLE','OUT_OF_SERVICE'))
);
CREATE INDEX idx_rooms_room_type ON rooms (room_type_id);

CREATE TABLE clients (
  id                              BIGINT AUTO_INCREMENT PRIMARY KEY,
  first_name                      VARCHAR(100) NOT NULL,
  last_name                       VARCHAR(100) NOT NULL,
  email                           VARCHAR(150) NULL,
  phone                           VARCHAR(30)  NULL,
  country                         CHAR(3)      NULL,
  previous_cancellations          INT          NOT NULL DEFAULT 0,
  previous_bookings_not_canceled  INT          NOT NULL DEFAULT 0,
  created_at                      DATETIME(6)  NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
  CONSTRAINT uk_clients_email UNIQUE (email)
);
CREATE INDEX idx_clients_name ON clients (last_name, first_name);

CREATE TABLE reservations (
  id                        BIGINT AUTO_INCREMENT PRIMARY KEY,
  reference                 VARCHAR(30)   NOT NULL,
  client_id                 BIGINT        NOT NULL,
  room_type_id              BIGINT        NOT NULL,
  room_id                   BIGINT        NULL,
  check_in_date             DATE          NOT NULL,
  check_out_date            DATE          NOT NULL,
  adults                    INT           NOT NULL,
  children                  INT           NOT NULL DEFAULT 0,
  babies                    INT           NOT NULL DEFAULT 0,
  meal_plan                 VARCHAR(10)   NULL,
  deposit_type              VARCHAR(15)   NULL,
  market_segment            VARCHAR(20)   NULL,
  distribution_channel      VARCHAR(15)   NULL,
  customer_type             VARCHAR(20)   NULL,
  nightly_rate              DECIMAL(10,2) NOT NULL,
  special_requests          INT           NOT NULL DEFAULT 0,
  parking_spaces            INT           NOT NULL DEFAULT 0,
  status                    VARCHAR(15)   NOT NULL DEFAULT 'CONFIRMED',
  cancel_reason             VARCHAR(255)  NULL,
  total_nights              INT           NOT NULL,
  total_price               DECIMAL(12,2) NOT NULL,
  lead_time_days            INT           NOT NULL,
  booking_changes           INT           NOT NULL DEFAULT 0,
  is_repeated_guest         BOOLEAN       NOT NULL DEFAULT FALSE,
  prediction_status         VARCHAR(15)   NOT NULL DEFAULT 'NOT_COMPUTED',
  cancellation_probability  DECIMAL(6,5)  NULL,
  risk_level                VARCHAR(10)   NULL,
  top_factors               JSON          NULL,
  model_version             VARCHAR(50)   NULL,
  prediction_computed_at    DATETIME(6)   NULL,
  created_at                DATETIME(6)   NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
  updated_at                DATETIME(6)   NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6),
  CONSTRAINT uk_reservations_reference UNIQUE (reference),
  CONSTRAINT fk_reservations_client FOREIGN KEY (client_id) REFERENCES clients (id),
  CONSTRAINT fk_reservations_room_type FOREIGN KEY (room_type_id) REFERENCES room_types (id),
  CONSTRAINT fk_reservations_room FOREIGN KEY (room_id) REFERENCES rooms (id),
  CONSTRAINT ck_reservations_dates CHECK (check_out_date > check_in_date),
  CONSTRAINT ck_reservations_adults CHECK (adults >= 1),
  CONSTRAINT ck_reservations_guests CHECK (children >= 0 AND babies >= 0),
  CONSTRAINT ck_reservations_rate CHECK (nightly_rate >= 0),
  CONSTRAINT ck_reservations_status CHECK (status IN ('CONFIRMED','CHECKED_IN','CHECKED_OUT','CANCELED','NO_SHOW')),
  CONSTRAINT ck_reservations_pred_status CHECK (prediction_status IN ('COMPUTED','NOT_COMPUTED')),
  CONSTRAINT ck_reservations_risk CHECK (risk_level IS NULL OR risk_level IN ('LOW','MEDIUM','HIGH')),
  CONSTRAINT ck_reservations_proba CHECK (cancellation_probability IS NULL OR (cancellation_probability >= 0 AND cancellation_probability <= 1))
);
CREATE INDEX idx_reservations_client ON reservations (client_id);
CREATE INDEX idx_reservations_status ON reservations (status);
CREATE INDEX idx_reservations_dates ON reservations (check_in_date, check_out_date);
CREATE INDEX idx_reservations_room_dates ON reservations (room_id, check_in_date, check_out_date);
CREATE INDEX idx_reservations_type_dates ON reservations (room_type_id, check_in_date, check_out_date);
CREATE INDEX idx_reservations_risk ON reservations (risk_level);

CREATE TABLE hotel_settings (
  id                          INT           PRIMARY KEY,
  hotel_name                  VARCHAR(150)  NOT NULL,
  overbooking_risk_threshold  DECIMAL(5,4)  NOT NULL,
  relocation_cost_per_guest   DECIMAL(10,2) NOT NULL,
  low_risk_max                DECIMAL(4,3)  NOT NULL DEFAULT 0.300,
  high_risk_min               DECIMAL(4,3)  NOT NULL DEFAULT 0.600,
  CONSTRAINT ck_hotel_settings_single CHECK (id = 1),
  CONSTRAINT ck_hotel_settings_threshold CHECK (overbooking_risk_threshold >= 0 AND overbooking_risk_threshold <= 1),
  CONSTRAINT ck_hotel_settings_cost CHECK (relocation_cost_per_guest >= 0),
  CONSTRAINT ck_hotel_settings_levels CHECK (low_risk_max < high_risk_min)
);

INSERT INTO hotel_settings (id, hotel_name, overbooking_risk_threshold, relocation_cost_per_guest)
VALUES (1, 'Hotel', 0.0500, 100.00);