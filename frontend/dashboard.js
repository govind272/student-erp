const totalStudents = document.getElementById("totalStudents");
const totalFaculty = document.getElementById("totalFaculty");
const totalSubjects = document.getElementById("totalSubjects");


// ===============================
// LOAD TOTAL STUDENTS
// ===============================

async function loadStudentsCount() {

    try {

        const response = await fetch(
            "http://localhost:5000/students"
        );

        const students = await response.json();

        totalStudents.textContent = students.length;

    } catch (error) {

        console.error("Student count error:", error);

    }

}


// ===============================
// LOAD TOTAL FACULTY
// ===============================

async function loadFacultyCount() {

    try {

        const response = await fetch(
            "http://localhost:5000/faculty"
        );

        const faculty = await response.json();

        totalFaculty.textContent = faculty.length;

    } catch (error) {

        console.error("Faculty count error:", error);

    }

}


// ===============================
// LOAD TOTAL SUBJECTS
// ===============================

async function loadSubjectsCount() {

    try {

        const response = await fetch(
            "http://localhost:5000/subjects"
        );

        const subjects = await response.json();

        totalSubjects.textContent = subjects.length;

    } catch (error) {

        console.error("Subject count error:", error);

    }

}


// ===============================
// LOAD ALL COUNTS
// ===============================

loadStudentsCount();
loadFacultyCount();
loadSubjectsCount();