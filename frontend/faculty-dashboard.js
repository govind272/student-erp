'use strict';

const FACULTY_API = window.ERP_CONFIG.apiBaseUrl;
const facultyCharts = {};
let facultyToastTimer;

async function facultyRequest(path) {
    const token = localStorage.getItem('token');
    if (!token) {
        window.location.href = 'faculty-login.html';
        throw new Error('Please sign in as faculty');
    }

    const response = await fetch(`${FACULTY_API}${path}`, {
        headers: { Authorization: `Bearer ${token}` }
    });
    const data = await response.json();

    if (response.status === 401 || response.status === 403) {
        ['token', 'adminToken', 'adminName', 'studentToken', 'studentName', 'facultyName', 'facultyId']
            .forEach((key) => localStorage.removeItem(key));
        window.location.href = 'faculty-login.html';
    }
    if (!response.ok) {
        throw new Error(data.message || `Request failed (${response.status})`);
    }
    return data;
}

function showFacultyToast(message, type = 'error') {
    const toast = document.getElementById('facultyDashboardToast');
    if (!toast) return;
    window.clearTimeout(facultyToastTimer);
    toast.textContent = message;
    toast.dataset.type = type;
    toast.classList.add('is-visible');
    facultyToastTimer = window.setTimeout(() => {
        toast.classList.remove('is-visible');
    }, 4200);
}

function formatFacultyDate(date, options) {
    return date.toLocaleDateString(undefined, options);
}

