const STUDENT_API = `${window.ERP_CONFIG.apiBaseUrl}/student-portal`;
const studentCharts = {};
const studentActivityData = {
    notices: [],
    assignments: [],
    achievements: []
};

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

function renderList(
    container,
    items,
    titleKey,
    bodyKey,
    detailFormatter,
    emptyMessage = 'Nothing to show yet.',
    attachmentOptions = null
) {
    container.replaceChildren();
    if (items.length === 0) {
        container.textContent = emptyMessage;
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

        if (attachmentOptions && attachmentOptions.pathFor(item)) {
            const button = document.createElement('button');
            button.type = 'button';
            button.className = 'row-save-btn';
            button.textContent = 'Download PDF';
            const status = document.createElement('p');
            status.setAttribute('role', 'status');
            button.addEventListener('click', async () => {
                button.disabled = true;
                status.textContent = '';
                try {
                    await downloadStudentPdf(
                        attachmentOptions.pathFor(item),
                        attachmentOptions.filenameFor(item)
                    );
                } catch (error) {
                    status.textContent = error.message;
                } finally {
                    button.disabled = false;
                }
            });
            article.append(button, status);
        }
        container.appendChild(article);
    });
}

async function downloadStudentPdf(path, filename) {
    const token = localStorage.getItem('studentToken');
    if (!token) {
        window.location.href = 'login.html';
        throw new Error('Please sign in as a student');
    }

    const response = await fetch(`${STUDENT_API}${path}`, {
        headers: { Authorization: `Bearer ${token}` }
    });
    if (response.status === 401 || response.status === 403) {
        localStorage.removeItem('studentToken');
        localStorage.removeItem('studentName');
        window.location.href = 'login.html';
    }
    if (!response.ok) {
        const contentType = response.headers.get('content-type') || '';
        const data = contentType.includes('application/json')
            ? await response.json()
            : {};
        throw new Error(data.message || `Download failed (${response.status})`);
    }

    const fileUrl = URL.createObjectURL(await response.blob());
    const link = document.createElement('a');
    link.href = fileUrl;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.setTimeout(() => URL.revokeObjectURL(fileUrl), 1000);
}

function normalizeStudentDepartment(branch) {
    const department = String(branch || '').trim().toUpperCase();
    if (!department) return 'Student';
    if (department === 'CSE') return 'IT';
    if (department === 'ECE') return 'CE';
    return department;
}

function updateStudentDate() {
    const now = new Date();
    document.getElementById('studentDashboardDate').textContent =
        now.toLocaleDateString(undefined, {
            weekday: 'short',
            month: 'short',
            day: 'numeric',
            year: 'numeric'
        });
    document.getElementById('studentDashboardTime').textContent =
        now.toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' });
}

function updateStudentChartState(canvasId, stateId, message) {
    const canvas = document.getElementById(canvasId);
    const state = document.getElementById(stateId);
    if (studentCharts[canvasId]) {
        studentCharts[canvasId].destroy();
        delete studentCharts[canvasId];
    }
    canvas.hidden = Boolean(message);
    state.hidden = !message;
    state.textContent = message || '';
}

function createStudentChart(canvasId, stateId, config) {
    if (typeof Chart === 'undefined') {
        updateStudentChartState(
            canvasId,
            stateId,
            'Charts could not be loaded. Check frontend dependencies.'
        );
        return;
    }
    updateStudentChartState(canvasId, stateId, '');
    studentCharts[canvasId] = new Chart(document.getElementById(canvasId), config);
}

