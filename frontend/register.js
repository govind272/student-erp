const registerForm = document.getElementById("registerForm");

registerForm.addEventListener("submit", async function (e) {

    e.preventDefault();

    const name = document.getElementById("name").value;
    const enrollment_no = document.getElementById("enrollment_no").value;
    const email = document.getElementById("email").value;
    const phone = document.getElementById("phone").value;
    const branch = document.getElementById("branch").value;
    const semester = document.getElementById("semester").value;
    const username = document.getElementById("username").value;
    const password = document.getElementById("password").value;

    const studentData = {
        name,
        enrollment_no,
        email,
        phone,
        branch,
        semester,
        username,
        password
    };

    try {

        const response = await fetch(`${window.ERP_CONFIG.apiBaseUrl}/register`, {
            method: "POST",

            headers: {
                "Content-Type": "application/json"
            },

            body: JSON.stringify(studentData)
        });

        const data = await response.json();

        if (response.ok) {

            alert(data.message);

            registerForm.reset();

            // Login page par redirect
            window.location.href = "login.html";

        } else {

            alert(data.message || "Registration failed!");

        }

    } catch (error) {

        console.error(error);

        alert("Server se connection nahi ho paya!");

    }

});