function updateFacultyDate() {
    const now = new Date();
    document.getElementById('facultyDashboardDate').textContent =
        formatFacultyDate(now, { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' });
    document.getElementById('facultyDashboardTime').textContent =
        now.toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' });
    document.getElementById('facultyTodayLabel').textContent =
        formatFacultyDate(now, { weekday: 'long' });
    document.getElementById('facultyScheduleDay').textContent =
        `Your ${formatFacultyDate(now, { weekday: 'long' })} schedule`;
}

function updateFacultyName() {
    const facultyName = localStorage.getItem('facultyName') || 'Faculty';
    document.getElementById('welcomeText').textContent = facultyName;
}

function updateFacultyStats(stats) {
    document.getElementById('totalSubjects').textContent =
        Number(stats.totalSubjects ?? 0).toLocaleString();
    document.getElementById('totalStudents').textContent =
        Number(stats.totalStudents ?? 0).toLocaleString();
    document.getElementById('todayClasses').textContent =
        Number(stats.todayClasses ?? 0).toLocaleString();
    document.getElementById('pendingAttendance').textContent =
        Number(stats.pendingAttendance ?? 0).toLocaleString();
}

function setFacultyChartState(canvasId, stateId, message) {
    const canvas = document.getElementById(canvasId);
    const state = document.getElementById(stateId);
    if (facultyCharts[canvasId]) {
        facultyCharts[canvasId].destroy();
        delete facultyCharts[canvasId];
    }
    canvas.hidden = Boolean(message);
    state.hidden = !message;
    state.textContent = message || '';
}

function createFacultyChart(canvasId, stateId, config) {
    if (typeof Chart === 'undefined') {
        setFacultyChartState(canvasId, stateId, 'Charts could not be loaded. Check frontend dependencies.');
        return;
    }
    setFacultyChartState(canvasId, stateId, '');
    facultyCharts[canvasId] = new Chart(document.getElementById(canvasId), config);
}

function normalizeDepartment(branch) {
    const department = String(branch || '').trim().toUpperCase();
    if (!department) return 'Unassigned';
    if (department === 'CSE') return 'IT';
    if (department === 'ECE') return 'CE';
    return department;
}

function renderFacultyWeeklySchedule(timetable) {
    const weekdays = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
    const classesByDay = new Map(weekdays.map((day) => [day, 0]));
    (timetable || []).forEach((item) => {
        const day = weekdays.find((candidate) =>
            candidate.toLowerCase() === String(item.day_of_week || '').toLowerCase()
        );
        if (day) classesByDay.set(day, classesByDay.get(day) + 1);
    });

    if (![...classesByDay.values()].some((count) => count > 0)) {
        setFacultyChartState(
            'facultyWeeklyScheduleChart',
            'facultyWeeklyScheduleState',
            'No classes are listed in your timetable yet.'
        );
        return;
    }

    createFacultyChart('facultyWeeklyScheduleChart', 'facultyWeeklyScheduleState', {
        type: 'bar',
        data: {
            labels: weekdays.map((day) => day.slice(0, 3)),
            datasets: [{
                label: 'Scheduled classes',
                data: weekdays.map((day) => classesByDay.get(day)),
                backgroundColor: weekdays.map((day) =>
                    day === new Date().toLocaleDateString('en-US', { weekday: 'long' })
                        ? '#3157c8'
                        : '#9fb3ee'
                ),
                borderRadius: 6,
                maxBarThickness: 36
            }]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            plugins: { legend: { display: false } },
            scales: {
                x: { grid: { display: false }, ticks: { color: '#728099' } },
                y: {
                    beginAtZero: true,
                    grid: { color: '#edf1f7' },
                    ticks: { color: '#728099', precision: 0 }
                }
            }
        }
    });
}

function renderFacultySubjectsChart(subjects) {
    const byDepartment = new Map();
    (subjects || []).forEach((subject) => {
        const department = normalizeDepartment(subject.branch);
        byDepartment.set(department, (byDepartment.get(department) || 0) + 1);
    });
    if (!byDepartment.size) {
        setFacultyChartState(
            'facultySubjectsChart',
            'facultySubjectsState',
            'No subjects have been assigned to your account yet.'
        );
        return;
    }

    const palette = ['#3157c8', '#16a7a1', '#f0a441', '#8e69d3', '#ec7488', '#78909c'];
    const labels = [...byDepartment.keys()];
    createFacultyChart('facultySubjectsChart', 'facultySubjectsState', {
        type: 'doughnut',
        data: {
            labels,
            datasets: [{
                data: labels.map((label) => byDepartment.get(label)),
                backgroundColor: labels.map((_, index) => palette[index % palette.length]),
                borderWidth: 0,
                hoverOffset: 4
            }]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            cutout: '66%',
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
            }
        }
    });
}

function formatFacultyTime(value) {
    if (!value) return 'Time unavailable';
    const parts = String(value).split(':').map(Number);
    if (parts.length < 2 || parts.some((part) => !Number.isFinite(part))) {
        return String(value);
    }
    const date = new Date();
    date.setHours(parts[0], parts[1], 0, 0);
    return date.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' });
}

function renderTodaySchedule(timetable) {
    const container = document.getElementById('facultyTodaySchedule');
    const today = new Date().toLocaleDateString('en-US', { weekday: 'long' }).toLowerCase();
    const todaysClasses = (timetable || [])
        .filter((item) => String(item.day_of_week || '').toLowerCase() === today)
        .sort((first, second) =>
            String(first.start_time || '').localeCompare(String(second.start_time || ''))
        );
    container.replaceChildren();

    if (!todaysClasses.length) {
        const state = document.createElement('p');
        state.className = 'dashboard-inline-state';
        state.textContent = 'No classes are scheduled for today.';
        container.appendChild(state);
        return;
    }

    todaysClasses.forEach((item) => {
        const row = document.createElement('article');
        row.className = 'portal-schedule-item';
        const time = document.createElement('span');
        time.className = 'portal-schedule-time';
        time.textContent = `${formatFacultyTime(item.start_time)}–${formatFacultyTime(item.end_time)}`;
        const info = document.createElement('div');
        info.className = 'portal-schedule-info';
        const title = document.createElement('strong');
        title.textContent = `${item.subject_code || ''} ${item.subject_name || ''}`.trim() || 'Class';
        const details = document.createElement('small');
        details.textContent = [
            item.room_no ? `Room ${item.room_no}` : '',
            normalizeDepartment(item.branch),
            item.year ? `Year ${item.year}` : ''
        ].filter(Boolean).join(' · ');
        info.append(title, details);
        row.append(time, info);
        container.appendChild(row);
    });
}

function renderFacultySubjects(subjects) {
    const container = document.getElementById('facultySubjectList');
    container.replaceChildren();
    if (!subjects.length) {
        const state = document.createElement('p');
        state.className = 'dashboard-inline-state';
        state.textContent = 'No subjects are assigned to your faculty account yet.';
        container.appendChild(state);
        return;
    }

    subjects.slice(0, 5).forEach((subject) => {
        const row = document.createElement('a');
        row.className = 'portal-subject-item';
        row.href = 'faculty-academics.html#students';
        const icon = document.createElement('span');
        icon.className = 'portal-subject-code';
        icon.textContent = subject.subject_code || 'SUB';
        const copy = document.createElement('span');
        copy.className = 'portal-subject-copy';
        const title = document.createElement('strong');
        title.textContent = subject.subject_name || 'Untitled subject';
        const details = document.createElement('small');
        details.textContent = `${normalizeDepartment(subject.branch)} · Semester ${subject.semester || '—'}`;
        copy.append(title, details);
        row.append(icon, copy);
        container.appendChild(row);
    });
}

function formatActivityDate(value) {
    if (!value) return 'Date unavailable';
    const date = new Date(value);
    return Number.isNaN(date.getTime())
        ? 'Date unavailable'
        : date.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
}

function renderFacultyUpdates(assignments, notices) {
    const activities = [];
    (assignments || []).forEach((assignment) => activities.push({
        kind: 'assignment',
        icon: '📌',
        title: 'Assignment created',
        detail: `${assignment.subject_code || ''} ${assignment.title || ''}`.trim(),
        date: assignment.created_at || assignment.due_date
    }));
    (notices || []).forEach((notice) => activities.push({
        kind: 'notice',
        icon: '📢',
        title: 'College notice',
        detail: notice.title || 'Untitled notice',
        date: notice.posted_date
    }));
    activities.sort((first, second) =>
        new Date(second.date || 0).getTime() - new Date(first.date || 0).getTime()
    );

    const container = document.getElementById('facultyRecentUpdates');
    container.replaceChildren();
    if (!activities.length) {
        const state = document.createElement('p');
        state.className = 'dashboard-inline-state';
        state.textContent = 'No recent assignments or notices are available.';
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
        date.textContent = formatActivityDate(activity.date);
        row.append(icon, copy, date);
        container.appendChild(row);
    });
}

