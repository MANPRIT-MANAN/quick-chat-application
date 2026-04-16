const form = document.getElementById("auth-form");
const statusLine = document.getElementById("auth-status");
const nameField = document.getElementById("name");
const emailField = document.getElementById("email");
const passwordField = document.getElementById("password");
const submitButton = document.getElementById("submit-btn");
const tabs = document.querySelectorAll(".tab-btn");

let mode = "login";

if (window.quickChat.getToken()) {
  window.location.href = "/chat.html";
}

function refreshMode() {
  tabs.forEach((tab) => tab.classList.toggle("active", tab.dataset.mode === mode));
  nameField.parentElement.style.display = mode === "register" ? "grid" : "none";
  submitButton.textContent = mode === "register" ? "Create account" : "Login";
  statusLine.textContent = "";
}

tabs.forEach((tab) => {
  tab.addEventListener("click", () => {
    mode = tab.dataset.mode;
    refreshMode();
  });
});

form.addEventListener("submit", async (event) => {
  event.preventDefault();

  try {
    const data = await window.quickChat.api(
      mode === "register" ? "/api/auth/register" : "/api/auth/login",
      {
        method: "POST",
        body: JSON.stringify({
          name: nameField.value,
          email: emailField.value,
          password: passwordField.value,
        }),
      }
    );

    window.quickChat.setToken(data.token);
    statusLine.textContent = "Success. Opening your inbox...";
    window.location.href = "/chat.html";
  } catch (error) {
    statusLine.textContent = error.message;
  }
});

refreshMode();
