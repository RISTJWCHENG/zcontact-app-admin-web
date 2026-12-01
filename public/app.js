import { datasets, presets } from "./demo.js";

const groups = {
  Workspace: { overview: "Overview", settings: "App Presets" },
  Directory: { users: "Users", groups: "Groups", communities: "Communities", channels: "Channels" },
  Infrastructure: { canisters: "Canisters", shards: "Shards", archives: "Archives", quotas: "Quotas" },
  Governance: { security: "Security & Access", bans: "Community Bans", audit: "Audit Log" }
};
const labels = Object.assign({}, ...Object.values(groups));
const state = { tables: structuredClone(datasets), settings: structuredClone(presets) };
const view = document.querySelector("#view");
const notice = document.querySelector("#notice");
const dialog = document.querySelector("#dialog");
const confirm = document.querySelector("#confirm");
let pendingAction;

function element(tag, value, className) {
  const node = document.createElement(tag);
  if (value !== undefined) node.textContent = value;
  if (className) node.className = className;
  return node;
}

function link(key, label = labels[key]) {
  const anchor = element("a", label);
  anchor.href = "#" + key;
  return anchor;
}

const nav = document.querySelector("#nav");
for (const [section, pages] of Object.entries(groups)) {
  const list = element("section", undefined, "nav-group");
  list.append(element("p", section));
  for (const key of Object.keys(pages)) list.append(link(key));
  nav.append(list);
}

function audit(action, target, reason) {
  const date = new Intl.DateTimeFormat("en", { dateStyle: "medium", timeStyle: "short" }).format(new Date());
  state.tables.audit.rows.unshift([action, target, "demo-admin", reason, date]);
}

function openDialog(title, body, onConfirm) {
  dialog.returnValue = "";
  document.querySelector("#dialog-title").textContent = title;
  document.querySelector("#dialog-body").replaceChildren(body);
  confirm.hidden = !onConfirm;
  pendingAction = onConfirm;
  dialog.showModal();
}

dialog.addEventListener("close", () => {
  const action = pendingAction;
  pendingAction = undefined;
  if (dialog.returnValue === "confirm" && action) action();
});

function format(value) {
  return typeof value === "number" ? value.toLocaleString("en-US") : value;
}

function badge(value) {
  const tone = ["Restricted", "High load", "Near limit", "In progress"].includes(value) ? "warning" :
    ["Healthy", "Active", "Verified"].includes(value) ? "good" : "neutral";
  return element("span", value, "badge " + tone);
}

function recordDetails(key, row) {
  const { fields } = state.tables[key];
  const detail = element("dl");
  for (const [index, field] of fields.entries()) detail.append(element("dt", field), element("dd", format(row[index])));
  openDialog(String(row[0]), detail);
}

function tableFor(key, rows, details = true) {
  const wrap = element("div", undefined, "table-wrap");
  const table = element("table");
  const fields = state.tables[key].fields;
  const header = table.createTHead().insertRow();
  for (const field of [...fields, ...(details ? ["Details"] : [])]) {
    const cell = element("th", field);
    cell.scope = "col";
    header.append(cell);
  }
  const body = table.createTBody();
  for (const row of rows) {
    const tr = body.insertRow();
    for (const [index, value] of row.entries()) {
      const cell = tr.insertCell();
      if (fields[index] === "Status") cell.append(badge(value));
      else cell.textContent = format(value);
    }
    if (details) {
      const button = element("button", "View", "text-button");
      button.addEventListener("click", () => recordDetails(key, row));
      tr.insertCell().append(button);
    }
  }
  if (!rows.length) {
    const empty = body.insertRow().insertCell();
    empty.colSpan = fields.length + (details ? 1 : 0);
    empty.textContent = "No matching records.";
  }
  wrap.append(table);
  return wrap;
}

