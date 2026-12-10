'use strict';

const dashboardCharts = {};
let toastTimer;

function showToast(message, type = 'success') {
    const toast = document.getElementById('dashboardToast');
    if (!toast) return;

    window.clearTimeout(toastTimer);
    toast.textContent = message;
    toast.dataset.type = type;
    toast.classList.add('is-visible');
    toastTimer = window.setTimeout(() => {
        toast.classList.remove('is-visible');
    }, 4200);
}

async function requestDashboardData(path, options = {}) {
    const response = await apiFetch(path, options);
    const data = await response.json();
    if (!response.ok) {
        throw new Error(data.message || `Unable to load ${path}`);
    }
    return data;
}

function displayCount(value) {
    const count = Number(value);
    return Number.isFinite(count) ? count.toLocaleString() : '—';
}

function displayDepartment(value) {
    const department = String(value || '').trim().toUpperCase();
    if (!department) return 'Unassigned';
    if (department === 'CSE') return 'IT';
    if (department === 'ECE') return 'CE';
    return department;
}

function formatDate(value, options = { dateStyle: 'medium' }) {
    if (!value) return 'Date unavailable';
    const date = new Date(value);
    return Number.isNaN(date.getTime())
        ? 'Date unavailable'
        : date.toLocaleDateString(undefined, options);
}

function updateGreetingAndDate() {
    const adminName = localStorage.getItem('adminName') || 'Admin';
    document.getElementById('adminGreetingName').textContent = adminName;
    document.getElementById('dashboardDate').textContent = new Date()
        .toLocaleDateString(undefined, {
            weekday: 'short',
            month: 'short',
            day: 'numeric',
            year: 'numeric'
        });
    document.getElementById('dashboardTime').textContent = new Date()
        .toLocaleTimeString(undefined, {
            hour: '2-digit',
            minute: '2-digit'
        });
}

async function loadDashboardStats() {
    try {
        const stats = await requestDashboardData('/dashboard/stats');
        document.getElementById('totalStudents').textContent = displayCount(stats.totalStudents);
        document.getElementById('totalFaculty').textContent = displayCount(stats.totalFaculty);
        document.getElementById('totalSubjects').textContent = displayCount(stats.totalSubjects);
        document.getElementById('pendingStudentCount').textContent =
            displayCount(stats.pendingStudents);
    } catch (error) {
        console.error('Dashboard stats error:', error);
        ['totalStudents', 'totalFaculty', 'totalSubjects', 'pendingStudentCount']
            .forEach((id) => {
                document.getElementById(id).textContent = '—';
            });
        showToast(error.message || 'Dashboard totals are unavailable.', 'error');
    }
}

function setChartState(canvasId, stateId, message) {
    const canvas = document.getElementById(canvasId);
    const state = document.getElementById(stateId);
    if (dashboardCharts[canvasId]) {
        dashboardCharts[canvasId].destroy();
        delete dashboardCharts[canvasId];
    }
    canvas.hidden = Boolean(message);
    state.hidden = !message;
    state.textContent = message || '';
}

function createDashboardChart(canvasId, stateId, config) {
    if (typeof Chart === 'undefined') {
        setChartState(canvasId, stateId, 'Charts could not be loaded. Check the frontend dependencies.');
        return null;
    }

    setChartState(canvasId, stateId, '');
    const canvas = document.getElementById(canvasId);
    dashboardCharts[canvasId] = new Chart(canvas, config);
    return dashboardCharts[canvasId];
}

