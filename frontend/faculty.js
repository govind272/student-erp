/*const facultyTable = document.getElementById("facultyTable");

async function loadFaculty() {

    try {

        const response = await apiFetch(
            "/faculty"
        );

        const facultyMembers = await response.json();

        facultyTable.innerHTML = "";

        if (facultyMembers.length === 0) {

            facultyTable.innerHTML = `
                <tr>
                    <td colspan="7" style="text-align:center;">
                        No faculty members found
                    </td>
                </tr>
            `;

            return;
        }

        facultyMembers.forEach((faculty, index) => {

            facultyTable.innerHTML += `
                <tr>
                    <td>${faculty.faculty_id}</td>
                    <td>${faculty.faculty_name}</td>
                    <td>${faculty.faculty_id}</td>
                    <td>${faculty.email || "-"}</td>
                    <td>${faculty.phone || "-"}</td>
                    <td>${faculty.department || "-"}</td>

                    <td>
                        <button class="edit-btn">
                            Edit
                        </button>

                        <button class="delete-btn">
                            Delete
                        </button>
                    </td>
                </tr>
            `;

        });

    } catch (error) {

        console.error("Error loading faculty:", error);

    }

}

loadFaculty();*/
const facultyTable = document.getElementById("facultyTable");


// ==============================
// LOAD FACULTY
// ==============================

async function loadFaculty() {

    try {

        const response = await apiFetch(
            "/faculty"
        );

        const facultyMembers = await response.json();

        facultyTable.innerHTML = "";

        if (facultyMembers.length === 0) {

            facultyTable.innerHTML = `
                <tr>
                    <td colspan="7" style="text-align:center;">
                        No faculty members found
                    </td>
                </tr>
            `;

            return;
        }

        facultyMembers.forEach((faculty) => {

            facultyTable.innerHTML += `
                <tr>
                    <td>${faculty.faculty_id}</td>
                    <td>${faculty.faculty_name}</td>
                    <td>${faculty.faculty_id}</td>
                    <td>${faculty.email || "-"}</td>
                    <td>${faculty.phone || "-"}</td>
                    <td>${faculty.department || "-"}</td>

                    <td>
                        <button class="edit-btn"
                            onclick="editFaculty(${faculty.faculty_id})">
                            Edit
                        </button>

                        <button class="delete-btn"
                            onclick="deleteFaculty(${faculty.faculty_id})">
                            Delete
                        </button>
                    </td>
                </tr>
            `;

        });

    } catch (error) {

        console.error("Error loading faculty:", error);

    }

}


// ==============================
// ADD FACULTY
// ==============================

async function addFaculty() {

    const faculty_name = prompt("Enter faculty name:");
    if (!faculty_name) return;

    const email = prompt("Enter email:");
    if (!email) return;

    const phone = prompt("Enter phone number:");
    if (!phone) return;

    const department = prompt("Enter department:");
    if (!department) return;

    const designation = prompt("Enter designation:");
    if (!designation) return;


    const facultyData = {
        faculty_name,
        email,
        phone,
        department,
        designation
    };


    try {

        const response = await apiFetch(
            "/faculty",
            {
                method: "POST",

                headers: {
                    "Content-Type": "application/json"
                },

                body: JSON.stringify(facultyData)
            }
        );

        const data = await response.json();

        if (response.ok) {

            const accountDetails = data.temporaryPassword
                ? `\nUsername: ${data.username || email}` +
                    `\nTemporary password: ${data.temporaryPassword}` +
                    '\nSave these credentials now; the password will not be shown again.'
                : '';
            alert(`${data.message}${accountDetails}`);

            loadFaculty();

        } else {

            alert(data.message || "Faculty add nahi hui!");

        }

    } catch (error) {

        console.error("Error:", error);

        alert("Something went wrong!");

    }

}


// ==============================
// DELETE FACULTY
// ==============================

async function deleteFaculty(id) {

    const confirmDelete = confirm(
        "Permanently delete this faculty member, their login account, and their linked assignments, attendance, marks, faculty-subject links, and notices? This cannot be undone."
    );

    if (!confirmDelete) return;


    try {

        const response = await apiFetch(
            `/faculty/${id}`,
            {
                method: "DELETE"
            }
        );

        const data = await response.json();
        if (!response.ok) {
            throw new Error(data.message || "Faculty deletion failed");
        }

        alert(data.message || "Faculty deleted successfully");
        await loadFaculty();

    } catch (error) {

        console.error("Faculty delete error:", error);
        alert(error.message || "Unable to delete faculty");

    }

}


// ==============================
// EDIT FACULTY
// ==============================
async function editFaculty(id) {

    try {

        // Current faculty data find karo
        const response = await apiFetch(
            "/faculty"
        );

        const facultyMembers = await response.json();

        const faculty = facultyMembers.find(
            member => member.faculty_id === id
        );

        if (!faculty) {

            alert("Faculty not found!");
            return;

        }


        const faculty_name = prompt(
            "Enter faculty name:",
            faculty.faculty_name
        );

        if (!faculty_name) return;


        const email = prompt(
            "Enter email:",
            faculty.email
        );

        if (!email) return;


        const phone = prompt(
            "Enter phone number:",
            faculty.phone
        );

        if (!phone) return;


        const department = prompt(
            "Enter department:",
            faculty.department
        );

        if (!department) return;


        const designation = prompt(
            "Enter designation:",
            faculty.designation
        );

        if (!designation) return;


        const updatedFaculty = {
            faculty_name,
            email,
            phone,
            department,
            designation
        };


        const updateResponse = await apiFetch(
            `/faculty/${id}`,
            {
                method: "PUT",

                headers: {
                    "Content-Type": "application/json"
                },

                body: JSON.stringify(updatedFaculty)
            }
        );


        const data = await updateResponse.json();


        if (updateResponse.ok) {

            alert(data.message);

            loadFaculty();

        } else {

            alert(data.message || "Faculty update nahi hui!");

        }

    } catch (error) {

        console.error("Error:", error);

        alert("Something went wrong!");

    }

}


// Load faculty when page opens
loadFaculty();