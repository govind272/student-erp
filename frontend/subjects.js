const subjectTable = document.getElementById('subjectTable');
const subjectDialog = document.getElementById('subjectFormDialog');
const subjectForm = document.getElementById('subjectForm');
let subjects = [];

function appendSubjectCell(row, value) {
    const cell = document.createElement('td');
    cell.textContent = value === null || value === undefined ? '' : String(value);
    row.appendChild(cell);
}

function renderSubjects() {
    subjectTable.replaceChildren();
    if (subjects.length === 0) {
        const row = document.createElement('tr');
        const cell = document.createElement('td');
        cell.colSpan = 7;
        cell.className = 'empty-state';
        cell.textContent = 'No subjects found';
        row.appendChild(cell);
        subjectTable.appendChild(row);
        return;
    }

    subjects.forEach((subject) => {
        const row = document.createElement('tr');
        appendSubjectCell(row, subject.subject_id);
        appendSubjectCell(row, subject.subject_code);
        appendSubjectCell(row, subject.subject_name);
        appendSubjectCell(row, subject.branch);
        appendSubjectCell(row, subject.semester);
        appendSubjectCell(row, subject.credits);

        const actions = document.createElement('td');
        const editButton = document.createElement('button');
        editButton.type = 'button';
        editButton.className = 'edit-btn';
        editButton.textContent = 'Edit';
        editButton.addEventListener('click', () => editSubject(subject.subject_id));
        const deleteButton = document.createElement('button');
        deleteButton.type = 'button';
        deleteButton.className = 'delete-btn';
        deleteButton.textContent = 'Delete';
        deleteButton.addEventListener('click', () => deleteSubject(subject.subject_id));
        actions.append(editButton, deleteButton);
        row.appendChild(actions);
        subjectTable.appendChild(row);
    });
}

async function loadSubjects() {
    try {
        const response = await apiFetch('/subjects');
        if (!response.ok) throw new Error(`Unable to load subjects (${response.status})`);
        subjects = await response.json();
        renderSubjects();
    } catch (error) {
        console.error('Error loading subjects:', error);
        subjectTable.textContent = error.message || 'Subjects could not be loaded.';
    }
}

function openSubjectForm(subject) {
    subjectForm.reset();
    document.getElementById('subjectFormTitle').textContent =
        subject ? 'Edit Subject' : 'Add Subject';
    document.getElementById('submitSubjectForm').textContent =
        subject ? 'Save Changes' : 'Add Subject';
    subjectForm.dataset.subjectId = subject ? String(subject.subject_id) : '';

    if (subject) {
        subjectForm.elements.subject_code.value = subject.subject_code;
        subjectForm.elements.subject_name.value = subject.subject_name;
        subjectForm.elements.branch.value = subject.branch;
        subjectForm.elements.semester.value = String(subject.semester);
        subjectForm.elements.credits.value = subject.credits;
    }
    subjectDialog.showModal();
}

function addSubject() {
    openSubjectForm(null);
}

async function editSubject(id) {
    const subject = subjects.find((item) => Number(item.subject_id) === Number(id));
    if (!subject) {
        alert('Subject not found.');
        return;
    }
    openSubjectForm(subject);
}

async function deleteSubject(id) {
    if (!confirm('Permanently delete this subject and all linked timetable entries, assignments, faculty links, student attendance, and marks? This cannot be undone.')) return;
    try {
        const response = await apiFetch(`/subjects/${id}`, { method: 'DELETE' });
        const data = await response.json();
        if (!response.ok) throw new Error(data.message || 'Subject deletion failed');
        alert(data.message || 'Subject deleted successfully');
        await loadSubjects();
    } catch (error) {
        console.error('Subject delete error:', error);
        alert(error.message || 'Unable to delete subject');
    }
}

subjectForm.addEventListener('submit', async (event) => {
    event.preventDefault();
    if (!subjectForm.reportValidity()) return;

    const submitButton = document.getElementById('submitSubjectForm');
    submitButton.disabled = true;
    const subjectId = subjectForm.dataset.subjectId;
    const payload = {
        subject_code: subjectForm.elements.subject_code.value.trim(),
        subject_name: subjectForm.elements.subject_name.value.trim(),
        branch: subjectForm.elements.branch.value,
        semester: Number(subjectForm.elements.semester.value),
        credits: Number(subjectForm.elements.credits.value)
    };

    try {
        const response = await apiFetch(
            subjectId ? `/subjects/${subjectId}` : '/subjects',
            {
                method: subjectId ? 'PUT' : 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(payload)
            }
        );
        const data = await response.json();
        if (!response.ok) throw new Error(data.message || 'Subject save failed');
        subjectDialog.close();
        alert(data.message || 'Subject saved successfully');
        await loadSubjects();
    } catch (error) {
        console.error('Subject save error:', error);
        alert(error.message || 'Unable to save subject');
    } finally {
        submitButton.disabled = false;
    }
});

document.getElementById('cancelSubjectForm').addEventListener('click', () => {
    subjectDialog.close();
});

loadSubjects();
