
async function loadStudents() {

    try {

        const response = await fetch(
            "http://localhost:5000/approved-students"
        );

        const students = await response.json();

        const tableBody = document.querySelector("tbody");

        tableBody.innerHTML = "";

        students.forEach((student, index) => {

            tableBody.innerHTML += `
                <tr>
                    <td>${index + 1}</td>
                    <td>${student.name}</td>
                    <td>${student.enrollment_no}</td>
                    <td>${student.email}</td>
                    <td>${student.phone}</td>
                    <td>${student.branch}</td>
                    <td>${student.semester}</td>

                    <td>
                        <button class="edit-btn" onclick= "editStudent(${student.student_id})">Edit</button>
                        <button class="delete-btn"  onclick= "deleteStudent(${student.student_id})">Delete</button>
                    </td>
                </tr>
            `;

        });

    } catch (error) {

        console.error("Error:", error);

    }

}

loadStudents();
function deleteStudent(id) {

    const confirmDelete = confirm("Are you sure you want to delete this student?");

    if (!confirmDelete) return;

    fetch(`http://localhost:5000/students/${id}`, {
        method: "DELETE"
    })
    .then(response => response.json())
    .then(data => {

        alert("Student deleted successfully!");

        // Students list dobara load karo
        loadStudents();

    })
    .catch(error => {
        console.error("Error:", error);
        alert("Something went wrong!");
    });

}
async function editStudent(id) {

    try {

        // Students database se lao
        const response = await fetch(
            "http://localhost:5000/approved-students"
        );

        const students = await response.json();

        // Jis student par Edit click hua hai usko find karo
        const student = students.find(
            student => student.student_id == id
        );

        if (!student) {
            alert("Student not found!");
            return;
        }

        // Existing details ke saath prompts
        const name = prompt(
            "Enter student name:",
            student.name
        );

        if (name === null) return;

        const enrollment_no = prompt(
            "Enter enrollment number:",
            student.enrollment_no
        );

        if (enrollment_no === null) return;

        const email = prompt(
            "Enter email:",
            student.email
        );

        if (email === null) return;

        const phone = prompt(
            "Enter phone number:",
            student.phone
        );

        if (phone === null) return;

        const branch = prompt(
            "Enter branch:",
            student.branch
        );

        if (branch === null) return;

        const semester = prompt(
            "Enter semester:",
            student.semester
        );

        if (semester === null) return;

        const studentData = {
            name,
            enrollment_no,
            email,
            phone,
            branch,
            semester
        };

        // Database update
        const updateResponse = await fetch(
            `http://localhost:5000/students/${id}`,
            {
                method: "PUT",

                headers: {
                    "Content-Type": "application/json"
                },

                body: JSON.stringify(studentData)
            }
        );

        const data = await updateResponse.json();

        if (updateResponse.ok) {

            alert("Student updated successfully!");

            loadStudents();

        } else {

            alert(data.message || "Update failed!");

        }

    } catch (error) {

        console.error("Error:", error);

        alert("Something went wrong!");

    }

}
async function addStudent() {

    const name = prompt("Enter student name:");
    if (!name) return;

    const enrollment_no = prompt("Enter enrollment number:");
    if (!enrollment_no) return;

    const email = prompt("Enter email:");
    if (!email) return;

    const phone = prompt("Enter phone number:");
    if (!phone) return;

    const branch = prompt("Enter branch:");
    if (!branch) return;

    const semester = prompt("Enter semester:");
    if (!semester) return;

    const studentData = {
        name,
        enrollment_no,
        email,
        phone,
        branch,
        semester
    };

    try {

        const response = await fetch(
            "http://localhost:5000/students",
            {
                method: "POST",

                headers: {
                    "Content-Type": "application/json"
                },

                body: JSON.stringify(studentData)
            }
        );

        const data = await response.json();

        if (response.ok) {

            alert(data.message);

            loadStudents();

        } else {

            alert("Student add nahi hua!");

        }

    } catch (error) {

        console.error("Error:", error);
        alert("Something went wrong!");

    }
}