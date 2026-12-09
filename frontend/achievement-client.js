function getAchievementToken() {
    return localStorage.getItem('studentToken') ||
        localStorage.getItem('adminToken') ||
        localStorage.getItem('token');
}

async function downloadAchievementCertificate(achievementId) {
    const token = getAchievementToken();
    if (!token) {
        window.location.href = 'login.html';
        throw new Error('Please sign in to download this certificate');
    }

    const response = await fetch(
        `${window.ERP_CONFIG.apiBaseUrl}/achievements/${encodeURIComponent(achievementId)}/certificate`,
        { headers: { Authorization: `Bearer ${token}` } }
    );
    if (!response.ok) {
        let message = 'Unable to download certificate';
        try {
            const data = await response.json();
            message = data.message || message;
        } catch (error) {
            if (response.status < 500) {
                message = `Download failed (${response.status})`;
            }
        }
        throw new Error(message);
    }

    const file = await response.blob();
    const objectUrl = URL.createObjectURL(file);
    const link = document.createElement('a');
    link.href = objectUrl;
    link.download = 'certificate.pdf';
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.setTimeout(() => URL.revokeObjectURL(objectUrl), 30000);
}
