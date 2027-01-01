const loginGate = document.querySelector("#admin-gate");
const dashboard = document.querySelector("#admin-dashboard");
const loginForm = document.querySelector("#admin-login-form");
const loginStatus = document.querySelector("#admin-login-status");
const dashboardStatus = document.querySelector("#admin-status");
const trackRows = document.querySelector("#admin-track-rows");
const memberRows = document.querySelector("#admin-member-rows");
const orderRows = document.querySelector("#admin-order-rows");
const orderTrackSelect = document.querySelector("#order-track");
let client = null;
let members = [];
let tracks = [];
const t = (key, values) => window.susboyI18n.t(key, values);

function setStatus(element, message, isError = false) {
  element.textContent = message;
  element.className = `form-status${isError ? " is-error" : ""}`;
}

function addCell(row, value, className = "") {
  const cell = document.createElement("td");
  cell.textContent = value;
  if (className) cell.className = className;
  row.append(cell);
  return cell;
}

function setEmptyRow(body, columnCount, message) {
  const row = document.createElement("tr");
  const cell = document.createElement("td");
  cell.colSpan = columnCount;
  cell.className = "table-empty";
  cell.textContent = message;
  row.append(cell);
  body.replaceChildren(row);
}

function displayDate(value) {
  if (!value) return "—";
  const locale = window.susboyI18n.language === "fa" ? "fa-IR-u-ca-persian" : "en";
  return new Intl.DateTimeFormat(locale, { dateStyle: "medium" }).format(new Date(value));
}

function licenseLabel(value) {
  return t(`admin.license.${value}`);
}

async function verifyAdminUser(user) {
  const { data: profile, error: profileError } = await client
    .from("profiles")
    .select("id, email, username, display_name, role")
    .eq("id", user.id)
    .maybeSingle();

  if (profileError) {
    await client.auth.signOut();
    setStatus(loginStatus, t("admin.verify-error", { error: profileError.message }), true);
    return;
  }
  if (!profile || profile.role !== "admin") {
    await client.auth.signOut();
    setStatus(loginStatus, t("admin.no-access"), true);
    return;
  }

  loginGate.hidden = true;
  dashboard.hidden = false;
  document.querySelector("#admin-identity").textContent = profile.email || profile.username;
  await loadDashboard();
}

async function signInAndVerify(email, password) {
  if (!client) {
    setStatus(loginStatus, t("admin.setup"), true);
    return;
  }

  setStatus(loginStatus, t("admin.checking"));
  try {
    let user;
    if (email.includes("@")) {
      const { data, error } = await client.auth.signInWithPassword({ email, password });
      if (error) {
        setStatus(loginStatus, error.message, true);
        return;
      }
      user = data.user;
    } else {
      const { data, error } = await client.functions.invoke("username-auth", {
        body: { action: "sign-in", username: email, password }
      });
      if (error) {
        setStatus(loginStatus, error.message, true);
        return;
      }
      const { data: sessionData, error: sessionError } = await client.auth.setSession(data.session);
      if (sessionError) {
        setStatus(loginStatus, sessionError.message, true);
        return;
      }
      user = sessionData.user;
    }
    if (user) await verifyAdminUser(user);
  } catch (error) {
    setStatus(loginStatus, error.message, true);
  }
}

async function loadDashboard() {
  setStatus(dashboardStatus, t("admin.loading"));
  const [siteResult, memberResult, trackResult, playResult, orderResult] = await Promise.all([
    client.from("site_stats").select("page_views").eq("id", 1).maybeSingle(),
    client.from("profiles").select("id, email, username, display_name, role, created_at").order("created_at", { ascending: false }),
    client.from("tracks").select("id, title, style, bpm, musical_key, audio_path, created_at").order("created_at", { ascending: false }),
    client.from("track_stats").select("track_id, play_count"),
    client.from("orders").select("id, user_id, customer_name, customer_email, track_id, track_title, license_type, status, created_at").order("created_at", { ascending: false })
  ]);

  const errors = [];
  if (siteResult.error) errors.push(`${t("admin.error.page-views")}: ${siteResult.error.message}`);
  if (memberResult.error) errors.push(`${t("admin.error.members")}: ${memberResult.error.message}`);
  if (trackResult.error) errors.push(`${t("admin.error.beats")}: ${trackResult.error.message}`);
  if (playResult.error) errors.push(`${t("admin.error.plays")}: ${playResult.error.message}`);
  if (orderResult.error) errors.push(`${t("admin.error.orders")}: ${orderResult.error.message}`);

  members = memberResult.data || [];
  tracks = trackResult.data || [];
  const playCounts = new Map((playResult.data || []).map((item) => [item.track_id, item.play_count]));
  const orders = orderResult.data || [];

  document.querySelector("#metric-page-views").textContent = siteResult.data ? String(siteResult.data.page_views) : "—";
  document.querySelector("#metric-members").textContent = memberResult.error ? "—" : String(members.length);
  document.querySelector("#metric-tracks").textContent = trackResult.error ? "—" : String(tracks.length);
  document.querySelector("#metric-orders").textContent = orderResult.error ? "—" : String(orders.filter((order) => order.status === "pending" || order.status === "confirmed").length);

  renderMembers(memberResult.error ? [] : members);
  renderTracks(trackResult.error ? [] : tracks, playResult.error ? new Map() : playCounts);
  renderOrders(orderResult.error ? [] : orders);
  populateTrackOptions();

  setStatus(dashboardStatus, errors.length ? errors.join(" | ") : t("admin.up-to-date"), errors.length > 0);
}

