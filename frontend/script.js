const API = window.ERP_CONFIG.apiBaseUrl;
const form = document.getElementById('loginForm');

form.addEventListener('submit', async function (e) {
    e.preventDefault();

    const username = document.getElementById('username').value.trim();
    const password = document.getElementById('password').value;
    const message = document.getElementById('loginMessage');
    const button = document.getElementById('loginButton');
    message.textContent = '';

    if (!username || !password) {
        message.textContent = 'Please enter username and password.';
        return;
    }

    button.disabled = true;
    button.textContent = 'Signing in...';

    try {
        const response = await fetch(`${API}/auth/login`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ username, password })
        });
        const data = await response.json();

        if (!response.ok) {
            message.textContent = data.message || 'Login failed.';
            return;
        }

        localStorage.removeItem('adminToken');
        localStorage.removeItem('studentToken');
        localStorage.removeItem('token');
        localStorage.removeItem('adminName');
        localStorage.removeItem('studentName');
        localStorage.removeItem('facultyName');
        localStorage.removeItem('facultyId');

        if (data.role === 'admin') {
            localStorage.setItem('adminToken', data.token);
            localStorage.setItem('adminName', data.name);
            window.location.href = 'dashboard.html';
        } else if (data.role === 'student') {
            localStorage.setItem('studentToken', data.token);
            localStorage.setItem('studentName', data.name);
            window.location.href = 'student-dashboard.html';
        } else {
            message.textContent = 'This account cannot use the general login.';
        }
    } catch (error) {
        console.error('Login request failed:', error);
        message.textContent = 'Unable to reach the server. Please try again.';
    } finally {
        button.disabled = false;
        button.textContent = 'Login';
    }
});