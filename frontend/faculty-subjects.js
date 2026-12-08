const facultySelect = document.getElementById("facultySelect");
const subjectSelect = document.getElementById("subjectSelect");
const assignmentTable = document.getElementById("assignmentTable");


// ===============================
// LOAD FACULTY DROPDOWN
// ===============================

async function loadFaculty() {

    try {

        const response = await apiFetch(
            "http://localhost:5000/faculty"
        );

        const facultyMembers = await response.json();

        facultyMembers.forEach((faculty) => {

            facultySelect.innerHTML += `
                <option value="${faculty.faculty_id}">
                    ${faculty.faculty_name}
                </option>
            `;

        });

    } catch (error) {

        console.error("Faculty load error:", error);

    }

}


// ===============================
// LOAD SUBJECTS DROPDOWN
// ===============================

async function loadSubjects() {

    try {

        const response = await apiFetch(
            "http://localhost:5000/subjects"
        );

        const subjects = await response.json();

        subjects.forEach((subject) => {

            subjectSelect.innerHTML += `
                <option value="${subject.subject_id}">
                    ${subject.subject_code} - ${subject.subject_name}
                </option>
            `;

        });

    } catch (error) {

        console.error("Subjects load error:", error);

    }

}


// ===============================
// LOAD ASSIGNMENTS
// ===============================

async function loadAssignments() {

    try {

        const response = await apiFetch(
            "http://localhost:5000/faculty-subjects"
        );

        const assignments = await response.json();

        assignmentTable.innerHTML = "";

        if (assignments.length === 0) {

            assignmentTable.innerHTML = `
                <tr>
                    <td colspan="4" style="text-align:center;">
                        No subjects assigned yet
                    </td>
                </tr>
            `;

            return;

        }


        assignments.forEach((assignment) => {

            assignmentTable.innerHTML += `
                <tr>

                    <td>${assignment.faculty_name}</td>

                    <td>${assignment.subject_code}</td>

                    <td>${assignment.subject_name}</td>

                    <td>

                        <button
                            class="remove-btn"
                            onclick="removeAssignment(
                                ${assignment.faculty_id},
                                ${assignment.subject_id}
                            )"
                        >
                            Remove
                        </button>

                    </td>

                </tr>
            `;

        });

    } catch (error) {

        console.error("Assignment load error:", error);

    }

}


// ===============================
// ASSIGN SUBJECT
// ===============================

async function assignSubject() {

    const faculty_id = facultySelect.value;
    const subject_id = subjectSelect.value;


    if (!faculty_id || !subject_id) {

        alert("Please select both Faculty and Subject!");

        return;

    }


    try {

        const response = await apiFetch(
            "http://localhost:5000/faculty-subjects",
            {

                method: "POST",

                headers: {
                    "Content-Type": "application/json"
                },

                body: JSON.stringify({
                    faculty_id,
                    subject_id
                })

            }
        );


        const data = await response.json();


        if (response.ok) {

            alert(data.message);

            // Assignment list refresh
            loadAssignments();

            // Dropdown reset
            facultySelect.value = "";
            subjectSelect.value = "";

        } else {

            alert(data.message || "Subject assign nahi hua!");

        }

    } catch (error) {

        console.error("Assignment error:", error);

        alert("Something went wrong!");

    }

}


// ===============================
// REMOVE ASSIGNMENT
// ===============================

async function removeAssignment(facultyId, subjectId) {

    const confirmRemove = confirm(
        "Are you sure you want to remove this assignment?"
    );

    if (!confirmRemove) return;


    try {

        const response = await apiFetch(
            `http://localhost:5000/faculty-subjects/${facultyId}/${subjectId}`,
            {
                method: "DELETE"
            }
        );


        const data = await response.json();


        if (response.ok) {

            alert(data.message);

            loadAssignments();

        } else {

            alert(data.message || "Assignment remove nahi hua!");

        }

    } catch (error) {

        console.error("Remove error:", error);

        alert("Something went wrong!");

    }

}


// ===============================
// LOAD DATA WHEN PAGE OPENS
// ===============================

loadFaculty();
loadSubjects();
loadAssignments();