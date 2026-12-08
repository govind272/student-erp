const subjectTable = document.getElementById("subjectTable");


// ==============================
// LOAD SUBJECTS
// ==============================

async function loadSubjects() {

    try {

        const response = await apiFetch(
            "http://localhost:5000/subjects"
        );

        const subjects = await response.json();

        subjectTable.innerHTML = "";

        if (subjects.length === 0) {

            subjectTable.innerHTML = `
                <tr>
                    <td colspan="7" style="text-align:center;">
                        No subjects found
                    </td>
                </tr>
            `;

            return;
        }


        subjects.forEach((subject) => {

            subjectTable.innerHTML += `
                <tr>
                    <td>${subject.subject_id}</td>
                    <td>${subject.subject_code}</td>
                    <td>${subject.subject_name}</td>
                    <td>${subject.branch}</td>
                    <td>${subject.semester}</td>
                    <td>${subject.credits}</td>

                    <td>
                        <button 
                            class="edit-btn"
                            onclick="editSubject(${subject.subject_id})"
                        >
                            Edit
                        </button>

                        <button 
                            class="delete-btn"
                            onclick="deleteSubject(${subject.subject_id})"
                        >
                            Delete
                        </button>
                    </td>
                </tr>
            `;

        });

    } catch (error) {

        console.error("Error loading subjects:", error);
        alert("Subjects load nahi hue!");

    }

}


// ==============================
// ADD SUBJECT
// ==============================

async function addSubject() {

    const subject_code = prompt("Enter subject code:");
    if (!subject_code) return;

    const subject_name = prompt("Enter subject name:");
    if (!subject_name) return;

    const branch = prompt("Enter branch:");
    if (!branch) return;

    const semester = prompt("Enter semester:");
    if (!semester) return;

    const credits = prompt("Enter credits:");
    if (!credits) return;


    const subjectData = {
        subject_code,
        subject_name,
        branch,
        semester,
        credits
    };


    try {

        const response = await apiFetch(
            "http://localhost:5000/subjects",
            {
                method: "POST",

                headers: {
                    "Content-Type": "application/json"
                },

                body: JSON.stringify(subjectData)
            }
        );

        const data = await response.json();


        if (response.ok) {

            alert(data.message);

            loadSubjects();

        } else {

            alert(data.message || "Subject add nahi hua!");

        }

    } catch (error) {

        console.error("Error:", error);

        alert("Something went wrong!");

    }

}


// ==============================
// DELETE SUBJECT
// ==============================

async function deleteSubject(id) {

    const confirmDelete = confirm(
        "Are you sure you want to delete this subject?"
    );

    if (!confirmDelete) return;


    try {

        const response = await apiFetch(
            `http://localhost:5000/subjects/${id}`,
            {
                method: "DELETE"
            }
        );

        const data = await response.json();


        if (response.ok) {

            alert(data.message);

            loadSubjects();

        } else {

            alert(data.message || "Subject delete nahi hua!");

        }

    } catch (error) {

        console.error("Error:", error);

        alert("Something went wrong!");

    }

}


// ==============================
// EDIT SUBJECT
// ==============================

async function editSubject(id) {

    try {

        const response = await apiFetch(
            "http://localhost:5000/subjects"
        );

        const subjects = await response.json();

        const subject = subjects.find(
            item => item.subject_id === id
        );


        if (!subject) {

            alert("Subject not found!");
            return;

        }


        const subject_code = prompt(
            "Enter subject code:",
            subject.subject_code
        );

        if (!subject_code) return;


        const subject_name = prompt(
            "Enter subject name:",
            subject.subject_name
        );

        if (!subject_name) return;


        const branch = prompt(
            "Enter branch:",
            subject.branch
        );

        if (!branch) return;


        const semester = prompt(
            "Enter semester:",
            subject.semester
        );

        if (!semester) return;


        const credits = prompt(
            "Enter credits:",
            subject.credits
        );

        if (!credits) return;


        const updatedSubject = {
            subject_code,
            subject_name,
            branch,
            semester,
            credits
        };


        const updateResponse = await apiFetch(
            `http://localhost:5000/subjects/${id}`,
            {
                method: "PUT",

                headers: {
                    "Content-Type": "application/json"
                },

                body: JSON.stringify(updatedSubject)
            }
        );

        const data = await updateResponse.json();


        if (updateResponse.ok) {

            alert(data.message);

            loadSubjects();

        } else {

            alert(data.message || "Subject update nahi hua!");

        }

    } catch (error) {

        console.error("Error:", error);

        alert("Something went wrong!");

    }

}


// Load subjects when page opens
loadSubjects();