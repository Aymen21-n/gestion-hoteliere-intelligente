ALTER TABLE payment
    DROP CONSTRAINT ck_payment_currency;

UPDATE payment
SET currency = 'EUR';

ALTER TABLE payment
    MODIFY currency CHAR(3) NOT NULL DEFAULT 'EUR';

ALTER TABLE payment
    ADD CONSTRAINT ck_payment_currency CHECK (currency = 'EUR');
