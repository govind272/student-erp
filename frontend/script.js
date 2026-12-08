const form = document.querySelector("form");

form.addEventListener("submit", function (e) {
    e.preventDefault();

    const username = document.querySelector(
        'input[type="text"]'
    ).value;

    const password = document.querySelector(
        'input[type="password"]'
    ).value;

    if (username === "" || password === "") {
        alert("Please enter username and password!");
        return;
    }

    alert("Login successful!");
});