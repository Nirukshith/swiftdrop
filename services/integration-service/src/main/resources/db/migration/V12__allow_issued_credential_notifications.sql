ALTER TABLE merchant_portal_notifications
    DROP CONSTRAINT chk_merchant_portal_notification_type;

ALTER TABLE merchant_portal_notifications
    ADD CONSTRAINT chk_merchant_portal_notification_type
        CHECK (event_type IN ('MERCHANT_APPROVED', 'CREDENTIALS_ISSUED', 'CREDENTIALS_REPLACED'));