function overview() {
  const grid = element("div", undefined, "metrics");
  for (const [label, value, key] of [
    ["Users", state.tables.users.rows.length, "users"],
    ["Communities", state.tables.communities.rows.length, "communities"],
    ["Chat shards", state.tables.shards.rows.length, "shards"],
    ["Canisters", state.tables.canisters.rows.length, "canisters"]
  ]) {
    const card = link(key, "");
    card.className = "metric";
    card.append(element("span", label), element("strong", format(value)), element("small", "View " + labels[key].toLowerCase() + " →"));
    grid.append(card);
  }
  const panels = element("div", undefined, "overview-grid");
  const utilization = element("section", undefined, "panel chart");
  utilization.append(element("h2", "Shard utilization"), element("p", "Allocated accounts as a share of capacity"));
  for (const [name, , , percent, status] of state.tables.shards.rows) {
    const row = element("div", undefined, "bar-row");
    const meter = element("meter");
    Object.assign(meter, { min: 0, max: 100, value: Number.parseInt(percent, 10), low: 0, high: 85, optimum: 20 });
    meter.setAttribute("aria-label", name + " utilization");
    row.append(element("span", name), meter, element("strong", percent), badge(status));
    utilization.append(row);
  }
  const resources = element("section", undefined, "panel resources");
  resources.append(element("h2", "Canister health"));
  for (const [name, , storage, , status] of state.tables.canisters.rows) {
    const row = element("div", undefined, "resource");
    row.append(element("span", name), element("small", storage), badge(status));
    resources.append(row);
  }
  panels.append(utilization, resources);
  const recent = element("section", undefined, "panel recent");
  const heading = element("div", undefined, "toolbar");
  heading.append(element("h2", "Recent activity"), link("audit", "View audit log"));
  recent.append(heading, tableFor("audit", state.tables.audit.rows.slice(0, 4), false));
  view.append(grid, panels, recent);
}

function addLabel(form, title, input) {
  const label = element("label", title);
  label.append(input);
  form.append(label);
}

function managementForm(key) {
  const quota = key === "quotas";
  const panel = element("section", undefined, "panel editor");
  panel.append(element("h2", quota ? "Update a quota" : "Manage a community ban"));
  const form = element("form", undefined, "editor-form");
  const target = element("select");
  for (const row of state.tables[quota ? "quotas" : "communities"].rows) target.add(new Option(row[0], row[0]));
  addLabel(form, quota ? "Scope" : "Community", target);
  const value = element("input");
  value.required = true;
  if (quota) Object.assign(value, { type: "number", min: "0", max: "1000000000", step: "1" });
  else Object.assign(value, { placeholder: "demo-user-maya", maxLength: 128 });
  addLabel(form, quota ? "Limit (MB)" : "User principal", value);
  const action = element("select");
  if (!quota) {
    action.add(new Option("Ban", "Ban"));
    action.add(new Option("Lift ban", "Lift ban"));
    addLabel(form, "Action", action);
  }
  const reason = element("input");
  Object.assign(reason, { required: true, maxLength: 240 });
  addLabel(form, "Reason", reason);
  form.append(element("button", "Review change", "primary"));
  form.addEventListener("submit", event => {
    event.preventDefault();
    const scope = target.value;
    const input = value.value.trim();
    const justification = reason.value.trim();
    const operation = quota ? "Update quota" : action.value;
    if (!input || !justification) {
      notice.textContent = "Enter a target and reason.";
      return;
    }
    const description = quota ? scope + " · " + input + " MB" : scope + " · " + input;
    openDialog(operation, element("p", description + " · " + justification), () => {
      if (quota) {
        const row = state.tables.quotas.rows.find(record => record[0] === scope);
        row[2] = Number(input);
        row[4] = row[1] > row[2] ? "Over limit" : row[1] >= row[2] * 0.85 ? "Near limit" : "Healthy";
      } else {
        const rows = state.tables.bans.rows;
        const index = rows.findIndex(row => row[0] === scope && row[1] === input);
        if (operation === "Ban" && index < 0) rows.push([scope, input, justification, "Active"]);
        else if (operation === "Lift ban" && index >= 0) rows.splice(index, 1);
        else {
          notice.textContent = index >= 0 ? "This ban already exists." : "No active ban matches that community and user.";
          return;
        }
      }
      audit(operation, description, justification);
      render("Demo change recorded.");
    });
  });
  panel.append(form);
  return panel;
}

