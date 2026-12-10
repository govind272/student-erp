const API = `${window.ERP_CONFIG.apiBaseUrl}/faculty-academics`;

const elements = {
    facultyName: document.getElementById('facultyName'),
    logoutBtn: document.getElementById('logoutBtn'),
    subjectList: document.getElementById('subjectList'),
    subjectSelects: document.querySelectorAll('[data-subject-select]'),
    studentSubjectSelect: document.getElementById('studentSubjectSelect'),
    attendanceSubjectSelect: document.getElementById('attendanceSubjectSelect'),
    attendanceDate: document.getElementById('attendanceDate'),
    marksSubjectSelect: document.getElementById('marksSubjectSelect'),
    loadStudentsBtn: document.getElementById('loadStudentsBtn'),
    loadAttendanceBtn: document.getElementById('loadAttendanceBtn'),
    saveAttendanceBtn: document.getElementById('saveAttendanceBtn'),
    markAllPresentBtn: document.getElementById('markAllPresentBtn'),
    markAllAbsentBtn: document.getElementById('markAllAbsentBtn'),
    loadMarksBtn: document.getElementById('loadMarksBtn'),
    studentsStatus: document.getElementById('studentsStatus'),
    attendanceStatus: document.getElementById('attendanceStatus'),
    marksStatus: document.getElementById('marksStatus'),
    assignmentStatus: document.getElementById('assignmentStatus'),
    studentsTable: document.getElementById('studentsTable'),
    attendanceTable: document.getElementById('attendanceTable'),
    marksTable: document.getElementById('marksTable'),
    assignmentForm: document.getElementById('assignmentForm'),
    assignmentSubjectSelect: document.getElementById('assignmentSubjectSelect'),
    assignmentTitle: document.getElementById('assignmentTitle'),
    assignmentDescription: document.getElementById('assignmentDescription'),
    assignmentDueDate: document.getElementById('assignmentDueDate'),
    saveAssignmentBtn: document.getElementById('saveAssignmentBtn'),
    assignmentsTable: document.getElementById('assignmentsTable'),
    noticesTable: document.getElementById('noticesTable'),
    timetableTable: document.getElementById('timetableTable')
};

let assignments = [];
let attendanceRosterLoadedFor = null;

function logOut() {
    localStorage.removeItem('token');
    localStorage.removeItem('adminToken');
    localStorage.removeItem('studentToken');
    localStorage.removeItem('facultyName');
    localStorage.removeItem('facultyId');
    window.location.href = 'faculty-login.html';
}

function setStatus(element, message, type) {
    element.textContent = message;
    element.classList.remove('error', 'success');

    if (type) {
        element.classList.add(type);
    }
}

async function loadAttendanceRoster() {
    const subjectId = elements.attendanceSubjectSelect.value;
    const attendanceDate = elements.attendanceDate.value;
    attendanceRosterLoadedFor = null;
    elements.saveAttendanceBtn.disabled = true;
    elements.markAllPresentBtn.disabled = true;
    elements.markAllAbsentBtn.disabled = true;

    if (!subjectId || !attendanceDate) {
        setStatus(elements.attendanceStatus, 'Select a subject and date first.', 'error');
        return;
    }

    setStatus(elements.attendanceStatus, 'Loading attendance roster...', null);
    elements.attendanceTable.replaceChildren();

    try {
        const students = await request(
            `/subjects/${encodeURIComponent(subjectId)}/attendance?date=${encodeURIComponent(attendanceDate)}`
        );

        if (students.length === 0) {
            addEmptyRow(elements.attendanceTable, 5, 'No approved students are enrolled in this subject.');
            setStatus(elements.attendanceStatus, '', null);
            return;
        }

        students.forEach((student) => {
            const row = document.createElement('tr');
            addCell(row, student.enrollment_no);
            addCell(row, student.name);
            addCell(row, student.total_classes);
            addCell(row, student.attended_classes);

            const attendanceCell = document.createElement('td');
            const attendanceGroup = document.createElement('div');
            attendanceGroup.className = 'attendance-choice-group';
            attendanceGroup.setAttribute('role', 'group');
            attendanceGroup.setAttribute('aria-label', `Attendance for ${student.name}`);

            const statusInput = document.createElement('input');
            statusInput.type = 'hidden';
            statusInput.dataset.attendanceStatus = '';
            statusInput.dataset.studentId = String(student.student_id);
            statusInput.dataset.initialStatus = student.attendance_status || '';
            statusInput.value = statusInput.dataset.initialStatus;

            [
                ['present', 'Present'],
                ['absent', 'Absent']
            ].forEach(([status, label]) => {
                const button = document.createElement('button');
                button.type = 'button';
                button.className = 'attendance-choice-button';
                button.dataset.attendanceChoice = status;
                button.textContent = label;
                button.setAttribute('aria-pressed', String(statusInput.value === status));
                if (statusInput.value === status) {
                    button.classList.add('is-selected');
                }
                button.addEventListener('click', () => {
                    setStudentAttendanceStatus(row, status);
                });
                attendanceGroup.appendChild(button);
            });
            attendanceCell.append(statusInput, attendanceGroup);
            row.appendChild(attendanceCell);
            elements.attendanceTable.appendChild(row);
        });

        attendanceRosterLoadedFor = `${subjectId}:${attendanceDate}`;
        elements.saveAttendanceBtn.disabled = false;
        elements.markAllPresentBtn.disabled = false;
        elements.markAllAbsentBtn.disabled = false;
        setStatus(
            elements.attendanceStatus,
            `${students.length} student(s) loaded. Existing marks for this date are shown.`,
            null
        );
    } catch (error) {
        addEmptyRow(elements.attendanceTable, 5, 'Unable to load attendance roster.');
        setStatus(elements.attendanceStatus, error.message, 'error');
    }
}

