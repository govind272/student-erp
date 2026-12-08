const API = 'http://localhost:5000';

document.addEventListener('DOMContentLoaded', async () => {
    // 1. Auth check
    const token = localStorage.getItem('token');
    const facultyName = localStorage.getItem('facultyName') || 'Faculty';

    if (!token) {
        window.location.href = 'faculty-login.html';
        return;
    }

    // 2. Welcome message
    const profileEl = document.getElementById('facultyName');
    const welcomeEl = document.getElementById('welcomeText');
    if (profileEl) profileEl.innerText = `👤 ${facultyName}`;
    if (welcomeEl) welcomeEl.innerText = `Welcome, ${facultyName} 👋`;

    // 3. Load stats
    try {
        const res = await fetch(`${API}/faculty-dashboard/stats`, {
            headers: { 'Authorization': `Bearer ${token}` }
        });

        if (res.status === 401 || res.status === 403) {
            localStorage.removeItem('token');
            localStorage.removeItem('adminToken');
            localStorage.removeItem('studentToken');
            localStorage.removeItem('facultyName');
            localStorage.removeItem('facultyId');
            window.location.href = 'faculty-login.html';
            return;
        }

        if (!res.ok) {
            throw new Error(`Failed to load dashboard stats (${res.status})`);
        }

        const data = await res.json();

        document.getElementById('totalSubjects').innerText = data.totalSubjects ?? 0;
        document.getElementById('totalStudents').innerText = data.totalStudents ?? 0;
        document.getElementById('todayClasses').innerText = data.todayClasses ?? 0;
        document.getElementById('pendingAttendance').innerText = data.pendingAttendance ?? 0;

    } catch (err) {
        console.error('Stats load error:', err);
    }

    // 4. Logout
    const logoutBtn = document.getElementById('logoutBtn');
    if (logoutBtn) {
        logoutBtn.addEventListener('click', () => {
            localStorage.removeItem('token');
            localStorage.removeItem('adminToken');
            localStorage.removeItem('studentToken');
            localStorage.removeItem('facultyName');
            localStorage.removeItem('facultyId');
            window.location.href = 'faculty-login.html';
        });
    }
});