function directory(key) {
  const panel = element("section", undefined, "panel");
  const toolbar = element("div", undefined, "toolbar");
  const search = element("input");
  Object.assign(search, { type: "search", placeholder: "Filter records…" });
  search.setAttribute("aria-label", "Filter records");
  const count = element("span", undefined, "count");
  count.setAttribute("aria-live", "polite");
  toolbar.append(count, search);
  const results = element("div");
  function filter() {
    const query = search.value.trim().toLowerCase();
    const rows = state.tables[key].rows.filter(row => row.some(value => String(value).toLowerCase().includes(query)));
    count.textContent = rows.length + (rows.length === 1 ? " record" : " records");
    results.replaceChildren(tableFor(key, rows));
  }
  search.addEventListener("input", filter);
  filter();
  panel.append(toolbar, results);
  view.append(panel);
  if (key === "bans" || key === "quotas") view.append(managementForm(key));
}

function settings() {
  const form = element("form", undefined, "settings-form");
  const grid = element("div", undefined, "settings-grid");
  const inputs = [];
  const choices = {
    "Default landing page": ["Chats", "Communities", "Channels"],
    "Default theme": ["System", "Light", "Dark"],
    "Message density": ["Comfortable", "Compact"]
  };
  for (const [group, values] of Object.entries(state.settings)) {
    const card = element("section", undefined, "panel settings-card");
    card.append(element("h2", group));
    for (const [field, value] of Object.entries(values)) {
      const input = element(choices[field] ? "select" : "input");
      if (choices[field]) {
        for (const choice of choices[field]) input.add(new Option(choice, choice));
      } else {
        input.type = typeof value === "boolean" ? "checkbox" : field === "Accent color" ? "color" : "text";
        input.required = input.type === "text";
        if (input.type === "text") input.maxLength = 60;
      }
      if (input.type === "checkbox") input.checked = value;
      else input.value = value;
      addLabel(card, field, input);
      inputs.push([group, field, input]);
    }
    grid.append(card);
  }
  form.append(grid, element("button", "Save demo presets", "primary"));
  form.addEventListener("submit", event => {
    event.preventDefault();
    if (inputs.some(([, , input]) => input.type === "text" && !input.value.trim())) {
      notice.textContent = "Enter an app name.";
      return;
    }
    for (const [group, field, input] of inputs) {
      state.settings[group][field] = input.type === "checkbox" ? input.checked : input.value.trim();
    }
    audit("Update app presets", "App appearance and defaults", "Preview settings");
    notice.textContent = "Demo presets saved.";
  });
  view.append(form);
}

function render(message = "") {
  const route = location.hash.slice(1);
  const key = Object.hasOwn(labels, route) ? route : "overview";
  document.querySelector("#breadcrumb").textContent = "Dashboard / " + labels[key];
  document.querySelector("#title").textContent = labels[key];
  document.querySelector("#subtitle").textContent = {
    overview: "Monitor your social platform, infrastructure, and administrative activity.",
    settings: "Manage the default appearance, navigation, and privacy preferences for zcontact."
  }[key] ?? state.tables[key].description;
  for (const anchor of nav.querySelectorAll("a")) {
    if (anchor.hash === "#" + key) anchor.setAttribute("aria-current", "page");
    else anchor.removeAttribute("aria-current");
  }
  notice.textContent = message;
  view.replaceChildren();
  if (key === "overview") overview();
  else if (key === "settings") settings();
  else directory(key);
}

document.querySelector("#reset").addEventListener("click", () => {
  openDialog("Reset demo?", element("p", "This clears changes made during this preview session."), () => {
    state.tables = structuredClone(datasets);
    state.settings = structuredClone(presets);
    render("Demo reset.");
  });
});
window.addEventListener("hashchange", () => render());
render();
