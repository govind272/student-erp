const ERP_API = window.ERP_CONFIG.apiBaseUrl;

function apiFetch(path, options = {}) {
    const token = localStorage.getItem('adminToken');
    if (!token) {
        window.location.href = 'login.html';
        return Promise.reject(new Error('Please sign in as an administrator'));
    }

    const headers = new Headers(options.headers || {});
    headers.set('Authorization', `Bearer ${token}`);

    return fetch(path.startsWith('http') ? path : `${ERP_API}${path}`, {
        ...options,
        headers
    }).then((response) => {
        if (response.status === 401 || response.status === 403) {
            localStorage.removeItem('adminToken');
            localStorage.removeItem('adminName');
            localStorage.removeItem('studentToken');
            localStorage.removeItem('studentName');
            localStorage.removeItem('token');
            localStorage.removeItem('facultyName');
            localStorage.removeItem('facultyId');
            window.location.href = 'login.html';
        }
        return response;
    });
}

document.addEventListener('DOMContentLoaded', () => {
    document.querySelectorAll('.logout').forEach((button) => {
        button.addEventListener('click', () => {
            localStorage.removeItem('adminToken');
            localStorage.removeItem('adminName');
            localStorage.removeItem('studentToken');
            localStorage.removeItem('studentName');
            localStorage.removeItem('token');
            localStorage.removeItem('facultyName');
            localStorage.removeItem('facultyId');
            window.location.href = 'login.html';
        });
    });
});