function monthKey(date) {
    return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`;
}

function renderEnrollmentTrend(monthlyTrend) {
    const counts = new Map((monthlyTrend || []).map((row) => [
        row.month,
        Number(row.registrations) || 0
    ]));
    const dates = [];
    for (let offset = 5; offset >= 0; offset -= 1) {
        dates.push(new Date(new Date().getFullYear(), new Date().getMonth() - offset, 1));
    }

    const labels = dates.map((date) =>
        date.toLocaleDateString(undefined, { month: 'short', year: '2-digit' })
    );
    const values = dates.map((date) => counts.get(monthKey(date)) || 0);

    createDashboardChart('enrollmentTrendChart', 'enrollmentTrendState', {
        type: 'line',
        data: {
            labels,
            datasets: [{
                label: 'New registrations',
                data: values,
                borderColor: '#3157c8',
                backgroundColor: 'rgba(49, 87, 200, 0.13)',
                fill: true,
                tension: 0.36,
                pointRadius: 3,
                pointHoverRadius: 5,
                pointBackgroundColor: '#3157c8',
                borderWidth: 2.5
            }]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            plugins: {
                legend: { display: false },
                tooltip: { intersect: false, mode: 'index' }
            },
            scales: {
                x: {
                    grid: { display: false },
                    ticks: { color: '#728099', maxRotation: 0 }
                },
                y: {
                    beginAtZero: true,
                    grid: { color: '#edf1f7' },
                    ticks: { color: '#728099', precision: 0 }
                }
            }
        }
    });
}

function renderAttendance(overview) {
    const total = Number(overview.totalClasses);
    const attended = Number(overview.attendedClasses);
    const summary = document.getElementById('attendanceSummary');

    if (!Number.isFinite(total) || total <= 0) {
        setChartState(
            'attendanceOverviewChart',
            'attendanceOverviewState',
            'No attendance has been recorded yet.'
        );
        summary.textContent = 'Attendance totals are not available.';
        return;
    }
    if (!Number.isFinite(attended) || attended < 0 || attended > total) {
        setChartState(
            'attendanceOverviewChart',
            'attendanceOverviewState',
            'Recorded attendance totals are inconsistent.'
        );
        summary.textContent = 'Please review the attendance records.';
        return;
    }

    const absent = total - attended;
    const rate = Number(overview.attendanceRate);
    summary.textContent = `${rate.toFixed(1)}% attendance · ${displayCount(attended)} present of ${displayCount(total)} recorded classes`;
    createDashboardChart('attendanceOverviewChart', 'attendanceOverviewState', {
        type: 'doughnut',
        data: {
            labels: ['Present', 'Absent'],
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
                tooltip: { callbacks: {
                    label: (context) =>
                        `${context.label}: ${displayCount(context.parsed)} classes`
                } }
            }
        }
    });
}

function renderDepartments(departmentDistribution) {
    const departments = Array.isArray(departmentDistribution)
        ? departmentDistribution
        : [];
    if (!departments.length ||
        departments.every((row) => Number(row.students) <= 0)) {
        setChartState(
            'departmentDistributionChart',
            'departmentDistributionState',
            'No student department data is available.'
        );
        return;
    }

    const palette = ['#3157c8', '#16a7a1', '#f0a441', '#8e69d3', '#ec7488', '#78909c'];
    createDashboardChart('departmentDistributionChart', 'departmentDistributionState', {
        type: 'doughnut',
        data: {
            labels: departments.map((row) => displayDepartment(row.department)),
            datasets: [{
                data: departments.map((row) => Number(row.students)),
                backgroundColor: departments.map((_, index) => palette[index % palette.length]),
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
                },
                tooltip: { callbacks: {
                    label: (context) =>
                        `${context.label}: ${displayCount(context.parsed)} students`
                } }
            }
        }
    });
}

function renderAcademicPerformance(subjects) {
    const availableSubjects = Array.isArray(subjects)
        ? subjects.filter((subject) =>
            subject.averageInternalMarks !== null ||
            subject.averageExternalMarks !== null
        )
        : [];
    if (!availableSubjects.length) {
        setChartState(
            'academicPerformanceChart',
            'academicPerformanceState',
            'No subject marks have been recorded yet.'
        );
        return;
    }

    createDashboardChart('academicPerformanceChart', 'academicPerformanceState', {
        type: 'bar',
        data: {
            labels: availableSubjects.map((subject) =>
                `${subject.subjectCode || ''} ${subject.subjectName || ''}`.trim()
            ),
            datasets: [
                {
                    label: 'Internal average',
                    data: availableSubjects.map((subject) => subject.averageInternalMarks),
                    backgroundColor: '#3157c8',
                    borderRadius: 5,
                    maxBarThickness: 26
                },
                {
                    label: 'External average',
                    data: availableSubjects.map((subject) => subject.averageExternalMarks),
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
                        padding: 18,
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

function setActivityState(message) {
    const container = document.getElementById('recentActivities');
    const state = document.createElement('p');
    state.className = 'dashboard-inline-state';
    state.textContent = message;
    container.replaceChildren(state);
}

function createActivityItem(activity) {
    const item = document.createElement('article');
    item.className = 'dashboard-activity-item';

    const icon = document.createElement('span');
    icon.className = `dashboard-activity-icon dashboard-activity-${activity.type}`;
    icon.setAttribute('aria-hidden', 'true');
    icon.textContent = activity.icon;

    const copy = document.createElement('div');
    copy.className = 'dashboard-activity-copy';
    const title = document.createElement('strong');
    title.textContent = activity.title;
    const detail = document.createElement('span');
    detail.textContent = activity.detail;
    copy.append(title, detail);

    const time = document.createElement('time');
    time.textContent = formatDate(activity.date, {
        month: 'short',
        day: 'numeric'
    });
    if (activity.date) {
        const parsedDate = new Date(activity.date);
        if (!Number.isNaN(parsedDate.getTime())) time.dateTime = parsedDate.toISOString();
    }

    item.append(icon, copy, time);
    return item;
}

function renderRecentActivities(registrations, facultyAccounts, notices) {
    const activities = [];
    (registrations || []).forEach((student) => {
        const department = displayDepartment(student.branch);
        const details = [
            student.enrollmentNo,
            department,
            student.year ? `Year ${student.year}` : ''
        ].filter(Boolean).join(' · ');
        activities.push({
            type: 'student',
            icon: '🎓',
            title: 'Student registered',
            detail: details || 'Student record added',
            date: student.registrationDate,
            sortDate: new Date(student.registrationDate || 0).getTime()
        });
    });
    (facultyAccounts || []).forEach((faculty) => {
        activities.push({
            type: 'faculty',
            icon: '👩‍🏫',
            title: 'Faculty account created',
            detail: faculty.facultyName || 'Faculty account',
            date: faculty.registrationDate,
            sortDate: new Date(faculty.registrationDate || 0).getTime()
        });
    });
    (notices || []).forEach((notice) => {
        activities.push({
            type: 'notice',
            icon: '📢',
            title: 'Notice published',
            detail: notice.title || 'Untitled notice',
            date: notice.posted_date,
            sortDate: new Date(notice.posted_date || 0).getTime()
        });
    });

    activities.sort((first, second) => second.sortDate - first.sortDate);
    const container = document.getElementById('recentActivities');
    container.replaceChildren();
    if (!activities.length) {
        setActivityState('No recent registrations, faculty accounts, or notices were found.');
        return;
    }
    activities.slice(0, 5).forEach((activity) => {
        container.appendChild(createActivityItem(activity));
    });
}

async function loadAnalyticsAndActivities() {
    const [analyticsResult, noticesResult] = await Promise.allSettled([
        requestDashboardData('/dashboard/analytics'),
        requestDashboardData('/notices')
    ]);

    let analytics = null;
    let notices = [];
    if (analyticsResult.status === 'fulfilled') {
        analytics = analyticsResult.value;
        renderEnrollmentTrend(analytics.monthlyEnrollmentTrend);
        renderAttendance(analytics.attendanceOverview || {});
        renderDepartments(analytics.departmentDistribution);
        renderAcademicPerformance(analytics.academicPerformanceBySubject);
    } else {
        console.error('Dashboard analytics error:', analyticsResult.reason);
        [
            ['enrollmentTrendChart', 'enrollmentTrendState'],
            ['attendanceOverviewChart', 'attendanceOverviewState'],
            ['departmentDistributionChart', 'departmentDistributionState'],
            ['academicPerformanceChart', 'academicPerformanceState']
        ].forEach(([canvasId, stateId]) => {
            setChartState(canvasId, stateId, 'Analytics are currently unavailable.');
        });
        document.getElementById('attendanceSummary').textContent =
            'Attendance totals are not available.';
        showToast(analyticsResult.reason.message || 'Dashboard analytics are unavailable.', 'error');
    }

    if (noticesResult.status === 'fulfilled') {
        notices = Array.isArray(noticesResult.value) ? noticesResult.value : [];
    } else {
        console.error('Dashboard activity notices error:', noticesResult.reason);
        showToast(noticesResult.reason.message || 'Recent notices are unavailable.', 'error');
    }

    renderRecentActivities(
        analytics ? analytics.recentRegistrations : [],
        analytics ? analytics.recentFacultyAccounts : [],
        notices
    );
}

function renderPendingMessage(message, retry = false) {
    const body = document.getElementById('pendingApprovalsBody');
    const row = document.createElement('tr');
    const cell = document.createElement('td');
    cell.className = 'dashboard-table-state';
    cell.colSpan = 5;
    cell.textContent = message;

    if (retry) {
        const button = document.createElement('button');
        button.type = 'button';
        button.className = 'dashboard-retry-button';
        button.textContent = 'Retry';
        button.addEventListener('click', loadPendingApprovals);
        cell.append(' ', button);
    }

    row.appendChild(cell);
    body.replaceChildren(row);
}

function addApprovalAction(row, student, action) {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = `dashboard-row-action dashboard-row-${action}`;
    button.dataset.action = action;
    button.dataset.userId = String(student.user_id);
    button.textContent = action === 'approve' ? 'Approve' : 'Reject';
    button.setAttribute(
        'aria-label',
        `${action === 'approve' ? 'Approve' : 'Reject'} ${student.name || 'student'}`
    );
    row.appendChild(button);
}

function renderPendingApprovals(students) {
    const body = document.getElementById('pendingApprovalsBody');
    body.replaceChildren();
    if (!students.length) {
        renderPendingMessage('There are no student registrations awaiting approval.');
        return;
    }

    students.slice(0, 5).forEach((student) => {
        const row = document.createElement('tr');
        const studentCell = document.createElement('td');
        const studentName = document.createElement('strong');
        studentName.textContent = student.name || 'Unnamed student';
        studentCell.appendChild(studentName);

        const enrollmentCell = document.createElement('td');
        enrollmentCell.textContent = student.enrollment_no || '—';

        const departmentCell = document.createElement('td');
        const year = student.year ? `Year ${student.year}` : 'Year unavailable';
        departmentCell.textContent = `${displayDepartment(student.branch)} · ${year}`;

        const dateCell = document.createElement('td');
        dateCell.textContent = formatDate(student.registration_date);

        const actionsCell = document.createElement('td');
        actionsCell.className = 'dashboard-row-actions';
        addApprovalAction(actionsCell, student, 'approve');
        addApprovalAction(actionsCell, student, 'reject');
        row.append(studentCell, enrollmentCell, departmentCell, dateCell, actionsCell);
        body.appendChild(row);
    });
}

async function loadPendingApprovals() {
    try {
        const students = await requestDashboardData('/pending-students');
        if (!Array.isArray(students)) {
            throw new Error('Pending approvals returned an unexpected response.');
        }
        renderPendingApprovals(students);
    } catch (error) {
        console.error('Pending approvals error:', error);
        renderPendingMessage(error.message || 'Unable to load pending approvals.', true);
    }
}

async function updateStudentStatus(button) {
    const action = button.dataset.action;
    const userId = button.dataset.userId;
    if (!userId || !['approve', 'reject'].includes(action)) return;

    const verb = action === 'approve' ? 'approve' : 'reject';
    if (!window.confirm(`Are you sure you want to ${verb} this student registration?`)) {
        return;
    }

    button.disabled = true;
    try {
        const result = await requestDashboardData(
            `/${action}-student/${encodeURIComponent(userId)}`,
            { method: 'PUT' }
        );
        const outcome = action === 'approve' ? 'approved' : 'rejected';
        showToast(result.message || `Student registration ${outcome}.`);
        await Promise.all([
            loadDashboardStats(),
            loadPendingApprovals(),
            loadAnalyticsAndActivities()
        ]);
    } catch (error) {
        console.error(`Student ${action} error:`, error);
        showToast(error.message || `Unable to ${action} student registration.`, 'error');
        button.disabled = false;
    }
}

function setupApprovalActions() {
    document.getElementById('pendingApprovalsBody').addEventListener('click', (event) => {
        const button = event.target.closest('button[data-action]');
        if (button) updateStudentStatus(button);
    });
}

function showSearchMessage(container, message) {
    const state = document.createElement('p');
    state.className = 'erp-search-message';
    state.textContent = message;
    container.replaceChildren(state);
    container.hidden = false;
}

function renderGlobalSearchResults(container, results) {
    container.replaceChildren();
    if (!results.length) {
        showSearchMessage(container, 'No matching records found.');
        return;
    }

    const destinations = {
        Student: 'students.html',
        Faculty: 'faculty.html',
        Subject: 'subjects.html'
    };
    results.forEach((result) => {
        const link = document.createElement('a');
        link.className = 'erp-search-result';
        link.href = destinations[result.type] || 'dashboard.html';
        link.setAttribute('role', 'option');

        const copy = document.createElement('span');
        copy.className = 'erp-search-result-copy';
        const title = document.createElement('strong');
        title.textContent = result.title || 'Untitled record';
        const detail = document.createElement('small');
        detail.textContent = result.detail || '';
        copy.append(title, detail);

        const type = document.createElement('span');
        type.className = 'erp-search-result-type';
        type.textContent = result.type || 'Record';
        link.append(copy, type);
        container.appendChild(link);
    });
    container.hidden = false;
}

function setupGlobalSearch() {
    const search = document.querySelector('.erp-global-search');
    if (!search) return;

    const wrapper = document.createElement('div');
    wrapper.className = 'erp-search-wrap';
    search.parentNode.insertBefore(wrapper, search);
    wrapper.appendChild(search);

    const results = document.createElement('div');
    results.className = 'erp-search-results';
    results.setAttribute('role', 'listbox');
    results.setAttribute('aria-label', 'ERP search results');
    results.hidden = true;
    wrapper.appendChild(results);

    let debounce;
    let controller;
    search.addEventListener('input', () => {
        window.clearTimeout(debounce);
        if (controller) controller.abort();

        const query = search.value.trim();
        if (query.length < 2) {
            results.hidden = true;
            results.replaceChildren();
            return;
        }

        debounce = window.setTimeout(async () => {
            controller = new AbortController();
            showSearchMessage(results, 'Searching...');
            try {
                const data = await requestDashboardData(
                    `/dashboard/search?q=${encodeURIComponent(query)}`,
                    { signal: controller.signal }
                );
                renderGlobalSearchResults(results, Array.isArray(data) ? data : []);
            } catch (error) {
                if (error.name === 'AbortError') return;
                console.error('Dashboard search error:', error);
                showSearchMessage(results, error.message || 'Search is currently unavailable.');
            }
        }, 220);
    });
    search.addEventListener('focus', () => {
        if (results.childElementCount > 0) results.hidden = false;
    });
    search.addEventListener('keydown', (event) => {
        if (event.key === 'Escape') results.hidden = true;
    });
    document.addEventListener('click', (event) => {
        if (!wrapper.contains(event.target)) results.hidden = true;
    });
}

function startDashboard() {
    updateGreetingAndDate();
    setupApprovalActions();
    loadDashboardStats();
    loadPendingApprovals();
    loadAnalyticsAndActivities();
    window.setInterval(updateGreetingAndDate, 60_000);
    window.addEventListener('load', setupGlobalSearch, { once: true });
}

startDashboard();
