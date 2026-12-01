import { mode } from "./config.js";
import { demoClient } from "./demo.js";
import { adminClient } from "./admin-client.js";

const demo = mode === "demo";
const client = demo ? demoClient : adminClient;
const pages = {
  shards: ["Shard Monitoring", "Monitor shard health, utilization, and queued requests.", [["Shard", "name"], ["Status", "status"], ["Load", "load", "%"], ["Queued requests", "queue"]]],
  archives: ["Archives", "Track archived records, processing status, and recent activity.", [["Archive shard", "name"], ["Status", "status"], ["Archived records", "records"], ["Last updated", "updatedAt"]]],
  quotas: ["Quotas", "Review and update quota limits by scope.", [["Scope", "scope"], ["Limit", "limit"]]],
  bans: ["Bans", "Review active bans and manage access by user principal.", [["Principal", "principal"], ["Ban reason", "reason"], ["Last updated", "updatedAt"]]],
  audit: ["Audit Log", "Review administrative actions, actors, and reasons.", [["Action", "action"], ["Target", "target"], ["Actor", "actor"], ["Reason", "reason"], ["Time", "updatedAt"]]]
};
const actionNames = { setQuota: "Set quota", ban: "Ban account", unban: "Lift ban" };
const byId = id => document.getElementById(id);
const tabs = [...document.querySelectorAll("[data-tab]")];
const sessionButton = byId("session");
const refresh = byId("refresh");
const view = byId("view");
const notice = byId("notice");
const dialog = byId("confirm");
const formatDate = new Intl.DateTimeFormat("en-US", { dateStyle: "medium", timeStyle: "short", timeZone: "UTC" });
let current = "shards";
let generation = 0;
let busy = false;

function el(tag, value, className) {
  const node = document.createElement(tag);
  if (value !== undefined) node.textContent = value;
  if (className) node.className = className;
  return node;
}

function renderTable(rows, columns, title) {
  const panel = el("section", undefined, "panel");
  panel.append(el("h2", title + " details"));
  if (!rows.length) {
    panel.append(el("p", "No records yet."));
    return panel;
  }
  const wrap = el("div", undefined, "table-wrap");
  const table = el("table");
  const head = table.createTHead().insertRow();
  for (const [label] of columns) {
    const th = el("th", label);
    th.scope = "col";
    head.append(th);
  }
  const body = table.createTBody();
  for (const row of rows) {
    const tr = body.insertRow();
    for (const [, key, suffix = ""] of columns) {
      const cell = tr.insertCell();
      const value = row[key];
      if (key === "status") {
        const warning = /High load|Degraded|Failed|Offline/.test(value);
        cell.append(el("span", value, warning ? "pill warn" : "pill"));
      } else if (key === "updatedAt" && value && !Number.isNaN(Date.parse(value))) {
        cell.textContent = formatDate.format(new Date(value)) + " UTC";
      } else if (key === "action") {
        cell.textContent = actionNames[value] ?? value;
      } else {
        cell.textContent = value == null ? "—" : value.toLocaleString("en-US") + suffix;
      }
    }
  }
  wrap.append(table);
  panel.append(wrap);
  return panel;
}

function renderMetrics(rows) {
  const grid = el("div", undefined, "metrics");
  const measures = [
    ["Chat shards", rows.length],
    ["Healthy", rows.filter(row => row.status === "Healthy").length],
    ["Queued requests", rows.reduce((total, row) => total + row.queue, 0)]
  ];
  for (const [label, value] of measures) {
    const card = el("div", undefined, "card");
    card.append(el("small", label), el("strong", value.toLocaleString("en-US")));
    grid.append(card);
  }
  return grid;
}

function field(form, label, name, type = "text") {
  const wrapper = el("label", label);
  const input = el("input");
  Object.assign(input, { name, type, required: true });
  if (type === "number") Object.assign(input, { min: "0", max: String(Number.MAX_SAFE_INTEGER), step: "1" });
  else input.maxLength = name === "reason" ? 300 : 128;
  wrapper.append(input);
  form.append(wrapper);
  return input;
}