async function saveAttendance() {
    const subjectId = elements.attendanceSubjectSelect.value;
    const attendanceDate = elements.attendanceDate.value;
    const currentKey = `${subjectId}:${attendanceDate}`;
    if (!subjectId || !attendanceDate || attendanceRosterLoadedFor !== currentKey) {
        setStatus(elements.attendanceStatus, 'Load the roster for this subject and date first.', 'error');
        return;
    }

    const attendanceInputs = [...elements.attendanceTable.querySelectorAll('[data-attendance-status]')];
    if (attendanceInputs.length === 0 || attendanceInputs.some((input) => !input.value)) {
        setStatus(elements.attendanceStatus, 'Mark every student as present or absent before saving.', 'error');
        return;
    }

    elements.saveAttendanceBtn.disabled = true;
    elements.markAllPresentBtn.disabled = true;
    elements.markAllAbsentBtn.disabled = true;
    const attendanceButtons = [
        ...elements.attendanceTable.querySelectorAll('[data-attendance-choice]')
    ];
    attendanceButtons.forEach((button) => { button.disabled = true; });
    setStatus(elements.attendanceStatus, 'Saving attendance...', null);

    try {
        const records = attendanceInputs.map((input) => ({
            student_id: Number(input.dataset.studentId),
            status: input.value
        }));
        const result = await request('/attendance/session', {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                subject_id: Number(subjectId),
                attendance_date: attendanceDate,
                records
            })
        });

        attendanceInputs.forEach((input, index) => {
            const row = input.closest('tr');
            const previousStatus = input.dataset.initialStatus || '';
            const savedStatus = records[index].status;
            let totalClasses = Number(row.cells[2].textContent) || 0;
            let attendedClasses = Number(row.cells[3].textContent) || 0;

            if (!previousStatus) totalClasses += 1;
            if (previousStatus !== 'present' && savedStatus === 'present') {
                attendedClasses += 1;
            } else if (previousStatus === 'present' && savedStatus !== 'present') {
                attendedClasses -= 1;
            }

            row.cells[2].textContent = String(totalClasses);
            row.cells[3].textContent = String(attendedClasses);
            input.dataset.initialStatus = savedStatus;
        });
        setStatus(elements.attendanceStatus, result.message, 'success');
    } catch (error) {
        setStatus(elements.attendanceStatus, error.message, 'error');
    } finally {
        attendanceButtons.forEach((button) => { button.disabled = false; });
        const rosterIsCurrent = attendanceRosterLoadedFor === currentKey;
        elements.saveAttendanceBtn.disabled = !rosterIsCurrent;
        elements.markAllPresentBtn.disabled = !rosterIsCurrent;
        elements.markAllAbsentBtn.disabled = !rosterIsCurrent;
    }
}

function markAllAttendance(status) {
    const currentKey = `${elements.attendanceSubjectSelect.value}:${elements.attendanceDate.value}`;
    if (attendanceRosterLoadedFor !== currentKey) return;

    elements.attendanceTable
        .querySelectorAll('[data-attendance-status]')
        .forEach((input) => setStudentAttendanceStatus(input.closest('tr'), status));
}

