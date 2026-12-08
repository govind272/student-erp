const branchSelect = document.getElementById("branchSelect");
const yearSelect = document.getElementById("yearSelect");
const subjectSelect = document.getElementById("subjectSelect");
const daySelect = document.getElementById("daySelect");
const startTime = document.getElementById("startTime");
const endTime = document.getElementById("endTime");
const roomNo = document.getElementById("roomNo");
const timetableTable = document.getElementById("timetableTable");
const filterBranch = document.getElementById("filterBranch");
const filterYear = document.getElementById("filterYear");

async function loadSubjects() {

    try {

        const response = await apiFetch(
            "http://localhost:5000/subjects"
        );

        if (!response.ok) {
            throw new Error(`Failed to load subjects (${response.status})`);
        }

        const subjects = await response.json();

        subjects.forEach((subject) => {

            const option = document.createElement("option");
            option.value = subject.subject_id;
            option.textContent = `${subject.subject_code} - ${subject.subject_name}`;
            subjectSelect.appendChild(option);

        });

    } catch (error) {

        console.error("Subject load error:", error);

    }

}

// ===============================
// LOAD SUBJECTS
// ===============================

async function loadTimetable() {

    try {

        const response = await apiFetch(
            "http://localhost:5000/timetable"
        );

        const timetable = await response.json();

        timetableTable.innerHTML = "";


        if (timetable.length === 0) {

            timetableTable.innerHTML = `
                <tr>
                    <td colspan="9" style="text-align:center;">
                        No classes added yet
                    </td>
                </tr>
            `;

            return;

        }


        timetable.forEach((item) => {

            const start = item.start_time
                ? item.start_time.substring(0, 5)
                : "";

            const end = item.end_time
                ? item.end_time.substring(0, 5)
                : "";


            timetableTable.innerHTML += `

                <tr>

                    <td>${item.branch}</td>

                    <td>${item.year} Year</td>

                    <td>${item.day_of_week}</td>

                    <td>${item.subject_code}</td>

                    <td>${item.subject_name}</td>

                    <td>${start}</td>

                    <td>${end}</td>

                    <td>${item.room_no || "-"}</td>

                    <td>

                        <button
                            class="delete-btn"
                            onclick="deleteTimetable(${item.timetable_id})"
                        >
                            Delete
                        </button>

                    </td>

                </tr>

            `;

        });

    } catch (error) {

        console.error("Timetable load error:", error);

    }

}

async function addTimetable() {

    const branch = branchSelect.value;
    const year = yearSelect.value;
    const subject_id = subjectSelect.value;
    const day_of_week = daySelect.value;
    const start_time = startTime.value;
    const end_time = endTime.value;
    const room_no = roomNo.value.trim();


    // Validation
    if (
        !branch ||
        !year ||
        !subject_id ||
        !day_of_week ||
        !start_time ||
        !end_time
    ) {

        alert("Please fill all required fields!");

        return;

    }


    try {

        const response = await apiFetch(
            "http://localhost:5000/timetable",
            {
                method: "POST",

                headers: {
                    "Content-Type": "application/json"
                },

                body: JSON.stringify({
                    branch,
                    year,
                    subject_id,
                    day_of_week,
                    start_time,
                    end_time,
                    room_no
                })
            }
        );


        const data = await response.json();


        if (response.ok) {

            alert(data.message);

            loadTimetable();


            // Reset form
            branchSelect.value = "";
            yearSelect.value = "";
            subjectSelect.value = "";
            daySelect.value = "";
            startTime.value = "";
            endTime.value = "";
            roomNo.value = "";

        } else {

            alert(data.message || "Timetable add nahi hua!");

        }

    } catch (error) {

        console.error("Timetable add error:", error);

        alert("Something went wrong!");

    }

}


// ===============================
// DELETE TIMETABLE
// ===============================

async function deleteTimetable(id) {

    const confirmDelete = confirm(
        "Are you sure you want to delete this class?"
    );

    if (!confirmDelete) return;


    try {

        const response = await apiFetch(
            `http://localhost:5000/timetable/${id}`,
            {
                method: "DELETE"
            }
        );


        const data = await response.json();


        if (response.ok) {

            alert(data.message);

            loadTimetable();

        } else {

            alert(data.message || "Class delete nahi hui!");

        }

    } catch (error) {

        console.error("Timetable delete error:", error);

        alert("Something went wrong!");

    }

}
// ===============================
// FILTER TIMETABLE
// ===============================

function filterTimetable() {

    const selectedBranch = filterBranch.value;
    const selectedYear = filterYear.value;

    const rows = timetableTable.querySelectorAll("tr");

    rows.forEach((row) => {

        // "No classes added yet" wali row ignore
        if (row.cells.length < 9) {
            return;
        }

        const branch = row.cells[0].textContent.trim();
        const year = row.cells[1].textContent
            .trim()
            .split(" ")[0];


        let showRow = true;


        // Branch filter
        if (
            selectedBranch &&
            branch !== selectedBranch
        ) {

            showRow = false;

        }


        // Year filter
        if (
            selectedYear &&
            year !== selectedYear
        ) {

            showRow = false;

        }


        row.style.display = showRow
            ? ""
            : "none";

    });

}

// ===============================
// LOAD DATA WHEN PAGE OPENS
// ===============================

loadSubjects();
loadTimetable();