function renderMembers(items) {
  if (!items.length) {
    setEmptyRow(memberRows, 4, t("admin.no-members"));
    return;
  }

  const rows = items.map((member) => {
    const row = document.createElement("tr");
    addCell(row, member.username || member.display_name || "—");
    addCell(row, member.email || t("admin.member-no-email"));
    addCell(row, t(`admin.role.${member.role}`));
    addCell(row, displayDate(member.created_at));
    return row;
  });
  memberRows.replaceChildren(...rows);
}

function renderTracks(items, playCounts) {
  if (!items.length) {
    setEmptyRow(trackRows, 5, t("admin.no-beats"));
    return;
  }

  const rows = items.map((track) => {
    const row = document.createElement("tr");
    addCell(row, `${track.title} · ${track.bpm} ${t("unit.bpm")} · ${track.musical_key}`);
    addCell(row, t(`style.${track.style}`));
    addCell(row, String(playCounts.get(track.id) || 0));
    addCell(row, displayDate(track.created_at));
    const actionCell = document.createElement("td");
    const deleteButton = document.createElement("button");
    deleteButton.className = "table-action";
    deleteButton.type = "button";
    deleteButton.textContent = t("admin.delete");
    deleteButton.setAttribute("aria-label", t("admin.delete-track", { title: track.title }));
    deleteButton.addEventListener("click", () => deleteTrack(track));
    actionCell.append(deleteButton);
    row.append(actionCell);
    return row;
  });
  trackRows.replaceChildren(...rows);
}

function renderOrders(items) {
  if (!items.length) {
    setEmptyRow(orderRows, 4, t("admin.no-orders"));
    return;
  }

  const rows = items.map((order) => {
    const row = document.createElement("tr");
    const customer = document.createElement("td");
    customer.textContent = `${order.customer_name} · ${order.customer_email}`;
    row.append(customer);
    addCell(row, `${order.track_title} · ${licenseLabel(order.license_type)}`);
    const statusCell = document.createElement("td");
    const statusSelect = document.createElement("select");
    statusSelect.className = "status-select";
    statusSelect.setAttribute("aria-label", t("admin.order-status-label", { name: order.customer_name }));
    ["pending", "confirmed", "delivered", "cancelled"].forEach((status) => {
      const option = document.createElement("option");
      option.value = status;
      option.textContent = t(`admin.status.${status}`);
      statusSelect.append(option);
    });
    statusSelect.value = order.status;
    statusSelect.addEventListener("change", async () => {
      const nextStatus = statusSelect.value;
      statusSelect.disabled = true;
      const { error } = await client.from("orders").update({ status: nextStatus }).eq("id", order.id);
      statusSelect.disabled = false;
      if (error) {
        statusSelect.value = order.status;
        setStatus(dashboardStatus, t("admin.order-status-error", { error: error.message }), true);
        return;
      }
      order.status = nextStatus;
      setStatus(dashboardStatus, t("admin.order-status-updated"));
      document.querySelector("#metric-orders").textContent = String(
        items.filter((item) => item.status === "pending" || item.status === "confirmed").length
      );
    });
    statusCell.append(statusSelect);
    row.append(statusCell);
    addCell(row, displayDate(order.created_at));
    return row;
  });
  orderRows.replaceChildren(...rows);
}

function populateTrackOptions() {
  orderTrackSelect.replaceChildren();
  const placeholder = document.createElement("option");
  placeholder.value = "";
  placeholder.textContent = tracks.length ? t("admin.select-beat") : t("admin.add-beat-first");
  orderTrackSelect.append(placeholder);
  tracks.forEach((track) => {
    const option = document.createElement("option");
    option.value = track.id;
    option.textContent = track.title;
    orderTrackSelect.append(option);
  });
  orderTrackSelect.disabled = tracks.length === 0;
  document.querySelector("#order-form button[type=submit]").disabled = tracks.length === 0;
}

