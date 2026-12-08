const STUDENT_API = 'http://localhost:5000/student-portal';

async function studentRequest(path, options = {}) {
    const token = localStorage.getItem('studentToken');
    if (!token) {
        window.location.href = 'login.html';
        throw new Error('Please sign in as a student');
    }

    const headers = new Headers(options.headers || {});
    headers.set('Authorization', `Bearer ${token}`);
    const response = await fetch(`${STUDENT_API}${path}`, {
        ...options,
        headers
    });
    const data = await response.json();

    if (response.status === 401 || response.status === 403) {
        localStorage.removeItem('studentToken');
        localStorage.removeItem('studentName');
        window.location.href = 'login.html';
    }
    if (!response.ok) {
        throw new Error(data.message || `Request failed (${response.status})`);
    }
    return data;
}

function appendCell(row, value) {
    const cell = document.createElement('td');
    cell.textContent = value === null || value === undefined || value === '' ? '-' : String(value);
    row.appendChild(cell);
}

function setEmptyRow(table, columnCount, message) {
    const row = document.createElement('tr');
    const cell = document.createElement('td');
    cell.colSpan = columnCount;
    cell.className = 'empty-state';
    cell.textContent = message;
    row.appendChild(cell);
    table.replaceChildren(row);
}

function renderList(container, items, titleKey, bodyKey, detailFormatter) {
    container.replaceChildren();
    if (items.length === 0) {
        container.textContent = 'Nothing to show yet.';
        container.className = 'student-list empty-state';
        return;
    }
    container.className = 'student-list';

    items.forEach((item) => {
        const article = document.createElement('article');
        const title = document.createElement('h3');
        title.textContent = item[titleKey] || 'Untitled';
        article.appendChild(title);

        if (bodyKey) {
            const body = document.createElement('p');
            body.textContent = item[bodyKey] || '';
            article.appendChild(body);
        }

        const detail = detailFormatter(item);
        if (detail) {
            const small = document.createElement('small');
            small.textContent = detail;
            article.appendChild(small);
        }
        container.appendChild(article);
    });
}

async function loadProfile() {
    const profile = await studentRequest('/profile');
    const profileDetails = document.getElementById('profileDetails');
    const fields = [
        ['Name', profile.name],
        ['Enrollment', profile.enrollment_no],
        ['Email', profile.email],
        ['Phone', profile.phone],
        ['Branch', profile.branch],
        ['Semester', profile.semester],
        ['Year', profile.year]
    ];
    profileDetails.replaceChildren();
    fields.forEach(([label, value]) => {
        const wrapper = document.createElement('div');
        const term = document.createElement('dt');
        const description = document.createElement('dd');
        term.textContent = label;
        description.textContent = value === null || value === undefined || value === ''
            ? '-'
            : String(value);
        wrapper.append(term, description);
        profileDetails.appendChild(wrapper);
    });
    document.getElementById('studentProfile').textContent = `👤 ${profile.name}`;
    document.getElementById('studentSubtitle').textContent =
        `${profile.branch || 'Student'} · Semester ${profile.semester || '-'}`;
}

async function loadNotices() {
    const notices = await studentRequest('/notices');
    renderList(
        document.getElementById('noticesList'),
        notices,
        'title',
        'message',
        (notice) => `${notice.posted_by || 'Admin'} · ${
            notice.posted_date ? new Date(notice.posted_date).toLocaleDateString() : ''
        }`
    );
}

async function loadAssignments() {
    const assignments = await studentRequest('/assignments');
    renderList(
        document.getElementById('assignmentsList'),
        assignments,
        'title',
        'description',
        (assignment) => `${assignment.subject_code} - ${assignment.subject_name} · Due ${
            String(assignment.due_date).slice(0, 10)
        }`
    );
}

async function loadAttendance() {
    const attendance = await studentRequest('/attendance');
    const table = document.getElementById('attendanceTable');
    if (attendance.length === 0) {
        setEmptyRow(table, 4, 'No attendance records are available.');
        return;
    }
    table.replaceChildren();
    attendance.forEach((record) => {
        const row = document.createElement('tr');
        appendCell(row, `${record.subject_code} - ${record.subject_name}`);
        appendCell(row, record.attended_classes);
        appendCell(row, record.total_classes);
        const rate = Number(record.total_classes) > 0
            ? `${((Number(record.attended_classes) / Number(record.total_classes)) * 100).toFixed(1)}%`
            : '-';
        appendCell(row, rate);
        table.appendChild(row);
    });
}

