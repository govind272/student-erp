const tableBody = document.getElementById("pendingStudentsTable");

async function loadPendingStudents() {
    try {
        const response = await fetch(
            "http://localhost:5000/pending-students"
        );

        const students = await response.json();

        tableBody.innerHTML = "";

        if (students.length === 0) {
            tableBody.innerHTML = `
                <tr>
                    <td colspan="8" style="text-align:center;">
                        No pending student registrations
                    </td>
                </tr>
            `;
            return;
        }

        students.forEach((student) => {
            tableBody.innerHTML += `
                <tr>
                    <td>${student.student_id}</td>
                    <td>${student.name}</td>
                    <td>${student.enrollment_no}</td>
                    <td>${student.email}</td>
                    <td>${student.branch}</td>
                    <td>${student.semester}</td>
                    <td>${student.username}</td>

                    <td>
                        <button onclick="approveStudent(${student.user_id})">
                            Approve
                        </button>

                        <button onclick="rejectStudent(${student.user_id})">
                            Reject
                        </button>
                    </td>
                </tr>
            `;
        });

    } catch (error) {
        console.error("Error:", error);
    }
}

loadPendingStudents();
async function approveStudent(userId) {

    const confirmApprove = confirm(
        "Are you sure you want to approve this student?"
    );

    if (!confirmApprove) return;

    try {

        const response = await fetch(
            `http://localhost:5000/approve-student/${userId}`,
            {
                method: "PUT"
            }
        );

        const data = await response.json();

        alert(data.message);

        // List refresh
        loadPendingStudents();

    } catch (error) {

        console.error(error);
        alert("Something went wrong!");

    }
}


async function rejectStudent(userId) {

    const confirmReject = confirm(
        "Are you sure you want to reject this student?"
    );

    if (!confirmReject) return;

    try {

        const response = await fetch(
            `http://localhost:5000/reject-student/${userId}`,
            {
                method: "PUT"
            }
        );

        const data = await response.json();

        alert(data.message);

        // List refresh
        loadPendingStudents();

    } catch (error) {

        console.error(error);
        alert("Something went wrong!");

    }
}