async function deleteTrack(track) {
  if (!window.confirm(t("admin.delete-confirm", { title: track.title }))) return;
  const { error } = await client.from("tracks").delete().eq("id", track.id);
  if (error) {
    setStatus(dashboardStatus, t("admin.delete-error", { error: error.message }), true);
    return;
  }

  const { error: storageError } = await client.storage.from("beats").remove([track.audio_path]);
  await loadDashboard();
  if (storageError) {
    setStatus(dashboardStatus, t("admin.file-delete-error", { error: storageError.message }), true);
  } else {
    setStatus(dashboardStatus, t("admin.deleted"));
  }
}

document.querySelector("#track-form").addEventListener("submit", async (event) => {
  event.preventDefault();
  if (!client) return;
  const form = event.currentTarget;
  const formData = new FormData(form);
  const audioFile = formData.get("audio-file");
  if (!(audioFile instanceof File) || audioFile.size === 0) {
    setStatus(dashboardStatus, t("admin.choose-audio"), true);
    return;
  }

  const safeName = audioFile.name.replace(/[^a-zA-Z0-9._-]/g, "-");
  const audioPath = `${crypto.randomUUID()}-${safeName}`;
  const submitButton = form.querySelector("button[type=submit]");
  submitButton.disabled = true;
  setStatus(dashboardStatus, t("admin.uploading"));

  const { error: uploadError } = await client.storage.from("beats").upload(audioPath, audioFile, {
    contentType: audioFile.type || "application/octet-stream",
    upsert: false
  });
  if (uploadError) {
    submitButton.disabled = false;
    setStatus(dashboardStatus, t("admin.upload-error", { error: uploadError.message }), true);
    return;
  }

  const { error: insertError } = await client.from("tracks").insert({
    title: formData.get("title").trim(),
    mood: formData.get("mood").trim(),
    style: formData.get("style"),
    bpm: Number(formData.get("bpm")),
    musical_key: formData.get("musical-key").trim(),
    audio_path: audioPath
  });
  if (insertError) {
    const { error: cleanupError } = await client.storage.from("beats").remove([audioPath]);
    submitButton.disabled = false;
    setStatus(
      dashboardStatus,
      cleanupError
        ? t("admin.save-cleanup-error", { error: insertError.message, cleanupError: cleanupError.message })
        : t("admin.save-error", { error: insertError.message }),
      true
    );
    return;
  }

  form.reset();
  submitButton.disabled = false;
  await loadDashboard();
  setStatus(dashboardStatus, t("admin.added-beat"));
});

document.querySelector("#order-form").addEventListener("submit", async (event) => {
  event.preventDefault();
  if (!client) return;
  const formData = new FormData(event.currentTarget);
  const track = tracks.find((item) => item.id === formData.get("track-id"));
  if (!track) {
    setStatus(dashboardStatus, t("admin.valid-beat"), true);
    return;
  }

  const email = formData.get("customer-email").trim();
  const member = members.find((item) => item.email && item.email.toLowerCase() === email.toLowerCase());
  const { error } = await client.from("orders").insert({
    user_id: member ? member.id : null,
    customer_name: formData.get("customer-name").trim(),
    customer_email: email,
    track_id: track.id,
    track_title: track.title,
    license_type: formData.get("license-type"),
    notes: formData.get("notes").trim()
  });
  if (error) {
    setStatus(dashboardStatus, t("admin.add-order-error", { error: error.message }), true);
    return;
  }

  event.currentTarget.reset();
  await loadDashboard();
  setStatus(dashboardStatus, t("admin.order-added"));
});

loginForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  await signInAndVerify(
    document.querySelector("#admin-email").value.trim(),
    document.querySelector("#admin-password").value
  );
});

document.querySelector("#refresh-dashboard").addEventListener("click", loadDashboard);
document.querySelector("#admin-sign-out").addEventListener("click", async () => {
  const { error } = await client.auth.signOut();
  if (error) {
    setStatus(dashboardStatus, t("admin.sign-out-error", { error: error.message }), true);
    return;
  }
  dashboard.hidden = true;
  loginGate.hidden = false;
  loginForm.reset();
  setStatus(loginStatus, t("admin.signed-out"));
});

try {
  client = window.createSusboySupabaseClient();
  if (!client) {
    setStatus(loginStatus, t("admin.setup"), true);
    document.querySelector("#admin-login-form button[type=submit]").disabled = true;
  } else {
    client.auth.getSession().then(({ data, error }) => {
      if (error) {
        setStatus(loginStatus, error.message, true);
        return;
      }

      document.addEventListener("susboy-language-change", () => {
        if (!client) setStatus(loginStatus, t("admin.setup"), true);
        else if (!dashboard.hidden) loadDashboard();
      });
      if (data.session) verifyAdminUser(data.session.user);
    });
  }
} catch (error) {
  setStatus(loginStatus, error.message, true);
  document.querySelector("#admin-login-form button[type=submit]").disabled = true;
}