function renderForm(tab) {
  const quota = tab === "quotas";
  const panel = el("section", undefined, "panel");
  panel.append(el("h2", quota ? "Set quota" : "Manage account access"));
  const form = el("form", undefined, "management");
  const action = el("select");
  if (!quota) {
    const label = el("label", "Action");
    for (const key of ["ban", "unban"]) {
      const option = el("option", actionNames[key]);
      option.value = key;
      action.append(option);
    }
    label.append(action);
    form.append(label);
  }
  const target = field(form, quota ? "Scope" : "Principal", "target");
  const limit = quota ? field(form, "Quota limit", "limit", "number") : null;
  const reason = field(form, "Reason", "reason");
  const submit = el("button", "Review action", "primary");
  form.append(submit);
  panel.append(form);
  form.addEventListener("submit", async event => {
    event.preventDefault();
    if (busy) return;
    const command = quota ? "setQuota" : action.value;
    const data = { target: target.value.trim(), reason: reason.value.trim() };
    if (quota) data.limit = limit.valueAsNumber;
    if (!data.target || !data.reason || (quota && (!Number.isSafeInteger(data.limit) || data.limit < 0))) {
      notice.textContent = "Enter a valid target, reason, and quota where applicable.";
      return;
    }
    byId("operation").textContent = [actionNames[command], data.target, quota ? "Limit " + data.limit : "", "Reason: " + data.reason].filter(Boolean).join(" · ");
    dialog.returnValue = "cancel";
    dialog.showModal();
    await new Promise(resolve => dialog.addEventListener("close", resolve, { once: true }));
    if (dialog.returnValue !== "confirm") return;
    busy = true;
    submit.disabled = true;
    refresh.disabled = true;
    sessionButton.disabled = true;
    tabs.forEach(button => { button.disabled = true; });
    notice.textContent = "Submitting action…";
    try {
      await client.mutate(command, data);
      await load(demo ? "Demo action recorded." : "Admin action submitted.");
    } catch (error) {
      notice.textContent = demo ? error.message : "The outcome could not be confirmed. Check the audit log before retrying.";
    } finally {
      busy = false;
      submit.disabled = false;
      refresh.disabled = false;
      sessionButton.disabled = demo;
      tabs.forEach(button => { button.disabled = false; });
    }
  });
  return panel;
}

async function load(message = "") {
  const request = ++generation;
  const tab = current;
  const [title, subtitle, columns] = pages[tab];
  byId("title").textContent = title;
  byId("subtitle").textContent = subtitle;
  tabs.forEach(button => {
    if (button.dataset.tab === tab) button.setAttribute("aria-current", "page");
    else button.removeAttribute("aria-current");
  });
  view.replaceChildren();
  byId("mode").textContent = demo ? "Demo data · Resets on reload" : "ICP Admin";
  sessionButton.hidden = !client || demo;
  refresh.hidden = !client;
  if (!client) {
    notice.textContent = "The admin backend is not configured.";
    return;
  }
  notice.textContent = "Loading…";
  sessionButton.disabled = true;
  try {
    const session = await client.session();
    if (request !== generation) return;
    sessionButton.textContent = session ? "Sign out" : "Admin sign-in";
    sessionButton.disabled = busy || demo;
    if (!session?.isAdmin) {
      notice.textContent = session ? "This identity does not have admin access." : "Sign in with an administrator identity.";
      return;
    }
    const rows = await client.list(tab);
    if (request !== generation) return;
    if (tab === "shards") view.append(renderMetrics(rows));
    view.append(renderTable(rows, columns, title));
    if (tab === "quotas" || tab === "bans") view.append(renderForm(tab));
    notice.textContent = message;
  } catch {
    if (request === generation) {
      sessionButton.textContent = "Sign out";
      sessionButton.disabled = busy || demo;
      notice.textContent = [message, "Data could not be loaded. Try refreshing."].filter(Boolean).join(" ");
    }
  }
}

let sessionRevision = 0;
sessionButton.addEventListener("click", async () => {
  const revision = ++sessionRevision;
  generation++;
  sessionButton.disabled = true;
  view.replaceChildren();
  try {
    if (await client.session()) await client.logout();
    else await client.login();
    if (revision === sessionRevision) await load();
  } catch {
    if (revision === sessionRevision) await load("The session could not be updated.");
  }
});
refresh.addEventListener("click", () => load());
tabs.forEach(button => button.addEventListener("click", () => {
  current = button.dataset.tab;
  load();
}));
load();
