CREATE TABLE IF NOT EXISTS attendance_sessions (
    attendance_session_id INT NOT NULL AUTO_INCREMENT,
    faculty_id INT NOT NULL,
    subject_id INT NOT NULL,
    attendance_date DATE NOT NULL,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
        ON UPDATE CURRENT_TIMESTAMP,
    PRIMARY KEY (attendance_session_id),
    UNIQUE KEY uq_attendance_session_subject_date
        (subject_id, attendance_date),
    CONSTRAINT fk_attendance_sessions_faculty
        FOREIGN KEY (faculty_id)
        REFERENCES faculty (faculty_id)
        ON DELETE CASCADE,
    CONSTRAINT fk_attendance_sessions_subject
        FOREIGN KEY (subject_id)
        REFERENCES subjects (subject_id)
        ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS attendance_session_records (
    attendance_session_id INT NOT NULL,
    student_id INT NOT NULL,
    status ENUM('present', 'absent') NOT NULL,
    marked_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
        ON UPDATE CURRENT_TIMESTAMP,
    PRIMARY KEY (attendance_session_id, student_id),
    KEY idx_attendance_session_records_student (student_id),
    CONSTRAINT fk_attendance_session_records_session
        FOREIGN KEY (attendance_session_id)
        REFERENCES attendance_sessions (attendance_session_id)
        ON DELETE CASCADE,
    CONSTRAINT fk_attendance_session_records_student
        FOREIGN KEY (student_id)
        REFERENCES students (student_id)
        ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
