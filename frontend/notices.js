const noticeTable = document.getElementById("noticeTable");
const titleInput = document.getElementById("title");
const messageInput = document.getElementById("message");


// ===============================
// LOAD ALL NOTICES
// ===============================

async function loadNotices() {

    try {

        const response = await apiFetch(
            "http://localhost:5000/notices"
        );

        const notices = await response.json();

        noticeTable.innerHTML = "";

        if (notices.length === 0) {

            noticeTable.innerHTML = `
                <tr>
                    <td colspan="5" style="text-align:center;">
                        No notices available
                    </td>
                </tr>
            `;

            return;

        }


        notices.forEach((notice) => {

            const date = new Date(
                notice.posted_date
            ).toLocaleDateString();


            noticeTable.innerHTML += `

                <tr>

                    <td>${notice.title}</td>

                    <td>${notice.message}</td>

                    <td>${notice.posted_by || "Admin"}</td>

                    <td>${date}</td>

                    <td>
                        <button
                            class="delete-btn"
                            onclick="deleteNotice(${notice.notice_id})"
                        >
                            Delete
                        </button>
                    </td>

                </tr>

            `;

        });

    } catch (error) {

        console.error("Notice load error:", error);

    }

}


// ===============================
// ADD NOTICE
// ===============================

async function addNotice() {

    const title = titleInput.value.trim();
    const message = messageInput.value.trim();


    if (!title || !message) {

        alert("Please fill all fields!");

        return;

    }


    try {

        const response = await apiFetch(
            "http://localhost:5000/notices",
            {

                method: "POST",

                headers: {
                    "Content-Type": "application/json"
                },

                body: JSON.stringify({

                    title: title,
                    message: message,
                    posted_by: "Admin"

                })

            }
        );


        const data = await response.json();


        if (response.ok) {

            alert(data.message);

            // Clear inputs
            titleInput.value = "";
            messageInput.value = "";

            // Refresh notices
            loadNotices();

        } else {

            alert(data.message || "Notice add nahi hua!");

        }

    } catch (error) {

        console.error("Notice add error:", error);

        alert("Something went wrong!");

    }

}


// ===============================
// DELETE NOTICE
// ===============================

async function deleteNotice(id) {

    const confirmDelete = confirm(
        "Are you sure you want to delete this notice?"
    );

    if (!confirmDelete) return;


    try {

        const response = await apiFetch(
            `http://localhost:5000/notices/${id}`,
            {
                method: "DELETE"
            }
        );


        const data = await response.json();


        if (response.ok) {

            alert(data.message);

            // Refresh notices
            loadNotices();

        } else {

            alert(data.message || "Notice delete nahi hua!");

        }

    } catch (error) {

        console.error("Notice delete error:", error);

        alert("Something went wrong!");

    }

}


// ===============================
// LOAD NOTICES WHEN PAGE OPENS
// ===============================

loadNotices();