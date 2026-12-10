ALTER TABLE notices
    ADD COLUMN subject_id INT NULL,
    ADD COLUMN attachment_file VARCHAR(255) NULL,
    ADD KEY idx_notices_subject_id (subject_id),
    ADD CONSTRAINT fk_notices_subject
        FOREIGN KEY (subject_id)
        REFERENCES subjects (subject_id)
        ON DELETE CASCADE;

ALTER TABLE assignments
    ADD COLUMN attachment_file VARCHAR(255) NULL;