function setStudentAttendanceStatus(row, status) {
    const input = row.querySelector('[data-attendance-status]');
    input.value = status;

    row.querySelectorAll('[data-attendance-choice]').forEach((button) => {
        const selected = button.dataset.attendanceChoice === status;
        button.classList.toggle('is-selected', selected);
        button.setAttribute('aria-pressed', String(selected));
    });
}

async function request(path, options) {
    const token = localStorage.getItem('token');
    const response = await fetch(`${API}${path}`, {
        ...options,
        headers: {
            ...(options && options.headers),
            Authorization: `Bearer ${token}`
        }
    });

    let data = {};
    try {
        data = await response.json();
    } catch (error) {
        if (response.ok) {
            throw new Error('The server returned an invalid response');
        }
    }

    if (response.status === 401 || response.status === 403) {
        logOut();
    }

    if (!response.ok) {
        throw new Error(data.message || `Request failed (${response.status})`);
    }

    return data;
}

function addCell(row, text) {
    const cell = document.createElement('td');
    cell.textContent = text === null || text === undefined || text === ''
        ? '-'
        : String(text);
    row.appendChild(cell);
    return cell;
}

function addEmptyRow(tableBody, columnCount, message) {
    const row = document.createElement('tr');
    const cell = document.createElement('td');
    cell.colSpan = columnCount;
    cell.className = 'empty-state';
    cell.textContent = message;
    row.appendChild(cell);
    tableBody.replaceChildren(row);
}

function createNumberInput(value, label, step, max) {
    const input = document.createElement('input');
    input.type = 'number';
    input.min = '0';
    input.step = step;
    input.setAttribute('aria-label', label);
    input.className = 'record-input';

    if (max !== null) {
        input.max = String(max);
    }

    if (value !== null && value !== undefined) {
        input.value = String(value);
    }

    return input;
}

function getLocalDateString() {
    const now = new Date();
    const offset = now.getTimezoneOffset() * 60000;
    return new Date(now.getTime() - offset).toISOString().slice(0, 10);
}

async function loadSubjects() {
    const subjects = await request('/subjects');

    elements.subjectSelects.forEach((select) => {
        subjects.forEach((subject) => {
            const option = document.createElement('option');
            option.value = subject.subject_id;
            option.textContent = `${subject.subject_code} - ${subject.subject_name}`;
            select.appendChild(option);
        });
    });

    elements.subjectList.replaceChildren();

    if (subjects.length === 0) {
        const empty = document.createElement('p');
        empty.className = 'empty-state';
        empty.textContent = 'No subjects have been assigned to your faculty account.';
        elements.subjectList.appendChild(empty);
        return;
    }

    subjects.forEach((subject) => {
        const card = document.createElement('div');
        card.className = 'subject-card';

        const code = document.createElement('strong');
        code.textContent = `${subject.subject_code} - ${subject.subject_name}`;

        const details = document.createElement('span');
        details.textContent = `${subject.branch} · Semester ${subject.semester}`;

        card.append(code, details);
        elements.subjectList.appendChild(card);
    });
}

async function loadRoster(subjectId, tableBody, statusElement, mode) {
    if (!subjectId) {
        setStatus(statusElement, 'Select a subject first.', 'error');
        return;
    }

    setStatus(statusElement, 'Loading students...', null);
    tableBody.replaceChildren();

    try {
        const students = await request(`/subjects/${encodeURIComponent(subjectId)}/students`);

        if (students.length === 0) {
            const columnCount = mode === 'students' ? 2 : 5;
            addEmptyRow(tableBody, columnCount, 'No approved students are enrolled in this subject.');
            setStatus(statusElement, '', null);
            return;
        }

        students.forEach((student) => {
            const row = document.createElement('tr');
            addCell(row, student.enrollment_no);
            addCell(row, student.name);

            if (mode === 'marks') {
                const internalCell = document.createElement('td');
                const internalInput = createNumberInput(
                    student.internal_marks,
                    `Internal marks for ${student.name}`,
                    '0.01',
                    999.99
                );
                internalCell.appendChild(internalInput);
                row.appendChild(internalCell);

                const externalCell = document.createElement('td');
                const externalInput = createNumberInput(
                    student.external_marks,
                    `External marks for ${student.name}`,
                    '0.01',
                    999.99
                );
                externalCell.appendChild(externalInput);
                row.appendChild(externalCell);

                const actionCell = document.createElement('td');
                const saveButton = document.createElement('button');
                const rowStatus = document.createElement('span');
                saveButton.type = 'button';
                saveButton.className = 'row-save-btn';
                saveButton.textContent = 'Save';
                rowStatus.className = 'row-status';
                actionCell.append(saveButton, rowStatus);
                row.appendChild(actionCell);

                saveButton.addEventListener('click', async () => {
                    if (!internalInput.value && !externalInput.value) {
                        rowStatus.textContent = 'Enter at least one mark';
                        rowStatus.className = 'row-status error';
                        return;
                    }

                    saveButton.disabled = true;
                    rowStatus.textContent = 'Saving...';
                    rowStatus.className = 'row-status';

                    try {
                        const result = await request('/marks', {
                            method: 'POST',
                            headers: { 'Content-Type': 'application/json' },
                            body: JSON.stringify({
                                subject_id: Number(subjectId),
                                student_id: student.student_id,
                                internal_marks: internalInput.value === '' ? null : Number(internalInput.value),
                                external_marks: externalInput.value === '' ? null : Number(externalInput.value)
                            })
                        });
                        rowStatus.textContent = result.message;
                        rowStatus.className = 'row-status success';
                    } catch (error) {
                        rowStatus.textContent = error.message;
                        rowStatus.className = 'row-status error';
                    } finally {
                        saveButton.disabled = false;
                    }
                });
            }

            tableBody.appendChild(row);
        });

        setStatus(statusElement, `${students.length} student(s) loaded.`, null);
    } catch (error) {
        addEmptyRow(tableBody, mode === 'students' ? 2 : 5, 'Unable to load students.');
        setStatus(statusElement, error.message, 'error');
    }
}

