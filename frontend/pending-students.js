const tableBody = document.getElementById('pendingStudentsTable');

function appendCell(row, value) {
    const cell = document.createElement('td');
    cell.textContent = value === null || value === undefined ? '' : String(value);
    row.appendChild(cell);
}

async function loadPendingStudents() {
    try {
        const response = await apiFetch('/pending-students');
        const students = await response.json();
        if (!response.ok) {
            throw new Error(students.message || 'Unable to load pending students');
        }

        tableBody.replaceChildren();
        if (students.length === 0) {
            const row = document.createElement('tr');
            const cell = document.createElement('td');
            cell.colSpan = 8;
            cell.className = 'empty-state';
            cell.textContent = 'No pending student registrations';
            row.appendChild(cell);
            tableBody.appendChild(row);
            return;
        }

        students.forEach((student) => {
            const row = document.createElement('tr');
            [
                student.student_id,
                student.name,
                student.enrollment_no,
                student.email,
                student.branch,
                student.semester,
                student.username
            ].forEach((value) => appendCell(row, value));

            const actions = document.createElement('td');
            const approveButton = document.createElement('button');
            approveButton.type = 'button';
            approveButton.textContent = 'Approve';
            approveButton.addEventListener('click', () => updateStudentStatus(
                student.user_id,
                'approve'
            ));

            const rejectButton = document.createElement('button');
            rejectButton.type = 'button';
            rejectButton.textContent = 'Reject';
            rejectButton.addEventListener('click', () => updateStudentStatus(
                student.user_id,
                'reject'
            ));
            actions.append(approveButton, rejectButton);
            row.appendChild(actions);
            tableBody.appendChild(row);
        });
    } catch (error) {
        console.error('Pending students load error:', error);
        tableBody.textContent = error.message;
    }
}

async function updateStudentStatus(userId, action) {
    const approved = action === 'approve';
    const prompt = approved
        ? 'Are you sure you want to approve this student?'
        : 'Are you sure you want to reject this student?';
    if (!confirm(prompt)) return;

    try {
        const response = await apiFetch(
            `/${action}-student/${encodeURIComponent(userId)}`,
            { method: 'PUT' }
        );
        const data = await response.json();
        if (!response.ok) {
            throw new Error(data.message || `Unable to ${action} student`);
        }
        alert(data.message);
        await loadPendingStudents();
    } catch (error) {
        console.error(`Student ${action} error:`, error);
        alert(error.message || `Unable to ${action} student`);
    }
}

loadPendingStudents();