function renderFacultySectionError(id, message) {
    const container = document.getElementById(id);
    if (!container) return;
    const state = document.createElement('p');
    state.className = 'dashboard-inline-state';
    state.textContent = message;
    container.replaceChildren(state);
}

async function loadFacultyDashboard() {
    const name = localStorage.getItem('facultyName');
    if (!localStorage.getItem('token')) {
        window.location.href = 'faculty-login.html';
        return;
    }
    document.getElementById('welcomeText').textContent = name || 'Faculty';
    updateFacultyDate();
    window.setInterval(updateFacultyDate, 60_000);

    const requests = await Promise.allSettled([
        facultyRequest('/faculty-dashboard/stats'),
        facultyRequest('/faculty-academics/subjects'),
        facultyRequest('/faculty-academics/timetable'),
        facultyRequest('/faculty-academics/assignments'),
        facultyRequest('/faculty-academics/notices')
    ]);

    const [statsResult, subjectsResult, timetableResult, assignmentsResult, noticesResult] = requests;
    if (statsResult.status === 'fulfilled') {
        updateFacultyStats(statsResult.value);
    } else {
        console.error('Faculty dashboard stats error:', statsResult.reason);
        ['totalSubjects', 'totalStudents', 'todayClasses', 'pendingAttendance']
            .forEach((id) => { document.getElementById(id).textContent = '—'; });
        showFacultyToast(statsResult.reason.message || 'Unable to load faculty dashboard totals.');
    }

    const subjects = subjectsResult.status === 'fulfilled'
        ? subjectsResult.value
        : [];
    if (subjectsResult.status === 'fulfilled') {
        renderFacultySubjects(subjects);
        renderFacultySubjectsChart(subjects);
    } else {
        console.error('Faculty subjects error:', subjectsResult.reason);
        renderFacultySectionError('facultySubjectList', subjectsResult.reason.message);
        setFacultyChartState('facultySubjectsChart', 'facultySubjectsState', 'Subject data is unavailable.');
    }

    const timetable = timetableResult.status === 'fulfilled'
        ? timetableResult.value
        : [];
    if (timetableResult.status === 'fulfilled') {
        renderTodaySchedule(timetable);
        renderFacultyWeeklySchedule(timetable);
    } else {
        console.error('Faculty timetable error:', timetableResult.reason);
        renderFacultySectionError('facultyTodaySchedule', timetableResult.reason.message);
        setFacultyChartState('facultyWeeklyScheduleChart', 'facultyWeeklyScheduleState', 'Timetable data is unavailable.');
    }

    const assignments = assignmentsResult.status === 'fulfilled'
        ? assignmentsResult.value
        : [];
    const notices = noticesResult.status === 'fulfilled'
        ? noticesResult.value
        : [];
    if (assignmentsResult.status === 'rejected') {
        console.error('Faculty assignments error:', assignmentsResult.reason);
    }
    if (noticesResult.status === 'rejected') {
        console.error('Faculty notices error:', noticesResult.reason);
    }
    renderFacultyUpdates(assignments, notices);
}

document.getElementById('logoutBtn').addEventListener('click', () => {
    ['token', 'adminToken', 'adminName', 'studentToken', 'studentName', 'facultyName', 'facultyId']
        .forEach((key) => localStorage.removeItem(key));
    window.location.href = 'faculty-login.html';
});

loadFacultyDashboard();
