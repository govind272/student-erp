const studentTable = document.querySelector('tbody');
const searchInput = document.getElementById('studentSearch');
const studentDialog = document.getElementById('studentFormDialog');
const studentForm = document.getElementById('studentForm');
let students = [];

function appendCell(row, value) {
    const cell = document.createElement('td');
    cell.textContent = value === null || value === undefined ? '' : String(value);
    row.appendChild(cell);
}

function renderStudents() {
    const query = searchInput.value.trim().toLocaleLowerCase();
    const filteredStudents = students.filter((student) =>
        [
            student.name,
            student.enrollment_no,
            student.email,
            student.phone,
            student.branch,
            student.semester
        ].some((value) => String(value || '').toLocaleLowerCase().includes(query))
    );

    studentTable.replaceChildren();
    if (filteredStudents.length === 0) {
        const row = document.createElement('tr');
        const cell = document.createElement('td');
        cell.colSpan = 8;
        cell.className = 'empty-state';
        cell.textContent = query ? 'No students match your search.' : 'No approved students found.';
        row.appendChild(cell);
        studentTable.appendChild(row);
        return;
    }

    filteredStudents.forEach((student, index) => {
        const row = document.createElement('tr');
        appendCell(row, index + 1);
        appendCell(row, student.name);
        appendCell(row, student.enrollment_no);
        appendCell(row, student.email);
        appendCell(row, student.phone);
        appendCell(row, student.branch);
        appendCell(row, student.semester);

        const actions = document.createElement('td');
        const editButton = document.createElement('button');
        editButton.type = 'button';
        editButton.className = 'edit-btn';
        editButton.textContent = 'Edit';
        editButton.addEventListener('click', () => editStudent(student.student_id));

        const deleteButton = document.createElement('button');
        deleteButton.type = 'button';
        deleteButton.className = 'delete-btn';
        deleteButton.textContent = 'Delete';
        deleteButton.addEventListener('click', () => deleteStudent(student.student_id));
        actions.append(editButton, deleteButton);
        row.appendChild(actions);
        studentTable.appendChild(row);
    });
}

async function loadStudents() {
    try {
        const response = await apiFetch('/students/approved');
        if (!response.ok) throw new Error(`Unable to load students (${response.status})`);
        students = await response.json();
        renderStudents();
    } catch (error) {
        console.error('Student load error:', error);
        studentTable.textContent = error.message || 'Unable to load students.';
    }
}

async function deleteStudent(id) {
    if (!confirm('Permanently delete this student, their login account, and all linked attendance, marks, fees, achievements, and notices? This cannot be undone.')) return;
    try {
        const response = await apiFetch(`/students/${id}`, { method: 'DELETE' });
        const data = await response.json();
        if (!response.ok) throw new Error(data.message || 'Student deletion failed');
        alert(data.message || 'Student deleted successfully');
        await loadStudents();
    } catch (error) {
        console.error('Student delete error:', error);
        alert(error.message || 'Unable to delete student');
    }
}

function openStudentForm(student) {
    studentForm.reset();
    document.getElementById('studentFormTitle').textContent =
        student ? 'Edit Student' : 'Add Student';
    document.getElementById('submitStudentForm').textContent =
        student ? 'Save Changes' : 'Create Student';
    studentForm.dataset.studentId = student ? String(student.student_id) : '';

    if (student) {
        studentForm.elements.name.value = student.name || '';
        studentForm.elements.enrollment_no.value = student.enrollment_no || '';
        studentForm.elements.email.value = student.email || '';
        studentForm.elements.phone.value = student.phone || '';
        studentForm.elements.branch.value = student.branch || '';
        studentForm.elements.semester.value = String(student.semester || '');
    }
    studentDialog.showModal();
}

function addStudent() {
    openStudentForm(null);
}

function editStudent(id) {
    const student = students.find((item) => Number(item.student_id) === Number(id));
    if (!student) {
        alert('Student not found.');
        return;
    }
    openStudentForm(student);
}

studentForm.addEventListener('submit', async (event) => {
    event.preventDefault();
    if (!studentForm.reportValidity()) return;

    const submitButton = document.getElementById('submitStudentForm');
    submitButton.disabled = true;
    const studentId = studentForm.dataset.studentId;
    const studentData = {
        name: studentForm.elements.name.value.trim(),
        enrollment_no: studentForm.elements.enrollment_no.value.trim(),
        email: studentForm.elements.email.value.trim(),
        phone: studentForm.elements.phone.value.trim(),
        branch: studentForm.elements.branch.value,
        semester: Number(studentForm.elements.semester.value)
    };

    try {
        const response = await apiFetch(
            studentId ? `/students/${studentId}` : '/students',
            {
                method: studentId ? 'PUT' : 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(studentData)
            }
        );
        const data = await response.json();
        if (!response.ok) throw new Error(data.message || 'Student save failed');

        studentDialog.close();
        const accountDetails = data.temporaryPassword
            ? `\nUsername: ${data.username || studentData.enrollment_no}` +
                `\nTemporary password: ${data.temporaryPassword}` +
                '\nSave these credentials now; the password will not be shown again.'
            : '';
        alert(`${data.message || 'Student saved successfully'}${accountDetails}`);
        await loadStudents();
    } catch (error) {
        console.error('Student save error:', error);
        alert(error.message || 'Unable to save student');
    } finally {
        submitButton.disabled = false;
    }
});

document.getElementById('cancelStudentForm').addEventListener('click', () => {
    studentDialog.close();
});

searchInput.addEventListener('input', renderStudents);
loadStudents();
