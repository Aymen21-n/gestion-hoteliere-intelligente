ALTER TABLE reservations
    ADD COLUMN payment_status VARCHAR(20) NOT NULL DEFAULT 'UNPAID';

CREATE TABLE payment (
    id BIGINT AUTO_INCREMENT PRIMARY KEY,
    reservation_id BIGINT NOT NULL,
    amount DECIMAL(12,2) NOT NULL,
    currency CHAR(3) NOT NULL DEFAULT 'MAD',
    method VARCHAR(15) NOT NULL,
    payment_option VARCHAR(10) NOT NULL,
    status VARCHAR(25) NOT NULL DEFAULT 'PENDING',
    gateway_reference VARCHAR(100),
    idempotency_key VARCHAR(100) NOT NULL,
    created_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
    updated_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6),
    CONSTRAINT uk_payment_idempotency UNIQUE (idempotency_key),
    CONSTRAINT fk_payment_reservation FOREIGN KEY (reservation_id) REFERENCES reservations(id),
    CONSTRAINT ck_payment_amount CHECK (amount > 0),
    CONSTRAINT ck_payment_currency CHECK (currency = 'MAD'),
    CONSTRAINT ck_payment_method CHECK (method IN ('CARD','CASH','TRANSFER')),
    CONSTRAINT ck_payment_option CHECK (payment_option IN ('DEPOSIT','FULL')),
    CONSTRAINT ck_payment_status CHECK (status IN ('PENDING','SUCCEEDED','FAILED','REFUNDED','PARTIALLY_REFUNDED'))
);
CREATE INDEX idx_payment_reservation ON payment (reservation_id);

CREATE TABLE refund (
    id BIGINT AUTO_INCREMENT PRIMARY KEY,
    payment_id BIGINT NOT NULL,
    amount DECIMAL(12,2) NOT NULL,
    reason VARCHAR(255) NOT NULL,
    status VARCHAR(15) NOT NULL DEFAULT 'PENDING',
    gateway_reference VARCHAR(100),
    created_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
    CONSTRAINT fk_refund_payment FOREIGN KEY (payment_id) REFERENCES payment(id),
    CONSTRAINT ck_refund_amount CHECK (amount > 0),
    CONSTRAINT ck_refund_status CHECK (status IN ('PENDING','SUCCEEDED','FAILED'))
);
CREATE INDEX idx_refund_payment ON refund (payment_id);

CREATE TABLE invoice (
    id BIGINT AUTO_INCREMENT PRIMARY KEY,
    number VARCHAR(30) NOT NULL,
    reservation_id BIGINT NOT NULL,
    customer_id BIGINT NOT NULL,
    hotel_name VARCHAR(150) NOT NULL,
    customer_name VARCHAR(205) NOT NULL,
    customer_email VARCHAR(150),
    issue_date DATE NOT NULL,
    subtotal DECIMAL(12,2) NOT NULL,
    vat_amount DECIMAL(12,2) NOT NULL,
    tourist_tax_amount DECIMAL(12,2) NOT NULL,
    total DECIMAL(12,2) NOT NULL,
    status VARCHAR(15) NOT NULL DEFAULT 'ISSUED',
    type VARCHAR(15) NOT NULL DEFAULT 'INVOICE',
    related_invoice_id BIGINT NULL,
    CONSTRAINT uk_invoice_number UNIQUE (number),
    CONSTRAINT fk_invoice_reservation FOREIGN KEY (reservation_id) REFERENCES reservations(id),
    CONSTRAINT fk_invoice_customer FOREIGN KEY (customer_id) REFERENCES clients(id),
    CONSTRAINT fk_invoice_related FOREIGN KEY (related_invoice_id) REFERENCES invoice(id),
    CONSTRAINT ck_invoice_status CHECK (status IN ('ISSUED','PAID','CREDITED')),
    CONSTRAINT ck_invoice_type CHECK (type IN ('INVOICE','CREDIT_NOTE'))
);
CREATE INDEX idx_invoice_customer ON invoice (customer_id);
CREATE INDEX idx_invoice_reservation ON invoice (reservation_id);

CREATE TABLE invoice_line (
    id BIGINT AUTO_INCREMENT PRIMARY KEY,
    invoice_id BIGINT NOT NULL,
    description VARCHAR(255) NOT NULL,
    quantity DECIMAL(12,2) NOT NULL,
    unit_price DECIMAL(12,2) NOT NULL,
    total DECIMAL(12,2) NOT NULL,
    CONSTRAINT fk_invoice_line_invoice FOREIGN KEY (invoice_id) REFERENCES invoice(id)
);

CREATE TABLE payment_event (
    id BIGINT AUTO_INCREMENT PRIMARY KEY,
    event_id VARCHAR(100) NOT NULL,
    type VARCHAR(50) NOT NULL,
    processed_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
    CONSTRAINT uk_payment_event_id UNIQUE (event_id)
);

CREATE TABLE invoice_sequence (
    year INT PRIMARY KEY,
    last_number BIGINT NOT NULL
);