async function loadResults() {
    const results = await studentRequest('/results');
    const table = document.getElementById('resultsTable');
    if (results.length === 0) {
        setEmptyRow(table, 3, 'No results are available.');
        return;
    }
    table.replaceChildren();
    results.forEach((result) => {
        const row = document.createElement('tr');
        appendCell(row, `${result.subject_code} - ${result.subject_name}`);
        appendCell(row, result.internal_marks);
        appendCell(row, result.external_marks);
        table.appendChild(row);
    });
}

function setAchievementStatus(message, type) {
    const status = document.getElementById('achievementStatus');
    status.textContent = message;
    status.classList.remove('error', 'success');
    if (type) status.classList.add(type);
}

function renderAchievements(achievements) {
    const container = document.getElementById('achievementsList');
    container.replaceChildren();
    if (achievements.length === 0) {
        container.textContent = 'You have not added any achievements yet.';
        container.className = 'student-list empty-state';
        return;
    }

    container.className = 'student-list';
    achievements.forEach((achievement) => {
        const article = document.createElement('article');
        const title = document.createElement('h3');
        title.textContent = achievement.title;
        const details = document.createElement('small');
        details.textContent = `${achievement.category} · ${String(achievement.achievement_date).slice(0, 10)}`;
        const description = document.createElement('p');
        description.textContent = achievement.description;
        article.append(title, details, description);

        if (achievement.certificate_link) {
            try {
                const certificateUrl = new URL(achievement.certificate_link);
                if (['http:', 'https:'].includes(certificateUrl.protocol)) {
                    const link = document.createElement('a');
                    link.href = certificateUrl.toString();
                    link.target = '_blank';
                    link.rel = 'noopener noreferrer';
                    link.textContent = 'Open certificate link';
                    article.appendChild(link);
                }
            } catch (error) {
                console.error('Invalid stored certificate link:', error);
            }
        }
        if (achievement.has_certificate) {
            const button = document.createElement('button');
            button.type = 'button';
            button.className = 'certificate-download';
            button.textContent = 'Download certificate PDF';
            button.addEventListener('click', async () => {
                try {
                    await downloadAchievementCertificate(achievement.achievement_id);
                } catch (error) {
                    setAchievementStatus(error.message, 'error');
                }
            });
            article.appendChild(button);
        }
        container.appendChild(article);
    });
}

async function loadAchievements() {
    const achievements = await studentRequest('/achievements');
    renderAchievements(achievements);
}

document.getElementById('achievementForm').addEventListener('submit', async (event) => {
    event.preventDefault();
    const form = event.currentTarget;
    const file = document.getElementById('certificateFile').files[0];
    if (file && (file.size > 10 * 1024 * 1024 ||
        file.type !== 'application/pdf' || !file.name.toLowerCase().endsWith('.pdf'))) {
        setAchievementStatus('Choose a PDF certificate no larger than 10 MB.', 'error');
        return;
    }

    const submitButton = document.getElementById('achievementSubmit');
    submitButton.disabled = true;
    setAchievementStatus('Saving achievement...', null);
    try {
        const data = await studentRequest('/achievements', {
            method: 'POST',
            body: new FormData(form)
        });
        form.reset();
        setAchievementStatus(data.message, 'success');
        await loadAchievements();
    } catch (error) {
        console.error('Achievement submission error:', error);
        setAchievementStatus(error.message || 'Unable to save achievement', 'error');
    } finally {
        submitButton.disabled = false;
    }
});

document.getElementById('studentLogout').addEventListener('click', () => {
    localStorage.removeItem('studentToken');
    localStorage.removeItem('studentName');
    localStorage.removeItem('adminToken');
    localStorage.removeItem('adminName');
    localStorage.removeItem('token');
    localStorage.removeItem('facultyName');
    localStorage.removeItem('facultyId');
    window.location.href = 'login.html';
});

const dashboardTasks = [
    [loadProfile, document.getElementById('profileDetails')],
    [loadAchievements, document.getElementById('achievementsList')],
    [loadNotices, document.getElementById('noticesList')],
    [loadAssignments, document.getElementById('assignmentsList')],
    [loadAttendance, document.getElementById('attendanceTable')],
    [loadResults, document.getElementById('resultsTable')]
];

Promise.all(dashboardTasks.map(async ([load, container]) => {
    try {
        await load();
    } catch (error) {
        console.error('Student dashboard data error:', error);
        container.textContent = error.message || 'Unable to load this section.';
    }
}));
