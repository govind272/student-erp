const studentSelect = document.getElementById("studentSelect");
const totalAmount = document.getElementById("totalAmount");
const feesTable = document.getElementById("feesTable");


// =================================
// LOAD STUDENTS
// =================================

async function loadStudents() {

    try {

        const response = await apiFetch(
            "http://localhost:5000/students"
        );

        const students = await response.json();


        students.forEach((student) => {

            studentSelect.innerHTML += `
                <option value="${student.student_id}">
                    ${student.name} (${student.enrollment_no})
                </option>
            `;

        });

    } catch (error) {

        console.error("Student load error:", error);

    }

}


// =================================
// LOAD FEES
// =================================

async function loadFees() {

    try {

        const response = await apiFetch(
            "http://localhost:5000/fees"
        );

        const fees = await response.json();

        feesTable.innerHTML = "";


        if (fees.length === 0) {

            feesTable.innerHTML = `
                <tr>
                    <td colspan="9" style="text-align:center;">
                        No fee records found
                    </td>
                </tr>
            `;

            return;

        }


        fees.forEach((fee) => {

            feesTable.innerHTML += `
                <tr>

                    <td>${fee.name}</td>

                    <td>${fee.enrollment_no}</td>

                    <td>${fee.branch}</td>

                    <td>${fee.year}</td>

                    <td>₹${fee.total_amount}</td>

                    <td>₹${fee.paid_amount}</td>

                    <td>₹${fee.due_amount}</td>

                    <td>${fee.payment_status}</td>

                    <td>

    ${fee.payment_status === "Paid"

                    ? `<span style="color: green; font-weight: bold;">
                ✓ Paid
           </span>`

                    : `<button
                class="pay-btn"
                onclick="makePayment(${fee.fee_id})"
           >
                💰 Pay
           </button>`
                }

</td>

                </tr>
            `;

        });

    } catch (error) {

        console.error("Fees load error:", error);

    }

}


// =================================
// ADD FEE
// =================================

async function addFee() {

    const student_id = studentSelect.value;
    const total_amount = totalAmount.value;


    if (!student_id || !total_amount) {

        alert("Please select student and enter fee amount!");

        return;

    }


    try {

        const response = await apiFetch(
            "http://localhost:5000/fees",
            {

                method: "POST",

                headers: {
                    "Content-Type": "application/json"
                },

                body: JSON.stringify({
                    student_id,
                    total_amount
                })

            }
        );


        const data = await response.json();


        if (response.ok) {

            alert(data.message);

            loadFees();

            studentSelect.value = "";
            totalAmount.value = "";

        } else {

            alert(data.message || "Fee add nahi hui!");

        }

    } catch (error) {

        console.error("Add fee error:", error);

        alert("Something went wrong!");

    }

}


// =================================
// MAKE PAYMENT
// =================================

async function makePayment(feeId) {

    const amount = prompt(
        "Enter payment amount:"
    );


    if (!amount) return;


    try {

        const response = await apiFetch(
            `http://localhost:5000/fees/${feeId}`,
            {

                method: "PUT",

                headers: {
                    "Content-Type": "application/json"
                },

                body: JSON.stringify({
                    paid_amount: amount
                })

            }
        );


        const data = await response.json();


        if (response.ok) {

            alert(data.message);

            loadFees();

        } else {

            alert(data.message || "Payment update nahi hua!");

        }

    } catch (error) {

        console.error("Payment error:", error);

        alert("Something went wrong!");

    }

}


// =================================
// LOAD DATA
// =================================

loadStudents();
loadFees();