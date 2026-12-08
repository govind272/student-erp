CREATE TABLE IF NOT EXISTS student_achievements (
    achievement_id INT NOT NULL AUTO_INCREMENT,
    student_id INT NOT NULL,
    title VARCHAR(200) NOT NULL,
    category VARCHAR(100) NOT NULL,
    achievement_date DATE NOT NULL,
    description TEXT NOT NULL,
    certificate_link VARCHAR(2048) NULL,
    certificate_file VARCHAR(255) NULL,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (achievement_id),
    KEY idx_student_achievements_student_date (student_id, achievement_date),
    CONSTRAINT fk_student_achievements_student
        FOREIGN KEY (student_id)
        REFERENCES students (student_id)
        ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
