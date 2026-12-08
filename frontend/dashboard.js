async function loadDashboardStats() {
    try {
        const response = await apiFetch('/dashboard/stats');
        const stats = await response.json();
        if (!response.ok) {
            throw new Error(stats.message || 'Unable to load dashboard statistics');
        }

        document.getElementById('totalStudents').textContent = stats.totalStudents ?? 0;
        document.getElementById('totalFaculty').textContent = stats.totalFaculty ?? 0;
        document.getElementById('totalSubjects').textContent = stats.totalSubjects ?? 0;
        document.getElementById('pendingStudentCount').textContent = stats.pendingStudents ?? 0;

        const adminName = localStorage.getItem('adminName');
        if (adminName) {
            document.getElementById('adminProfile').textContent = `👤 ${adminName}`;
        }
    } catch (error) {
        console.error('Dashboard stats error:', error);
    }
}

loadDashboardStats();