function renderStudentAttendanceChart(attendance) {
    const attended = (attendance || []).reduce(
        (total, record) => total + Number(record.attended_classes || 0),
        0
    );
    const total = (attendance || []).reduce(
        (sum, record) => sum + Number(record.total_classes || 0),
        0
    );
    const summary = document.getElementById('studentAttendanceSummary');
    if (!Number.isFinite(total) || total <= 0 ||
        !Number.isFinite(attended) || attended < 0 || attended > total) {
        updateStudentChartState(
            'studentAttendanceChart',
            'studentAttendanceChartState',
            total > 0
                ? 'Recorded attendance totals are inconsistent.'
                : 'No attendance has been recorded yet.'
        );
        summary.textContent = total > 0
            ? 'Please review your attendance records.'
            : 'Attendance totals are not available.';
        return;
    }

    const absent = total - attended;
    const rate = (attended / total) * 100;
    summary.textContent =
        `${rate.toFixed(1)}% attendance · ${attended.toLocaleString()} present of ${total.toLocaleString()} recorded classes`;
    createStudentChart('studentAttendanceChart', 'studentAttendanceChartState', {
        type: 'doughnut',
        data: {
            labels: ['Attended', 'Missed'],
            datasets: [{
                data: [attended, absent],
                backgroundColor: ['#3157c8', '#e7ecf4'],
                borderWidth: 0,
                hoverOffset: 4
            }]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            cutout: '72%',
            plugins: {
                legend: {
                    position: 'bottom',
                    labels: {
                        usePointStyle: true,
                        pointStyle: 'circle',
                        padding: 18,
                        color: '#58657a'
                    }
                },
                tooltip: {
                    callbacks: {
                        label: (context) =>
                            `${context.label}: ${Number(context.parsed).toLocaleString()} classes`
                    }
                }
            }
        }
    });
}

function renderStudentResultsChart(results) {
    const subjects = Array.isArray(results)
        ? results.filter((result) =>
            result.internal_marks !== null || result.external_marks !== null
        )
        : [];
    if (!subjects.length) {
        updateStudentChartState(
            'studentResultsChart',
            'studentResultsChartState',
            'No results have been recorded yet.'
        );
        return;
    }

    createStudentChart('studentResultsChart', 'studentResultsChartState', {
        type: 'bar',
        data: {
            labels: subjects.map((result) =>
                `${result.subject_code || ''} ${result.subject_name || ''}`.trim()
            ),
            datasets: [
                {
                    label: 'Internal',
                    data: subjects.map((result) => result.internal_marks),
                    backgroundColor: '#3157c8',
                    borderRadius: 5,
                    maxBarThickness: 26
                },
                {
                    label: 'External',
                    data: subjects.map((result) => result.external_marks),
                    backgroundColor: '#16a7a1',
                    borderRadius: 5,
                    maxBarThickness: 26
                }
            ]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            plugins: {
                legend: {
                    position: 'bottom',
                    labels: {
                        usePointStyle: true,
                        pointStyle: 'circle',
                        padding: 16,
                        color: '#58657a'
                    }
                }
            },
            scales: {
                x: { grid: { display: false }, ticks: { color: '#728099' } },
                y: {
                    beginAtZero: true,
                    grid: { color: '#edf1f7' },
                    ticks: { color: '#728099' }
                }
            }
        }
    });
}