async function loadAssignments() {
    try {
        assignments = await request('/assignments');
        elements.assignmentsTable.replaceChildren();

        if (assignments.length === 0) {
            addEmptyRow(elements.assignmentsTable, 5, 'No assignments have been added yet.');
            return;
        }

        assignments.forEach((assignment) => {
            const row = document.createElement('tr');
            addCell(row, `${assignment.subject_code} - ${assignment.subject_name}`);
            addCell(row, assignment.title);
            addCell(row, assignment.description || '-');
            addCell(row, String(assignment.due_date).slice(0, 10));
            const actions = document.createElement('td');
            const editButton = document.createElement('button');
            editButton.type = 'button';
            editButton.className = 'row-save-btn';
            editButton.textContent = 'Edit';
            editButton.addEventListener('click', () => editAssignment(assignment.assignment_id));
            const deleteButton = document.createElement('button');
            deleteButton.type = 'button';
            deleteButton.className = 'row-save-btn';
            deleteButton.textContent = 'Delete';
            deleteButton.addEventListener('click', () => deleteAssignment(assignment.assignment_id));
            actions.append(editButton, deleteButton);
            row.appendChild(actions);
            elements.assignmentsTable.appendChild(row);
        });
    } catch (error) {
        addEmptyRow(elements.assignmentsTable, 5, error.message);
    }
}

async function editAssignment(assignmentId) {
    const assignment = assignments.find(
        (item) => Number(item.assignment_id) === Number(assignmentId)
    );
    if (!assignment) {
        setStatus(elements.assignmentStatus, 'Assignment not found.', 'error');
        return;
    }

    const title = prompt('Assignment title:', assignment.title);
    if (title === null) return;
    const description = prompt('Assignment description:', assignment.description || '');
    if (description === null) return;
    const dueDate = prompt('Due date (YYYY-MM-DD):', String(assignment.due_date).slice(0, 10));
    if (dueDate === null) return;

    try {
        const result = await request(`/assignments/${encodeURIComponent(assignmentId)}`, {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                subject_id: assignment.subject_id,
                title: title.trim(),
                description: description.trim(),
                due_date: dueDate.trim()
            })
        });
        setStatus(elements.assignmentStatus, result.message, 'success');
        await loadAssignments();
    } catch (error) {
        setStatus(elements.assignmentStatus, error.message, 'error');
    }
}

async function deleteAssignment(assignmentId) {
    if (!confirm('Delete this assignment?')) return;

    try {
        const result = await request(`/assignments/${encodeURIComponent(assignmentId)}`, {
            method: 'DELETE'
        });
        setStatus(elements.assignmentStatus, result.message, 'success');
        await loadAssignments();
    } catch (error) {
        setStatus(elements.assignmentStatus, error.message, 'error');
    }
}

