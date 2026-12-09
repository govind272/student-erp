const ACHIEVEMENTS_API = `${window.ERP_CONFIG.apiBaseUrl}/achievements`;
const tableBody = document.getElementById('achievementTable');
const statusMessage = document.getElementById('achievementStatus');
const adminToken = localStorage.getItem('adminToken');
const facultyToken = localStorage.getItem('token');
const isAdmin = Boolean(adminToken);
const token = adminToken || facultyToken;

function clearStaffSession() {
    localStorage.removeItem('adminToken');
    localStorage.removeItem('adminName');
    localStorage.removeItem('token');
    localStorage.removeItem('facultyName');
    localStorage.removeItem('facultyId');
}

function appendCell(row, value, className) {
    const cell = document.createElement('td');
    cell.textContent = value === null || value === undefined || value === ''
        ? '-'
        : String(value);
    if (className) cell.className = className;
    row.appendChild(cell);
    return cell;
}

function setStatus(message, type) {
    statusMessage.textContent = message;
    statusMessage.classList.remove('error');
    if (type) statusMessage.classList.add(type);
}

function addEvidence(row, achievement) {
    const cell = document.createElement('td');
    const actions = document.createElement('div');
    actions.className = 'evidence-actions';
    let hasEvidence = false;

    if (achievement.certificate_link) {
        try {
            const certificateUrl = new URL(achievement.certificate_link);
            if (['http:', 'https:'].includes(certificateUrl.protocol)) {
                const link = document.createElement('a');
                link.href = certificateUrl.toString();
                link.target = '_blank';
                link.rel = 'noopener noreferrer';
                link.textContent = 'Open certificate link';
                actions.appendChild(link);
                hasEvidence = true;
            }
        } catch (error) {
            console.error('Invalid stored certificate link:', error);
        }
    }

    if (achievement.has_certificate) {
        const button = document.createElement('button');
        button.type = 'button';
        button.className = 'certificate-download';
        button.textContent = 'Download PDF';
        button.addEventListener('click', async () => {
            try {
                await downloadAchievementCertificate(achievement.achievement_id);
            } catch (error) {
                setStatus(error.message, 'error');
            }
        });
        actions.appendChild(button);
        hasEvidence = true;
    }

    if (!hasEvidence) actions.textContent = 'No attachment';
    cell.appendChild(actions);
    row.appendChild(cell);
}

async function loadAchievements() {
    if (!token) {
        window.location.href = 'login.html';
        return;
    }

    try {
        const response = await fetch(ACHIEVEMENTS_API, {
            headers: { Authorization: `Bearer ${token}` }
        });
        const data = await response.json();
        if (response.status === 401 || response.status === 403) {
            clearStaffSession();
            window.location.href = isAdmin ? 'login.html' : 'faculty-login.html';
            return;
        }
        if (!response.ok) {
            throw new Error(data.message || 'Unable to load achievements');
        }

        tableBody.replaceChildren();
        if (data.length === 0) {
            const row = document.createElement('tr');
            const cell = document.createElement('td');
            cell.colSpan = 6;
            cell.className = 'empty-state';
            cell.textContent = 'No student achievements have been submitted yet.';
            row.appendChild(cell);
            tableBody.appendChild(row);
            setStatus('', null);
            return;
        }

        data.forEach((achievement) => {
            const row = document.createElement('tr');
            appendCell(row, `${achievement.student_name} (${achievement.enrollment_no})`);
            appendCell(row, achievement.title);
            appendCell(row, achievement.category);
            appendCell(row, String(achievement.achievement_date).slice(0, 10));
            appendCell(row, achievement.description, 'description-cell');
            addEvidence(row, achievement);
            tableBody.appendChild(row);
        });
        setStatus(`${data.length} achievement(s)`, null);
    } catch (error) {
        console.error('Achievement list error:', error);
        tableBody.replaceChildren();
        setStatus(error.message || 'Unable to load achievements', 'error');
    }
}

if (isAdmin) {
    document.getElementById('dashboardLink').href = 'dashboard.html';
    document.getElementById('dashboardLink').textContent = '🏠 Admin Dashboard';
    document.getElementById('staffProfile').textContent =
        `👤 ${localStorage.getItem('adminName') || 'Admin'}`;
} else {
    document.getElementById('dashboardLink').href = 'faculty-dashboard.html';
    document.getElementById('dashboardLink').textContent = '🏠 Faculty Dashboard';
    document.getElementById('staffProfile').textContent =
        `👤 ${localStorage.getItem('facultyName') || 'Faculty'}`;
}

document.getElementById('achievementLogout').addEventListener('click', () => {
    clearStaffSession();
    window.location.href = isAdmin ? 'login.html' : 'faculty-login.html';
});

loadAchievements();