function renderStudentRecentUpdates() {
    const activities = [];
    studentActivityData.notices.forEach((notice) => activities.push({
        kind: 'notice',
        icon: '📢',
        title: 'College notice',
        detail: notice.title || 'Untitled notice',
        date: notice.posted_date
    }));
    studentActivityData.assignments.forEach((assignment) => activities.push({
        kind: 'assignment',
        icon: '📌',
        title: 'Assignment due',
        detail: `${assignment.subject_code || ''} ${assignment.title || ''}`.trim(),
        date: assignment.due_date
    }));
    studentActivityData.achievements.forEach((achievement) => activities.push({
        kind: 'achievement',
        icon: '🏆',
        title: 'Achievement added',
        detail: achievement.title || 'Student achievement',
        date: achievement.achievement_date
    }));
    activities.sort((first, second) =>
        new Date(second.date || 0).getTime() - new Date(first.date || 0).getTime()
    );

    const container = document.getElementById('studentRecentUpdates');
    container.replaceChildren();
    if (!activities.length) {
        const state = document.createElement('p');
        state.className = 'dashboard-inline-state';
        state.textContent = 'No recent notices, assignments, or achievements are available.';
        container.appendChild(state);
        return;
    }

    activities.slice(0, 5).forEach((activity) => {
        const row = document.createElement('article');
        row.className = 'dashboard-activity-item';
        const icon = document.createElement('span');
        icon.className = `dashboard-activity-icon dashboard-activity-${activity.kind}`;
        icon.setAttribute('aria-hidden', 'true');
        icon.textContent = activity.icon;
        const copy = document.createElement('div');
        copy.className = 'dashboard-activity-copy';
        const title = document.createElement('strong');
        title.textContent = activity.title;
        const detail = document.createElement('span');
        detail.textContent = activity.detail;
        copy.append(title, detail);
        const date = document.createElement('time');
        const parsedDate = new Date(activity.date || 0);
        date.textContent = activity.date && !Number.isNaN(parsedDate.getTime())
            ? parsedDate.toLocaleDateString(undefined, { month: 'short', day: 'numeric' })
            : 'Date unavailable';
        row.append(icon, copy, date);
        container.appendChild(row);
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
        ['Branch', normalizeStudentDepartment(profile.branch)],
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
    document.getElementById('studentProfile').textContent = `👤 ${profile.name || 'Student'}`;
    document.getElementById('studentGreetingName').textContent = profile.name || 'Student';
    document.getElementById('studentSubtitle').textContent =
        `${normalizeStudentDepartment(profile.branch)} · Semester ${profile.semester || '-'}`;
}

async function loadNotices() {
    const notices = await studentRequest('/notices');
    studentActivityData.notices = notices;
    renderStudentRecentUpdates();
    renderList(
        document.getElementById('noticesList'),
        notices,
        'title',
        'message',
        (notice) => `${notice.subject_code
            ? `${notice.subject_code} - ${notice.subject_name} · `
            : ''}${notice.posted_by || 'Admin'} · ${
            notice.posted_date ? new Date(notice.posted_date).toLocaleDateString() : ''
        }`,
        undefined,
        {
            pathFor: (notice) => Number(notice.has_attachment)
                ? `/notices/${encodeURIComponent(notice.notice_id)}/attachment`
                : '',
            filenameFor: (notice) => `notice-${notice.notice_id}.pdf`
        }
    );
}

async function loadAssignments() {
    const assignments = await studentRequest('/assignments');
    document.getElementById('studentAssignmentsCount').textContent = String(assignments.length);
    studentActivityData.assignments = assignments;
    renderStudentRecentUpdates();
    renderList(
        document.getElementById('assignmentsList'),
        assignments,
        'title',
        'description',
        (assignment) => `${assignment.subject_code} - ${assignment.subject_name} · Due ${
            String(assignment.due_date).slice(0, 10)
        }`,
        undefined,
        {
            pathFor: (assignment) => Number(assignment.has_attachment)
                ? `/assignments/${encodeURIComponent(assignment.assignment_id)}/attachment`
                : '',
            filenameFor: (assignment) => `assignment-${assignment.assignment_id}.pdf`
        }
    );
}

async function loadSubjects() {
    const subjects = await studentRequest('/subjects');
    renderList(
        document.getElementById('studentSubjectsList'),
        subjects,
        'subject_name',
        'subject_code',
        (subject) => `${normalizeStudentDepartment(subject.branch)} · Semester ${
            subject.semester
        } · ${subject.credits} credits`,
        'Abhi subjects assign nahi hue.'
    );
}

async function loadAttendance() {
    const attendance = await studentRequest('/attendance');
    const table = document.getElementById('attendanceTable');
    const attendedClasses = attendance.reduce(
        (total, record) => total + Number(record.attended_classes || 0),
        0
    );
    const totalClasses = attendance.reduce(
        (total, record) => total + Number(record.total_classes || 0),
        0
    );
    document.getElementById('studentAttendanceRate').textContent = totalClasses > 0
        ? `${((attendedClasses / totalClasses) * 100).toFixed(1)}%`
        : '—';
    renderStudentAttendanceChart(attendance);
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
    document.getElementById('studentResultsCount').textContent = String(results.length);
    renderStudentResultsChart(results);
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
    document.getElementById('studentAchievementsCount').textContent =
        String(achievements.length);
    studentActivityData.achievements = achievements;
    renderStudentRecentUpdates();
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

        const actions = document.createElement('div');
        actions.className = 'achievement-actions';
        const editButton = document.createElement('button');
        editButton.type = 'button';
        editButton.className = 'achievement-action';
        editButton.textContent = 'Edit';
        editButton.addEventListener('click', () => editStudentAchievement(achievement));
        const deleteButton = document.createElement('button');
        deleteButton.type = 'button';
        deleteButton.className = 'achievement-action achievement-delete';
        deleteButton.textContent = 'Delete';
        deleteButton.addEventListener(
            'click',
            () => deleteStudentAchievement(achievement.achievement_id)
        );
        actions.append(editButton, deleteButton);
        article.appendChild(actions);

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

function resetAchievementForm() {
    const form = document.getElementById('achievementForm');
    delete form.dataset.achievementId;
    form.reset();
    document.getElementById('achievementSubmit').textContent = 'Add achievement';
    document.getElementById('achievementCancel').hidden = true;
    document.getElementById('achievementEditNote').hidden = true;
    document.getElementById('removeCertificateField').hidden = true;
}

function editStudentAchievement(achievement) {
    const form = document.getElementById('achievementForm');
    form.dataset.achievementId = String(achievement.achievement_id);
    form.elements.title.value = achievement.title || '';
    form.elements.category.value = achievement.category || '';
    form.elements.achievement_date.value = String(achievement.achievement_date || '').slice(0, 10);
    form.elements.description.value = achievement.description || '';
    form.elements.certificate_link.value = achievement.certificate_link || '';
    form.elements.certificate.value = '';
    form.elements.remove_certificate.checked = false;
    document.getElementById('achievementSubmit').textContent = 'Save changes';
    document.getElementById('achievementCancel').hidden = false;
    document.getElementById('achievementEditNote').hidden = false;
    document.getElementById('removeCertificateField').hidden = !achievement.has_certificate;
    setAchievementStatus('Editing achievement. Save changes or cancel.', null);
    form.scrollIntoView({ behavior: 'smooth', block: 'center' });
}

async function deleteStudentAchievement(achievementId) {
    if (!confirm('Permanently delete this achievement and its certificate PDF? This cannot be undone.')) {
        return;
    }

    setAchievementStatus('Deleting achievement...', null);
    try {
        const data = await studentRequest(`/achievements/${achievementId}`, {
            method: 'DELETE'
        });
        const form = document.getElementById('achievementForm');
        if (form.dataset.achievementId === String(achievementId)) {
            resetAchievementForm();
        }
        await loadAchievements();
        setAchievementStatus(data.message || 'Achievement deleted successfully', 'success');
    } catch (error) {
        console.error('Achievement delete error:', error);
        setAchievementStatus(error.message || 'Unable to delete achievement', 'error');
    }
}

document.getElementById('achievementCancel').addEventListener('click', () => {
    resetAchievementForm();
    setAchievementStatus('Edit cancelled.', null);
});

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
    const achievementId = event.currentTarget.dataset.achievementId;
    submitButton.disabled = true;
    setAchievementStatus(
        achievementId ? 'Saving achievement changes...' : 'Saving achievement...',
        null
    );
    try {
        const data = await studentRequest(
            achievementId ? `/achievements/${achievementId}` : '/achievements',
            {
                method: achievementId ? 'PUT' : 'POST',
                body: new FormData(form)
            }
        );
        resetAchievementForm();
        setAchievementStatus(data.message, 'success');
        await loadAchievements();
    } catch (error) {
        console.error('Achievement save error:', error);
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
    [loadSubjects, document.getElementById('studentSubjectsList')],
    [loadAssignments, document.getElementById('assignmentsList')],
    [loadAttendance, document.getElementById('attendanceTable')],
    [loadResults, document.getElementById('resultsTable')]
];

updateStudentDate();
window.setInterval(updateStudentDate, 60_000);

Promise.all(dashboardTasks.map(async ([load, container]) => {
    try {
        await load();
    } catch (error) {
        console.error('Student dashboard data error:', error);
        container.textContent = error.message || 'Unable to load this section.';
        if (load === loadAttendance) {
            document.getElementById('studentAttendanceRate').textContent = 'Unavailable';
            document.getElementById('studentAttendanceSummary').textContent =
                'Attendance data is currently unavailable.';
            updateStudentChartState(
                'studentAttendanceChart',
                'studentAttendanceChartState',
                error.message || 'Attendance data is currently unavailable.'
            );
        } else if (load === loadResults) {
            document.getElementById('studentResultsCount').textContent = 'Unavailable';
            updateStudentChartState(
                'studentResultsChart',
                'studentResultsChartState',
                error.message || 'Results data is currently unavailable.'
            );
        } else if (load === loadAssignments) {
            document.getElementById('studentAssignmentsCount').textContent = 'Unavailable';
        } else if (load === loadAchievements) {
            document.getElementById('studentAchievementsCount').textContent = 'Unavailable';
        }
    }
}));
