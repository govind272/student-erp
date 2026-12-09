const API = window.ERP_CONFIG.apiBaseUrl;

document.getElementById('loginForm').addEventListener('submit', async (e) => {
    e.preventDefault();

    const username = document.getElementById('username').value.trim();
    const password = document.getElementById('password').value;
    const errorMsg = document.getElementById('errorMsg');
    const loginBtn = document.getElementById('loginBtn');

    errorMsg.innerText = '';

    if (!username || !password) {
        errorMsg.innerText = 'Please enter username and password';
        return;
    }

    // Button disable + loading
    loginBtn.disabled = true;
    loginBtn.innerText = '⏳ Logging in...';

    try {
        const res = await fetch(`${API}/faculty-auth/login`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ username, password })
        });

        const data = await res.json();

        if (!res.ok) {
            errorMsg.innerText = data.message || 'Login failed';
            loginBtn.disabled = false;
            loginBtn.innerText = '🔐 Login';
            return;
        }

        // Token + name save karo
        localStorage.removeItem('adminToken');
        localStorage.removeItem('studentToken');
        localStorage.removeItem('adminName');
        localStorage.removeItem('studentName');
        localStorage.setItem('token', data.token);
        localStorage.setItem('facultyName', data.faculty.name);
        localStorage.setItem('facultyId', data.faculty.faculty_id);

        // Dashboard pe redirect
        window.location.href = 'faculty-dashboard.html';

    } catch (err) {
        console.error(err);
        errorMsg.innerText = 'Server error. Please try again.';
        loginBtn.disabled = false;
        loginBtn.innerText = '🔐 Login';
    }
});