async function loadNotices() {
    try {
        const notices = await request('/notices');
        elements.noticesTable.replaceChildren();
        if (notices.length === 0) {
            addEmptyRow(elements.noticesTable, 4, 'No notices are available.');
            return;
        }

        notices.forEach((notice) => {
            const row = document.createElement('tr');
            addCell(row, notice.title);
            addCell(row, notice.message);
            addCell(row, notice.posted_by || 'Admin');
            addCell(row, notice.posted_date ? new Date(notice.posted_date).toLocaleDateString() : '-');
            elements.noticesTable.appendChild(row);
        });
    } catch (error) {
        addEmptyRow(elements.noticesTable, 4, error.message);
    }
}

async function loadTimetable() {
    try {
        const timetable = await request('/timetable');
        elements.timetableTable.replaceChildren();
        if (timetable.length === 0) {
            addEmptyRow(elements.timetableTable, 6, 'No classes are scheduled for your subjects.');
            return;
        }

        timetable.forEach((item) => {
            const row = document.createElement('tr');
            addCell(row, item.branch);
            addCell(row, `${item.year} Year`);
            addCell(row, item.day_of_week);
            addCell(row, `${item.subject_code} - ${item.subject_name}`);
            addCell(row, `${String(item.start_time).slice(0, 5)} - ${String(item.end_time).slice(0, 5)}`);
            addCell(row, item.room_no || '-');
            elements.timetableTable.appendChild(row);
        });
    } catch (error) {
        addEmptyRow(elements.timetableTable, 6, error.message);
    }
}

function setActiveSection() {
    const activeHash = window.location.hash;
    document.querySelectorAll('[data-section-link]').forEach((link) => {
        const active = link.getAttribute('href') === activeHash;
        link.parentElement.classList.toggle('active', active);
    });
}

document.addEventListener('DOMContentLoaded', async () => {
    const token = localStorage.getItem('token');

    if (!token) {
        window.location.href = 'faculty-login.html';
        return;
    }

    elements.facultyName.textContent = `👤 ${localStorage.getItem('facultyName') || 'Faculty'}`;
    elements.attendanceDate.value = getLocalDateString();
    elements.logoutBtn.addEventListener('click', logOut);
    elements.loadStudentsBtn.addEventListener('click', () => {
        loadRoster(elements.studentSubjectSelect.value, elements.studentsTable, elements.studentsStatus, 'students');
    });
    elements.loadAttendanceBtn.addEventListener('click', () => {
        loadAttendanceRoster();
    });
    elements.saveAttendanceBtn.addEventListener('click', saveAttendance);
    elements.markAllPresentBtn.addEventListener('click', () => markAllAttendance('present'));
    elements.markAllAbsentBtn.addEventListener('click', () => markAllAttendance('absent'));
    elements.attendanceSubjectSelect.addEventListener('change', () => {
        attendanceRosterLoadedFor = null;
        elements.saveAttendanceBtn.disabled = true;
        elements.markAllPresentBtn.disabled = true;
        elements.markAllAbsentBtn.disabled = true;
    });
    elements.attendanceDate.addEventListener('change', () => {
        attendanceRosterLoadedFor = null;
        elements.saveAttendanceBtn.disabled = true;
        elements.markAllPresentBtn.disabled = true;
        elements.markAllAbsentBtn.disabled = true;
    });
    elements.loadMarksBtn.addEventListener('click', () => {
        loadRoster(elements.marksSubjectSelect.value, elements.marksTable, elements.marksStatus, 'marks');
    });

    elements.assignmentForm.addEventListener('submit', async (event) => {
        event.preventDefault();
        elements.saveAssignmentBtn.disabled = true;
        setStatus(elements.assignmentStatus, 'Saving assignment...', null);

        try {
            const result = await request('/assignments', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    subject_id: Number(elements.assignmentSubjectSelect.value),
                    title: elements.assignmentTitle.value.trim(),
                    description: elements.assignmentDescription.value.trim(),
                    due_date: elements.assignmentDueDate.value
                })
            });
            elements.assignmentForm.reset();
            setStatus(elements.assignmentStatus, result.message, 'success');
            await loadAssignments();
        } catch (error) {
            setStatus(elements.assignmentStatus, error.message, 'error');
        } finally {
            elements.saveAssignmentBtn.disabled = false;
        }
    });

    window.addEventListener('hashchange', setActiveSection);
    setActiveSection();

    try {
        await loadSubjects();
    } catch (error) {
        setStatus(elements.studentsStatus, error.message, 'error');
        setStatus(elements.attendanceStatus, error.message, 'error');
        setStatus(elements.marksStatus, error.message, 'error');
        elements.subjectList.textContent = error.message;
    }

    await loadAssignments();
    await Promise.all([loadNotices(), loadTimetable()]);
});
