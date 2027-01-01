const accountForm = document.querySelector("#account-form");
const accountAccess = document.querySelector("#account-access");
const accountSession = document.querySelector("#account-session");
const accountStatus = document.querySelector("#account-status");
const accountHeading = document.querySelector("#account-heading");
const usernameInput = document.querySelector("#account-username");
const usernameLabel = document.querySelector("#username-label");
const passwordInput = document.querySelector("#account-password");
const accountSubmit = document.querySelector("#account-submit");
const signInTab = document.querySelector("#sign-in-tab");
const signUpTab = document.querySelector("#sign-up-tab");
let mode = "sign-in";
let client = null;
let clientSetupMessage = "";
const t = (key, values) => window.susboyI18n.t(key, values);

function setStatus(message, isError = false) {
  accountStatus.textContent = message;
  accountStatus.className = `form-status${isError ? " is-error" : ""}`;
}

function setMode(nextMode) {
  mode = nextMode;
  const isSignUp = mode === "sign-up";
  usernameInput.autocomplete = "username";
  usernameLabel.textContent = t(isSignUp ? "account.username-signup" : "account.username");
  if (isSignUp) {
    usernameInput.minLength = 3;
    usernameInput.maxLength = 24;
    usernameInput.pattern = "[A-Za-z0-9_]{3,24}";
    usernameInput.title = t("account.username-hint");
  } else {
    usernameInput.removeAttribute("minlength");
    usernameInput.removeAttribute("maxlength");
    usernameInput.removeAttribute("pattern");
    usernameInput.removeAttribute("title");
  }
  passwordInput.autocomplete = isSignUp ? "new-password" : "current-password";
  accountHeading.textContent = t(isSignUp ? "account.create-heading" : "account.heading");
  accountSubmit.innerHTML = `${t(isSignUp ? "account.sign-up" : "account.sign-in")} <span aria-hidden="true">↗</span>`;
  signInTab.classList.toggle("is-active", !isSignUp);
  signUpTab.classList.toggle("is-active", isSignUp);
  signInTab.setAttribute("aria-selected", String(!isSignUp));
  signUpTab.setAttribute("aria-selected", String(isSignUp));
  setStatus(clientSetupMessage, Boolean(clientSetupMessage));
}

function showSignedIn(user) {
  accountAccess.hidden = true;
  accountSession.hidden = false;
  document.querySelector("#session-email").textContent =
    user.user_metadata?.username || user.email || "Signed-in member";
}

signInTab.addEventListener("click", () => setMode("sign-in"));
signUpTab.addEventListener("click", () => setMode("sign-up"));

accountForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  if (!client) {
    setStatus(t("account.setup"), true);
    return;
  }

  const username = usernameInput.value.trim().toLowerCase();
  const password = passwordInput.value;
  accountSubmit.disabled = true;
  setStatus(t(mode === "sign-up" ? "account.creating" : "account.signing-in"));

  try {
    if (mode === "sign-in" && username.includes("@")) {
      const { data, error } = await client.auth.signInWithPassword({ email: username, password });
      if (error) {
        setStatus(error.message, true);
        return;
      }
      if (data.user) showSignedIn(data.user);
      return;
    }

    const { data, error } = await client.functions.invoke("username-auth", {
      body: { action: mode, username, password }
    });
    if (error) {
      setStatus(error.message, true);
      return;
    }
    if (!data?.session?.access_token || !data.session.refresh_token) {
      setStatus(t("account.session-incomplete"), true);
      return;
    }

    const { data: sessionData, error: sessionError } = await client.auth.setSession(data.session);
    if (sessionError) {
      setStatus(t("account.session-error", { error: sessionError.message }), true);
      return;
    }
    if (sessionData.user) showSignedIn(sessionData.user);
  } catch (error) {
    setStatus(error.message, true);
  } finally {
    accountSubmit.disabled = false;
  }
});

document.querySelector("#sign-out").addEventListener("click", async () => {
  const { error } = await client.auth.signOut();
  if (error) {
    document.querySelector("#session-status").textContent = t("account.sign-out-error", { error: error.message });
    document.querySelector("#session-status").classList.add("is-error");
    return;
  }
  accountSession.hidden = true;
  accountAccess.hidden = false;
  accountForm.reset();
  accountSubmit.disabled = false;
  document.querySelector("#session-status").textContent = "";
  setMode("sign-in");
});

try {
  client = window.createSusboySupabaseClient();
  if (!client) {
    clientSetupMessage = t("account.setup");
    setStatus(clientSetupMessage, true);
    accountSubmit.disabled = true;
  } else {
    client.auth.getSession().then(({ data, error }) => {
      if (error) {
        setStatus(error.message, true);
        return;
      }
      if (data.session) showSignedIn(data.session.user);
    });
  }
} catch (error) {
  setStatus(error.message, true);
  accountSubmit.disabled = true;
}

document.addEventListener("susboy-language-change", () => {
  setMode(mode);
  if (!client) {
    clientSetupMessage = t("account.setup");
    setStatus(clientSetupMessage, true);
  }
});
