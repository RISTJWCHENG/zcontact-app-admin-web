import { datasets, incidentDetails, presets } from "./demo.js";

const groups = {
  Workspace: { overview: "Overview", settings: "App Presets" },
  Directory: { users: "Users", groups: "Groups", communities: "Communities", channels: "Channels" },
  Operations: { incidents: "Operational Alerts", canisters: "Canisters", shards: "Shards", archives: "Archives", quotas: "Quotas" },
  "Moderation & Access": { bans: "Community Bans", security: "Roles & Permissions", audit: "Audit Log" }
};
const labels = Object.assign({}, ...Object.values(groups));
const state = { tables: structuredClone(datasets), settings: structuredClone(presets) };
const incidentPolicies = {
  "Low cycles": ["Warning", "The canister is below the demo cycles threshold.", "Check cycles and recent consumption."],
  Degraded: ["Warning", "Requests may be slower or fail intermittently.", "Check the service and its upstream dependencies."],
  Offline: ["Critical", "This canister is unavailable in the preview scenario.", "Check service status and confirm the affected routes."],
  Failed: ["Critical", "The archive job could not produce a verified snapshot.", "Check the source shard and audit activity."],
  "High load": ["Warning", "Shard utilization is elevated.", "Review capacity and account distribution."],
  "Over limit": ["Critical", "This storage scope exceeds its quota.", "Review storage usage and the configured limit."],
  "Near limit": ["Warning", "This storage scope is approaching its quota.", "Review the latest usage before adjusting its limit."]
};
const incidentSources = new Map();
const incidentHandling = new Map();
const incidentRows = [];
function seedIncidentHandling() {
  incidentHandling.clear();
  const examples = [
    ["Search", "In progress", "demo-admin", "2026-12-01T10:20:00Z", "Checking the projected cycles runway."],
    ["Gateway", "In progress", "demo-operator", "2026-12-01T11:05:00Z", "Comparing regional latency."],
    ["Archive replica", "Resolved", "demo-operator", "2026-12-01T12:15:00Z", "Replica restored; awaiting the next telemetry sample."]
  ];
  for (const [resource, status, owner, updatedAt, reason] of examples) {
    incidentHandling.set("Canisters/" + resource, { status, owner, updatedAt, notes: [updatedAt + " · " + owner + " · " + reason] });
    state.tables.audit.rows.unshift(["Update incident handling", resource, owner, reason, updatedAt]);
  }
}
seedIncidentHandling();
function refreshIncidents() {
  incidentSources.clear();
  incidentRows.length = 0;
  for (const key of ["canisters", "archives", "shards", "quotas"]) {
    const { fields, rows } = state.tables[key];
    const statusIndex = fields.indexOf("Status");
    for (const row of rows) {
      const title = row[0];
      const status = row[statusIndex];
      const policy = incidentPolicies[status];
      if (!policy) continue;
      const [severity, impact, next] = policy;
      const detail = Object.hasOwn(incidentDetails, title) ? incidentDetails[title] : { impact, next };
      const reported = detail.since ?? (key === "archives" ? row[3] : "Dec 1, 2026 · 11:00 UTC");
      incidentSources.set(labels[key] + "/" + title, { key, row, detail });
      const handling = incidentHandling.get(labels[key] + "/" + title);
      incidentRows.push([title, labels[key], severity, status, reported, handling?.status ?? "Unassigned", handling?.owner ?? "—", handling?.updatedAt ?? "—"]);
    }
  }
  incidentRows.sort((left, right) => Number(right[2] === "Critical") - Number(left[2] === "Critical"));
  state.tables.incidents = {
    description: "Investigate simulated infrastructure and storage alerts by severity.",
    fields: ["Resource", "Area", "Severity", "Status", "First observed", "Handling", "Owner", "Last updated (UTC)"],
    rows: incidentRows
  };
}
refreshIncidents();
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

function openDialog(title, body, onConfirm, confirmLabel = "Confirm") {
  dialog.returnValue = "";
  document.querySelector("#dialog-title").textContent = title;
  document.querySelector("#dialog-body").replaceChildren(body);
  confirm.hidden = !onConfirm;
  confirm.textContent = confirmLabel;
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
  const tone = ["Suspended", "Over limit", "Failed", "Offline", "Critical"].includes(value) ? "danger" :
    ["Restricted", "High load", "Near limit", "In progress", "Low cycles", "Degraded", "Queued", "Warning"].includes(value) ? "warning" :
    ["Healthy", "Active", "Verified", "Resolved"].includes(value) ? "good" : "neutral";
  return element("span", value, "badge " + tone);
}

function filteredLink(key, label, query, field) {
  const anchor = link(key, label);
  const params = new URLSearchParams({ q: String(query) });
  if (field) params.set("field", field);
  anchor.href = "#" + key + "?" + params;
  return anchor;
}

function manageIncident(body, row) {
  const identity = row[1] + "/" + row[0];
  const current = incidentHandling.get(identity) ?? { status: "Unassigned", notes: [] };
  const editor = element("section", undefined, "related incident-editor");
  editor.append(element("h3", "Incident handling"));
  if (current.notes.length) {
    const history = element("ul", undefined, "incident-history");
    for (const note of current.notes.slice(-3).reverse()) history.append(element("li", note));
    editor.append(history);
  }
  const action = element("select");
  const transitions = {
    Unassigned: ["Claim incident", "In progress"],
    "In progress": ["Resolve incident", "Resolved"],
    Resolved: ["Reopen incident", "In progress"]
  };
  const [transition, next] = transitions[current.status];
  action.add(new Option(transition, next));
  action.add(new Option("Add note", current.status));
  if (current.status === "In progress") {
    const recipient = current.owner === "demo-admin" ? "demo-operator" : "demo-admin";
    action.add(new Option("Hand off to " + recipient, "handoff:" + recipient));
  }
  const note = element("input");
  Object.assign(note, { required: true, maxLength: 240, placeholder: "Reason or progress update" });
  note.addEventListener("input", () => note.setCustomValidity(note.value.trim() ? "" : "Enter a note."));
  addLabel(editor, "Action", action);
  addLabel(editor, "Handling note", note);
  body.append(editor);
  return () => {
    const summary = action.selectedOptions[0].textContent;
    const message = note.value.trim();
    if (!message) return;
    const timestamp = new Date().toISOString();
    const handoff = action.value.startsWith("handoff:");
    const owner = handoff ? action.value.slice(8) : summary === "Claim incident" || summary === "Reopen incident" ? "demo-admin" : current.owner;
    incidentHandling.set(identity, { status: handoff ? "In progress" : action.value, owner, updatedAt: timestamp, notes: [...current.notes, timestamp + " · demo-admin · " + summary + " · " + message] });
    audit(summary, row[0], message);
    refreshIncidents();
    render("Demo incident updated.");
  };
}

function relatedRecordButton(label, key, row) {
  const button = element("button", label, "secondary");
  button.type = "button";
  button.onclick = () => {
    dialog.addEventListener("close", () => recordDetails(key, row), { once: true });
    dialog.close();
  };
  return button;
}

function recordDetails(key, row) {
  const { fields } = state.tables[key];
  const body = element("div");
  const detail = element("dl");
  for (const [index, field] of fields.entries()) detail.append(element("dt", field), element("dd", format(row[index])));
  body.append(detail);
  const community = key === "communities" || key === "bans" ? row[0] : key === "channels" ? row[1] : null;
  if (community) {
    const related = element("div", undefined, "related");
    related.append(element("h3", "Related records"));
    if (key !== "communities") related.append(filteredLink("communities", "View community", community, "Community"));
    if (key !== "channels") related.append(filteredLink("channels", "View channels", community, "Community"));
    if (key !== "bans") related.append(filteredLink("bans", "View community bans", community, "Community"));
    related.append(filteredLink("audit", "View audit activity", community));
    related.addEventListener("click", event => {
      if (event.target.closest("a")) dialog.close();
    });
    body.append(related);
  }
  const source = key === "incidents" ? incidentSources.get(row[1] + "/" + row[0])
    : incidentSources.get(labels[key] + "/" + row[0]);
  if (source) {
    const section = element("section", undefined, "related");
    const { key: sourceKey, row: sourceRow, detail: incident } = source;
    section.append(element("h3", "Incident details"), element("p", incident.impact), element("p", incident.next));
    if (key === "incidents") {
      section.append(relatedRecordButton("View source record", sourceKey, sourceRow));
    }
    if (key === "canisters") {
      const alert = incidentRows.find(item => item[1] === labels.canisters && item[0] === row[0]);
      if (alert) {
        section.append(element("p", alert[2] + " · " + alert[5]), relatedRecordButton("View related alert", "incidents", alert));
      }
    }
    if (sourceKey === "archives") section.append(filteredLink("shards", "View source shard", sourceRow[1], "Shard"));
    section.append(filteredLink("audit", "View related audit activity", sourceKey === "archives" ? sourceRow[1] : sourceRow[0]));
    section.addEventListener("click", event => {
      if (event.target.closest("a")) dialog.close();
    });
    body.append(section);
  }
  if (key === "incidents") {
    const save = manageIncident(body, row);
    openDialog(String(row[0]), body, save, "Save update");
  } else openDialog(String(row[0]), body);
}

function tableFor(key, rows, details = true) {
  const wrap = element("div", undefined, "table-wrap");
  if (details) {
    wrap.tabIndex = 0;
    wrap.setAttribute("role", "region");
    wrap.setAttribute("aria-label", labels[key] + " records");
  }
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
      if (["Status", "Severity", "Handling"].includes(fields[index])) cell.append(badge(value));
      else cell.textContent = format(value);
    }
    if (details) {
      const button = element("button", "View", "row-action");
      button.setAttribute("aria-label", "View " + row[0]);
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

const activityMetrics = {
  messages: {
    title: "Message volume", series: ["Direct messages", "Community messages"],
    values: [[42000,64000],[58000,75000],[49000,68000],[72000,94000],[61000,82000],[84000,108000],[91000,120000]],
    ceiling: 120000, unit: "messages"
  },
  users: {
    title: "Active users", series: ["Daily active users", "Message senders"],
    values: [[6200,3100],[7100,3800],[6700,3400],[8400,4200],[7600,3900],[9200,5100],[9800,5600]],
    ceiling: 10000, unit: "users"
  },
  latency: {
    title: "Delivery latency", series: ["Median (p50)", "Slow deliveries (p95)"],
    values: [[120,310],[115,285],[130,350],[118,298],[110,264],[102,248],[98,232]],
    ceiling: 400, unit: "ms"
  }
};

// The demo's last complete UTC day is December 1, 2026.
const activityDates = Array.from({ length: 30 }, (_, index) =>
  new Date(Date.UTC(2026, 11, 1 - 29 + index)));
const shortDate = new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric", timeZone: "UTC" });
const weekday = new Intl.DateTimeFormat("en-US", { weekday: "short", timeZone: "UTC" });
for (const metric of Object.values(activityMetrics)) {
  const recent = metric.values;
  const earlier = activityDates.slice(0, -7).map((_, index) => {
    const weeklySample = recent[(index + 5) % 7];
    const factor = 0.78 + index * 0.006 + 0.03 * Math.sin(index);
    return weeklySample.map(value => Math.round(value * factor));
  });
  metric.values = earlier.concat(recent);
}

const activityIconPaths = {
  metric: "M3 5h14M3 10h14M3 15h14M7 3v4m6 1v4m-5 1v4",
  calendar: "M3 5h14v12H3zM6 3v4m8-4v4M3 9h14",
  curve: "M2 14c4 0 3-9 7-9s3 9 9 1",
  bars: "M4 16v-6m6 6V4m6 12V8",
  stack: "M3 16h14M4 13h4V9H4zm0-6h4V5H4zm8 6h4V7h-4zm0-8h4V2h-4z",
  heat: "M3 3h14v14H3zM3 8h14M3 12h14M8 3v14m4-14v14",
  range: "M5 5v10M3 5h4m-4 10h4m7-13v9m-2-9h4m-4 9h4",
  chevron: "m6 8 4 4 4-4",
  check: "m4 10 4 4 8-8"
};

function activityIcon(name) {
  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  svg.setAttribute("viewBox", "0 0 20 20");
  svg.setAttribute("aria-hidden", "true");
  const path = document.createElementNS(svg.namespaceURI, "path");
  path.setAttribute("d", activityIconPaths[name]);
  svg.append(path);
  return svg;
}

document.addEventListener("pointerdown", event => {
  for (const menu of document.querySelectorAll(".activity-menu[open]")) {
    if (!menu.contains(event.target)) menu.open = false;
  }
});

function simulatedHourTotals(total, day) {
  const weights = Array.from({length: 24}, (_, h) =>
    12 + 8 * Math.cos((h - 17 - day % 3) * Math.PI / 12) + 2 * Math.cos(h * Math.PI / 6));
  const sum = weights.reduce((a,b) => a+b, 0);
  let cumulative = 0;
  let previous = 0;
  return weights.map(weight => {
    cumulative += weight;
    const throughHour = Math.round(total * cumulative / sum);
    const count = throughHour - previous;
    previous = throughHour;
    return count;
  });
}

function renderActivityHeatmap(container, rows, start, detail) {
  const week = Array.from({length: 7}, () => ({days: 0, hours: Array(24).fill(0)}));
  rows.forEach(([direct, community], i) => {
    const group = week[(activityDates[start+i].getUTCDay()+6)%7];
    group.days++;
    simulatedHourTotals(direct+community, start+i).forEach((value,h) => { group.hours[h] += value; });
  });
  const peak = Math.max(1,...week.flatMap(group => group.hours.map(value => value/(group.days || 1))));
  const table = element("table");
  table.setAttribute("aria-label","Simulated mean messages by weekday and UTC hour");
  const header = table.createTHead().insertRow();
  for (const label of ["UTC",...Array.from({length:24},(_,h)=>String(h).padStart(2,"0"))]) header.append(element("th",label));
  const body = table.createTBody();
  const availableRows = [];
  let active;
  let highest = -1;
  function selectHour(button) {
    if (active) {
      active.tabIndex = -1;
      active.removeAttribute("aria-current");
    }
    active = button;
    active.tabIndex = 0;
    active.setAttribute("aria-current", "true");
    detail.textContent = active.title;
  }
  for (const [i,group] of week.entries()) {
    const name = ["Mon","Tue","Wed","Thu","Fri","Sat","Sun"][i];
    const row = body.insertRow();
    row.append(element("th",name));
    const cells = [];
    if (group.days) availableRows.push(cells);
    for (const [hour,total] of group.hours.entries()) {
      const cell = row.insertCell();
      if (!group.days) { cell.textContent = "–"; continue; }
      const mean = total/group.days;
      const label = name+" "+String(hour).padStart(2,"0")+":00 UTC · "+format(Math.round(mean))+" messages on average · "+format(total)+" across "+group.days+(group.days===1?" day":" days");
      const button = element("button");
      button.type = "button";
      button.title = label;
      button.setAttribute("aria-label",label);
      button.style.backgroundColor = "hsl(249 46% "+(95-52*mean/peak)+"%)";
      button.tabIndex = -1;
      button.onclick = button.onfocus = () => selectHour(button);
      cells.push(button);
      if (mean > highest) {
        highest = mean;
        selectHour(button);
      }
      cell.append(button);
    }
  }
  table.onkeydown = event => {
    const rowIndex = availableRows.findIndex(row => row.includes(event.target));
    if (rowIndex < 0) return;
    const row = availableRows[rowIndex];
    const hour = row.indexOf(event.target);
    const targets = {
      ArrowLeft: row[Math.max(0, hour-1)], ArrowRight: row[Math.min(23, hour+1)],
      ArrowUp: availableRows[Math.max(0, rowIndex-1)][hour],
      ArrowDown: availableRows[Math.min(availableRows.length-1, rowIndex+1)][hour],
      Home: row[0], End: row[23]
    };
    if (!Object.hasOwn(targets, event.key)) return;
    event.preventDefault();
    targets[event.key].focus();
  };
  const viewport = element("div", undefined, "heat-viewport");
  viewport.append(table);
  const scale = element("div", undefined, "heat-scale");
  scale.append(element("span","Simulated hourly average"),element("span","0"),element("i"),element("span",format(Math.round(peak))+" messages"));
  container.replaceChildren(viewport, scale);
}

function trafficChart() {
  const panel = element("section", undefined, "panel traffic-chart");
  const heading = element("div", undefined, "chart-heading");
  const title = element("div");
  title.append(element("h2", "Chat activity"), element("p", "Simulated daily activity"));
  const controls = element("div", undefined, "activity-controls");
  function selector(label, icon, options, initial = options[0][0]) {
    const menu = element("details", undefined, "activity-menu");
    const trigger = element("summary");
    const current = element("span", options.find(option => option[0] === initial)[1]);
    trigger.append(activityIcon(icon || initial), current, activityIcon("chevron"));
    const list = element("div", undefined, "activity-options");
    list.append(element("small", label));
    let selected = initial;
    for (const [value, name, hint] of options) {
      const row = element("button");
      row.type = "button";
      row.setAttribute("aria-pressed", String(value === selected));
      const copy = element("span");
      copy.append(element("strong", name), element("small", hint));
      row.append(copy, activityIcon("check"));
      row.addEventListener("click", () => {
        selected = value;
        current.textContent = name;
        if (!icon) trigger.firstElementChild.replaceWith(activityIcon(value));
        trigger.setAttribute("aria-label", label + ": " + name);
        for (const other of list.querySelectorAll("button")) other.setAttribute("aria-pressed", String(other === row));
        menu.open = false;
        trigger.focus();
        update();
      });
      list.append(row);
    }
    trigger.setAttribute("aria-label", label + ": " + current.textContent);
    menu.append(trigger, list);
    menu.addEventListener("keydown", event => {
      if (event.key === "Escape" && menu.open) {
        menu.open = false;
        trigger.focus();
      }
    });
    menu.addEventListener("focusout", event => {
      if (!menu.contains(event.relatedTarget)) menu.open = false;
    });
    controls.append(menu);
    return { menu, value: () => selected };
  }
  const metric = selector("Metric", "metric", [
    ["messages", activityMetrics.messages.title, "Direct and community messages"],
    ["users", activityMetrics.users.title, "Daily users and message senders"],
    ["latency", activityMetrics.latency.title, "Median and p95 delivery time"]
  ]);
  const standardViews = [
    ["curve", "Curve", "Daily trends"],
    ["bars", "Bars", "Side-by-side comparison"]
  ];
  const chartMenus = {
    messages: selector("Chart type", null, [...standardViews,
      ["stack", "Stacked bars", "Message count or share"],
      ["heat", "Heatmap", "Weekday and hour"]]),
    users: selector("Chart type", null, standardViews),
    latency: selector("Chart type", null, [...standardViews,
      ["range", "Range plot", "Median to p95 interval"]])
  };
  const measure = element("select");
  measure.setAttribute("aria-label","Stacked bar units");
  measure.add(new Option("Count","count"));
  measure.add(new Option("Share (%)","share"));
  measure.onchange = () => update();
  controls.append(measure);
  const lastDay = activityDates.length - 1;
  let start = lastDay - 6;
  let end = lastDay;
  const isoDays = activityDates.map(date => date.toISOString().slice(0, 10));
  const menu = element("details", undefined, "activity-menu date-menu");
  const trigger = element("summary");
  const caption = element("span", "Last 7 days");
  trigger.setAttribute("aria-label", "Date range: Last 7 days");
  trigger.append(activityIcon("calendar"), caption, activityIcon("chevron"));
  const options = element("div", undefined, "activity-options date-options");
  options.append(element("small", "Date range · UTC"));
  const shortcuts = element("div", undefined, "date-shortcuts");
  const fields = element("form", undefined, "date-form");
  const readout = element("output", undefined, "range-readout");
  const rail = element("div", undefined, "range-rail");
  const track = element("div", undefined, "range-track");
  rail.append(track);
  function handle(label) {
    const input = element("input");
    input.type = "range";
    input.min = "0";
    input.max = String(lastDay);
    input.step = "1";
    input.setAttribute("aria-label", label);
    rail.append(input);
    return input;
  }
  const lower = handle("Start date");
  const upper = handle("End date");
  const bounds = element("div", undefined, "range-bounds");
  bounds.append(element("span", shortDate.format(activityDates[0])), element("span", shortDate.format(activityDates[lastDay])));
  const exact = element("button", "Enter dates", "exact-toggle");
  exact.type = "button";
  const dates = element("div", undefined, "exact-fields");
  dates.hidden = true;
  exact.setAttribute("aria-expanded", "false");
  exact.onclick = () => {
    dates.hidden = !dates.hidden;
    exact.setAttribute("aria-expanded", String(!dates.hidden));
    if (!dates.hidden) from.focus();
  };
  fields.append(readout, rail, bounds, dates);
  function dateField(name) {
    const label = element("label", name);
    const input = element("input");
    input.type = "date";
    input.required = true;
    input.min = isoDays[0];
    input.max = isoDays[lastDay];
    label.append(input);
    dates.append(label);
    return input;
  }
  const from = dateField("From");
  const to = dateField("Through");
  function setDraft(first, last) {
    lower.value = String(first);
    upper.value = String(last);
    lower.style.zIndex = first === lastDay ? "2" : "1";
    from.value = isoDays[first];
    to.value = isoDays[last];
    to.min = from.value;
    from.max = to.value;
    const label = shortDate.formatRange(activityDates[first], activityDates[last]);
    readout.textContent = label + " · " + (last-first+1) + (first === last ? " day" : " days");
    lower.setAttribute("aria-valuetext", isoDays[first]);
    upper.setAttribute("aria-valuetext", isoDays[last]);
    track.style.setProperty("--start", first / lastDay * 100 + "%");
    track.style.setProperty("--end", last / lastDay * 100 + "%");
    for (const button of shortcuts.children) {
      button.setAttribute("aria-pressed", String(last === lastDay && Number(button.dataset.days) === last-first+1));
    }
    apply.disabled = false;
  }
  lower.oninput = () => setDraft(Math.min(+lower.value, +upper.value), +upper.value);
  upper.oninput = () => setDraft(+lower.value, Math.max(+upper.value, +lower.value));
  rail.addEventListener("pointerdown", event => {
    if (event.target !== rail && event.target !== track) return;
    const rect = track.getBoundingClientRect();
    const day = Math.max(0, Math.min(lastDay, Math.round((event.clientX-rect.left)/rect.width*lastDay)));
    if (Math.abs(day-lower.value) < Math.abs(day-upper.value) || (lower.value === upper.value && day < +lower.value)) {
      setDraft(day, +upper.value);
      lower.focus();
    } else {
      setDraft(+lower.value, day);
      upper.focus();
    }
  });
  function applyRange(first, last, name, preset) {
    start = first;
    end = last;
    caption.textContent = name;
    trigger.setAttribute("aria-label", "Date range: " + name);
    for (const button of shortcuts.children) button.setAttribute("aria-pressed", String(button === preset));
    menu.open = false;
    trigger.focus();
    update();
  }
  for (const length of [3, 7, 14, 30]) {
    const name = "Last " + length + " days";
    const button = element("button", length + "D");
    button.type = "button";
    button.dataset.days = String(length);
    button.setAttribute("aria-label", name);
    button.setAttribute("aria-pressed", String(length === 7));
    button.addEventListener("click", () => applyRange(lastDay-length+1, lastDay, name, button));
    shortcuts.append(button);
  }
  function readDates() {
    const first = isoDays.indexOf(from.value);
    const last = isoDays.indexOf(to.value);
    if (first < 0 || last < first) {
      apply.disabled = true;
      readout.textContent = "Choose a valid date range.";
      return;
    }
    setDraft(first, last);
  }
  from.addEventListener("input", readDates);
  to.addEventListener("input", readDates);
  const apply = element("button", "Apply", "secondary");
  apply.type = "submit";
  const actions = element("div", undefined, "range-actions");
  actions.append(exact, apply);
  fields.append(actions);
  fields.addEventListener("submit", event => {
    event.preventDefault();
    const first = isoDays.indexOf(from.value);
    const last = isoDays.indexOf(to.value);
    if (first < 0 || last < first || !fields.reportValidity()) return;
    applyRange(first, last, shortDate.formatRange(activityDates[first], activityDates[last]), null);
  });
  menu.addEventListener("toggle", () => { if (menu.open) { dates.hidden = true; exact.setAttribute("aria-expanded", "false"); setDraft(start, end); } });
  menu.addEventListener("keydown", event => {
    if (event.key === "Escape") { menu.open = false; trigger.focus(); }
  });
  menu.addEventListener("focusout", event => {
    if (event.relatedTarget && !menu.contains(event.relatedTarget)) menu.open = false;
  });
  options.append(shortcuts, fields);
  menu.append(trigger, options);
  controls.append(menu);
  heading.append(title, controls);
  const summary = element("div", undefined, "traffic-summary");
  const frame = element("div", undefined, "activity-frame");
  const axis = element("div", undefined, "activity-axis");
  const plot = element("div", undefined, "activity-plot");
  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  svg.setAttribute("viewBox", "0 0 700 160");
  svg.setAttribute("preserveAspectRatio", "none");
  svg.setAttribute("aria-hidden", "true");
  const days = element("div", undefined, "activity-days");
  plot.append(svg, days);
  frame.append(axis, plot);
  const heat = element("div", undefined, "activity-heat");
  const legend = element("div", undefined, "chart-key");
  const detail = element("p", undefined, "chart-detail");
  detail.setAttribute("aria-live", "polite");
  let selected = activityDates.length - 1;
  function shape(tag, attrs) {
    const node = document.createElementNS(svg.namespaceURI, tag);
    for (const [key, value] of Object.entries(attrs)) node.setAttribute(key, value);
    svg.append(node);
    return node;
  }
  function update() {
    const currentMetric = metric.value();
    for (const [key, selector] of Object.entries(chartMenus)) selector.menu.hidden = key !== currentMetric;
    const chartType = chartMenus[currentMetric].value();
    const data = activityMetrics[currentMetric];
    const names = activityDates.map(date => shortDate.format(date));
    const rows = data.values.slice(start, end + 1);
    const n = rows.length;
    const last = rows[n - 1];
    selected = Math.min(end, Math.max(start, selected));
    const stacked = chartType === "stack";
    const share = stacked && measure.value === "share";
    measure.hidden = !stacked;
    const hourly = chartType === "heat";
    heat.hidden = !hourly;
    frame.hidden = legend.hidden = hourly;
    let stats;
    if (currentMetric === "messages") {
      const totals = rows.map(([a,b]) => a+b);
      const total = totals.reduce((a,b) => a+b, 0);
      const peak = Math.max(...totals);
      stats = [["Total messages", format(total)], ["Daily average", format(Math.round(total/n))], ["Peak day", names[start + totals.indexOf(peak)] + " · " + format(peak)]];
    } else if (currentMetric === "users") {
      stats = [["Average daily users", format(Math.round(rows.reduce((sum,r) => sum+r[0],0)/n))], ["Peak daily users", format(Math.max(...rows.map(r => r[0])))], ["Latest sender share", (100*last[1]/last[0]).toFixed(1)+"%"]];
    } else {
      stats = [["Latest median", last[0]+" ms"], ["Latest p95", last[1]+" ms"], ["Highest daily p95", Math.max(...rows.map(r => r[1]))+" ms"]];
    }
    summary.replaceChildren();
    for (const [label, value] of stats) {
      const item = element("div");
      item.append(element("small", label), element("strong", value));
      summary.append(item);
    }
    if (hourly) {
      renderActivityHeatmap(heat, rows, start, detail);
      return;
    }
    const ceiling = stacked ? (share ? 100 : Math.ceil(Math.max(...rows.map(([a,b]) => a+b))/40000)*40000) : data.ceiling;
    axis.replaceChildren();
    svg.replaceChildren();
    for (let i=0; i<=4; i++) {
      const tick = ceiling*(4-i)/4;
      axis.append(element("span", share ? tick+"%" : tick >= 1000 ? tick/1000+"k" : String(tick)));
      shape("line", {x1:0,x2:700,y1:i*40,y2:i*40,stroke:"var(--plot-grid, #e3e5ef)"});
    }
    const step = 700/n;
    if (chartType === "range") {
      rows.forEach(([p50,p95],i) => {
        const x = (i+.5)*step;
        const low = 160-p50/ceiling*160;
        const high = 160-p95/ceiling*160;
        shape("line",{x1:x,x2:x,y1:low,y2:high,stroke:"#a398dc","stroke-width":3});
        shape("circle",{cx:x,cy:low,r:4,fill:"var(--plot-direct, #5847bd)"});
        shape("circle",{cx:x,cy:high,r:4,fill:"var(--plot-community, #9383e4)"});
      });
    } else if (stacked) {
      rows.forEach(([direct,community],i) => {
        const scale = 160/(share ? (direct+community || 1) : ceiling);
        const mid = 160-direct*scale;
        const x = (i+.25)*step;
        shape("rect",{x,y:mid,width:step*.5,height:direct*scale,fill:"var(--plot-direct, #5847bd)"});
        shape("rect",{x,y:mid-community*scale,width:step*.5,height:community*scale,fill:"var(--plot-community, #9383e4)"});
      });
    } else for (const [series,color] of ["var(--plot-direct, #5847bd)","var(--plot-community, #9383e4)"].entries()) {
      const points = rows.map((row,i) => [(i+0.5)*step,160-row[series]/data.ceiling*160]);
      if (n === 1 && chartType !== "bars") {
        shape("circle", {cx: points[0][0], cy: points[0][1], r: 4, fill: color});
      } else if (chartType === "bars") {
        for (const [x,y] of points) shape("rect",{x:x+(series-1)*step*.21,y,width:step*.19,height:160-y,rx:2,fill:color});
      } else {
        let path = "M"+points[0].join(" ");
        for (let i=1;i<n;i++) {
          const [x,y] = points[i];
          const mid = x-step/2;
          path += " C"+mid+" "+points[i-1][1]+" "+mid+" "+y+" "+x+" "+y;
        }
        shape("path",{d:path,stroke:color,fill:"none","stroke-width":3,"vector-effect":"non-scaling-stroke"});
      }
    }
    legend.replaceChildren(...data.series.map((label,i) => element("span",label,i ? "community-key" : "direct-key")));
    days.replaceChildren();
    function inspect(index) {
      selected = index;
      for (const [i,button] of Array.from(days.children).entries()) button.setAttribute("aria-pressed", String(start+i===index));
      detail.textContent = names[index]+" · "+data.series.map((label,i) => label+": "+format(data.values[index][i])+" "+data.unit).join(" · ");
      if (stacked) {
        const [direct,community] = data.values[index];
        const total = direct+community;
        detail.textContent += " · Total: "+format(total);
        if (share && total) detail.textContent += " · Mix: "+(100*direct/total).toFixed(1)+"% direct / "+(100*community/total).toFixed(1)+"% community";
      }
    }
    for (let i=start;i<=end;i++) {
      const showTick = n <= 7 || (i - start) % Math.ceil(n / 5) === 0;
      const label = n <= 7 ? weekday.format(activityDates[i]) : names[i];
      const button = element("button", showTick ? label : "");
      button.type = "button";
      button.setAttribute("aria-label", "Inspect "+names[i]);
      button.addEventListener("click", () => inspect(i));
      button.addEventListener("focus", () => inspect(i));
      days.append(button);
    }
    inspect(selected);
  }
  panel.append(heading, summary, frame, heat, legend, detail);
  update();
  return panel;
}

function distributionChart(title, caption, buckets, key) {
  const panel = element("section", undefined, "panel distribution");
  const heading = element("div", undefined, "chart-heading");
  const description = element("div");
  description.append(element("h2", title), element("p", caption));
  const unit = element("select");
  unit.setAttribute("aria-label", title + " breakdown unit");
  unit.add(new Option("Counts", "count"));
  unit.add(new Option("Percentages", "share"));
  heading.append(description, unit);
  panel.append(heading);
  const total = buckets.reduce((sum, bucket) => sum + bucket.count, 0);
  const graphic = element("div", undefined, "distribution-graphic");
  const ring = element("div", undefined, "donut");
  ring.setAttribute("aria-hidden", "true");
  let offset = 0;
  const segments = [];
  for (const bucket of buckets) {
    const end = offset + (total ? 100 * bucket.count / total : 0);
    if (bucket.count) segments.push(bucket.color + " " + offset + "% " + end + "%");
    offset = end;
  }
  if (segments.length) ring.style.background = "conic-gradient(" + segments.join(", ") + ")";
  const center = element("span", undefined, "donut-center");
  center.append(element("strong", format(total)), element("small", key === "incidents" ? "Alerts" : "Canisters"));
  ring.append(center);
  const list = element("div", undefined, "distribution-list");
  for (const { name, count, color, field } of buckets) {
    const entry = filteredLink(key, "", name, field);
    const dot = element("span", undefined, "legend-dot");
    dot.style.backgroundColor = color;
    const breakdown = element("span", undefined, "breakdown-track");
    breakdown.setAttribute("aria-hidden", "true");
    const fill = element("span");
    const share = total ? count / total * 100 : 0;
    fill.style.width = share + "%";
    fill.style.backgroundColor = color;
    breakdown.append(fill);
    const value = element("strong", format(count));
    unit.addEventListener("change", () => {
      value.textContent = unit.value === "share" ? share.toFixed(1) + "%" : format(count);
    });
    entry.append(dot, element("span", name), breakdown, value, element("span", "›", "legend-chevron"));
    list.append(entry);
  }
  graphic.append(ring, list);
  panel.append(graphic);
  return panel;
}

function alertPanel() {
  const panel = element("section", undefined, "panel distribution alert-panel");
  const head = element("div", undefined, "chart-heading");
  const title = element("div");
  title.append(element("h2", "Alert"), element("p", "Simulated infrastructure alerts"));
  const controls = element("div", undefined, "activity-controls");
  function select(label, options) {
    const input = element("select");
    input.setAttribute("aria-label", label);
    for (const [value, name] of options) input.add(new Option(name, value));
    controls.append(input);
    input.addEventListener("change", () => { page = 0; draw(); });
    return input;
  }
  const sources = [...new Set(incidentRows.map(row => row[1]))].sort();
  const source = select("Alert source", [["","All sources"], ...sources.map(name => [name,name])]);
  const handling = select("Alert handling", [["","All handling states"], ...["Unassigned","In progress","Resolved"].map(name => [name,name])]);
  const units = select("Alert display units", [["count","Counts"],["share","Percentages"]]);
  head.append(title, controls);
  const stats = element("div", undefined, "traffic-summary");
  const graph = element("div", undefined, "alert-visuals");
  const results = element("details", undefined, "alert-records");
  const caption = element("summary");
  const list = element("div");
  results.append(caption, list);
  const charts = element("div", undefined, "alert-charts");
  const severitySection = element("section");
  severitySection.append(element("h3", "Alert severity"), graph);
  const sourceSection = element("section");
  const sourceGraph = element("div");
  sourceSection.append(element("h3", "Alert sources"), sourceGraph);
  charts.append(severitySection, sourceSection);
  panel.append(head, stats, charts, results);
  let page = 0;
  let severity = "";
  function draw() {
    const rows = incidentRows.filter(row => (!source.value || source.value === row[1]) && (!handling.value || handling.value === row[5]));
    const count = (index, value) => rows.filter(row => row[index] === value).length;
    const critical = count(2,"Critical");
    const percent = n => rows.length ? n * 100 / rows.length : 0;
    stats.replaceChildren();
    for (const [name,n] of [["Matching alerts",rows.length],["Open critical",rows.filter(r => r[2] === "Critical" && r[5] !== "Resolved").length],["Unassigned",count(5,"Unassigned")],["Resolved",count(5,"Resolved")]]) {
      const item = element("div");
      item.append(element("small",name),element("strong",format(n)));
      stats.append(item);
    }
    const ring = element("div",undefined,"donut");
    if (rows.length) ring.style.background = "conic-gradient(#cb4562 0 " + percent(critical) + "%, #edab44 0)";
    ring.setAttribute("aria-hidden","true");
    const center = element("span",undefined,"donut-center");
    center.append(element("strong",format(rows.length)),element("small","Alerts"));
    ring.append(center);
    function breakdown(names, index) {
      const group = element("div",undefined,"alert-breakdown");

      for (const name of names) {
        const n = count(index,name);
        const button = element("button");
        button.type = "button";
        button.setAttribute("aria-label","Inspect " + n + " alerts: " + name);
        const track = element("span",undefined,"breakdown-track");
        const fill = element("span");
        fill.style.width = percent(n) + "%";
        fill.style.backgroundColor = index === 1 ? "#796bc7" : name === "Critical" ? "#cb4562" : "#edab44";
        track.append(fill);
        button.append(element("span",name),track,element("strong",units.value === "count" ? format(n) : percent(n).toFixed(1)+"%"));
        button.addEventListener("click", () => {
          severity = index === 2 ? name : "";
          if (index === 1) source.value = name;
          page = 0;
          results.open = true;
          draw();
          caption.focus();
        });
        group.append(button);
      }
      return group;
    }
    graph.replaceChildren(ring, breakdown(["Critical","Warning"], 2));
    const ranked = source.value ? [source.value] : [...sources].sort((a,b) => count(1,b) - count(1,a));
    sourceGraph.replaceChildren(breakdown(ranked, 1));
    const matches = rows.filter(row => !severity || row[2] === severity);
    caption.textContent = (severity || "All") + " alert records (" + matches.length + ")";
    list.replaceChildren();
    if (severity) {
      const clear = element("button","Show both severities","secondary");
      clear.onclick = () => { severity = ""; page = 0; draw(); caption.focus(); };
      list.append(clear);
    }
    if (!matches.length) list.append(element("p","No alerts match these filters."));
    for (const row of matches.slice(page*5,page*5+5)) {
      const item = element("div",undefined,"incident-row");
      const button = element("button",row[0],"text-button");
      button.onclick = () => recordDetails("incidents",row);
      item.append(button,badge(row[2]),element("small",row[1]+" · "+row[3]+" · "+row[5]));
      list.append(item);
    }
    if (matches.length > 5) {
      const pages = Math.ceil(matches.length/5);
      const nav = element("div",undefined,"table-footer");
      function pager(name,step,disabled) {
        const button = element("button",name,"secondary");
        button.disabled = disabled;
        button.onclick = () => { page += step; draw(); caption.focus(); };
        return button;
      }
      nav.append(pager("Previous",-1,page === 0),element("span","Page "+(page+1)+" of "+pages),pager("Next",1,page+1 === pages));
      list.append(nav);
    }
  }
  draw();
  return panel;
}

function serviceHealth(shards) {
  const panel = element("section", undefined, "service-health");
  const heading = element("div", undefined, "chart-heading");
  const title = element("div");
  title.append(element("h2", "Service health"), element("p", "Simulation · Dec 1, 2026 · 11:00–11:05 UTC"));
  const scenario = element("select");
  scenario.setAttribute("aria-label", "Service health simulation");
  scenario.add(new Option("Normal traffic", "normal"));
  scenario.add(new Option("Single-shard backlog", "backlog"));
  heading.append(title, scenario);
  const grid = element("div", undefined, "metrics");
  panel.append(heading, grid);
  // Both snapshots cover the same completed five-minute ingress cohort.
  const snapshots = {
    normal: { accepted: 300000, late: 30, latency: [82, 195, 350], rate: 1040, peak: 1290, drain: 1050, age: 1, queued: 210, shardQueue: 35 },
    backlog: { accepted: 420000, late: 6300, latency: [90, 920, 6800], rate: 1620, peak: 2100, drain: 1310, age: 42, queued: 11300, shardQueue: 10170 }
  };
  function draw() {
    const sample = snapshots[scenario.value];
    const success = ((sample.accepted - sample.late) / sample.accepted * 100).toFixed(2) + "%";
    const metrics = [
      ["Delivery success", success, format(sample.late) + " missed the 2 s target", "Accepted messages written to the recipient inbox within two seconds. Device connectivity is outside this measure.",
        [["Accepted messages", format(sample.accepted)], ["Within target", format(sample.accepted - sample.late)], ["Missed target", format(sample.late)]]],
      ["Delivery latency", sample.latency[1] + " ms", "P95 · inbox write latency", "Time from acceptance to recipient inbox write for completed writes in this window.",
        ["P50","P95","P99"].map((label,i) => [label, format(sample.latency[i])+" ms"])],
      ["Message throughput", format(sample.rate) + " /s", "5 min peak · " + format(sample.peak) + " /s", "Ingress and processing rates in the final second of this snapshot.",
        [["Accepted /s", format(sample.rate)], ["Processed /s", format(sample.drain)], ["Peak accepted /s", format(sample.peak)]]],
      ["Oldest queued message", sample.age + " s", format(sample.queued) + " awaiting inbox write", "Age of the oldest accepted message still waiting for its recipient inbox write at the end of the window.",
        [["Queued messages", format(sample.queued)], ["Oldest queued", sample.age+" s"]]]
    ];
    grid.replaceChildren();
    for (const [label,value,context,description,facts] of metrics) {
      const card = element("button", undefined, "metric service-metric");
      card.type = "button";
      card.append(element("span",label),element("strong",value),element("small",context));
      card.onclick = () => {
        const body = element("div");
        body.append(element("p",scenario.selectedOptions[0].label + " · Simulated snapshot"), element("p",description));
        const values = element("dl");
        for (const [key,reading] of facts) values.append(element("dt",key),element("dd",reading));
        body.append(values);
        if (shards.length) {
          const shard = shards[0];
          const resource = element("section",undefined,"related");
          resource.append(element("h3","Largest simulated shard queue"),
            element("p",format(sample.shardQueue)+" of "+format(sample.queued)+" queued messages"),
            relatedRecordButton("Inspect "+shard[0],"shards",shard));
          body.append(resource);
        }
        openDialog(label,body);
      };
      grid.append(card);
    }
  }
  scenario.onchange = draw;
  draw();
  return panel;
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
  const busiest = [...state.tables.shards.rows].sort((a, b) => Number.parseInt(b[3], 10) - Number.parseInt(a[3], 10));
  for (const [name, , , percent, status] of busiest.slice(0, 5)) {
    const row = element("div", undefined, "bar-row");
    const meter = element("meter");
    Object.assign(meter, { min: 0, max: 100, value: Number.parseInt(percent, 10), low: 0, high: 85, optimum: 20 });
    meter.setAttribute("aria-label", name + " utilization");
    row.append(element("span", name), meter, element("strong", percent), badge(status));
    utilization.append(row);
  }
  const resources = element("section", undefined, "panel resources");
  resources.append(element("h2", "Canister health"));
  const canisters = state.tables.canisters.rows;
  const attention = canisters.filter(row => row[4] !== "Healthy");
  const priority = { Offline: 0, Degraded: 1, "Low cycles": 2, Healthy: 4 };
  const summary = [...canisters].sort((a,b) => (priority[a[4]] ?? 3) - (priority[b[4]] ?? 3)).slice(0, 5);
  resources.append(element("p", format(attention.length) + " of " + format(canisters.length) + " need attention"));
  for (const resource of summary) {
    const [name, , storage, , status] = resource;
    const row = element("div", undefined, "resource");
    const inspect = element("button", name, "text-button");
    inspect.type = "button";
    inspect.onclick = () => recordDetails("canisters", resource);
    row.append(inspect, element("small", storage), badge(status));
    resources.append(row);
  }
  utilization.append(link("shards", "View all shards →"));
  resources.append(link("canisters", "View all canisters →"));
  panels.append(utilization, resources);
  const recent = element("section", undefined, "panel recent");
  const heading = element("div", undefined, "toolbar");
  heading.append(element("h2", "Recent activity"), link("audit", "View audit log"));
  recent.append(heading, tableFor("audit", state.tables.audit.rows.slice(0, 4), false));
  const incidents = element("section", undefined, "panel recent");
  const incidentHeading = element("div", undefined, "toolbar");
  const openAlerts = incidentRows.filter(row => row[5] !== "Resolved");
  incidentHeading.append(element("h2", "Operational alerts"), link("incidents", "View all " + format(incidentRows.length) + " alerts"));
  incidents.append(incidentHeading);
  for (const row of openAlerts.slice(0, 5)) {
    const item = element("div", undefined, "incident-row");
    const button = element("button", String(row[0]), "text-button");
    button.setAttribute("aria-label", "View incident for " + row[0]);
    button.addEventListener("click", () => recordDetails("incidents", row));
    item.append(button, badge(row[2]), element("small", row[1] + " · " + row[3]));
    incidents.append(item);
  }
  const charts = element("div", undefined, "chart-grid");
  charts.append(trafficChart(), alertPanel(), distributionChart("Canister status", "Fleet health in the demo dataset", [
    { name: "Healthy", count: canisters.length - attention.length, color: "#24a783", field: "Status" },
    { name: "Low cycles", count: canisters.filter(row => row[4] === "Low cycles").length, color: "#edab44", field: "Status" },
    { name: "Degraded", count: canisters.filter(row => row[4] === "Degraded").length, color: "#b47b25", field: "Status" },
    { name: "Offline", count: canisters.filter(row => row[4] === "Offline").length, color: "#cb4562", field: "Status" }
  ], "canisters"));
  view.append(serviceHealth(busiest), grid, charts, panels, incidents, recent);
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
        row[4] = row[1] > row[2] ? "Over limit" : row[2] > 0 && row[1] >= row[2] * 0.85 ? "Near limit" : "Healthy";
        refreshIncidents();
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

function directory(key, params) {
  const panel = element("section", undefined, "panel directory-panel");
  const toolbar = element("div", undefined, "toolbar");
  const controls = element("div", undefined, "filters");
  const search = element("input");
  Object.assign(search, { type: "search", placeholder: "Filter records…" });
  search.setAttribute("aria-label", "Filter records");
  controls.append(search);
  const count = element("span", undefined, "count");
  count.setAttribute("aria-live", "polite");
  const { fields, rows } = state.tables[key];
  search.value = params.get("q") ?? "";
  let relatedField = fields.indexOf(params.get("field"));
  const filterField = key === "incidents" ? "Severity" : "Status";
  const statusIndex = fields.indexOf(filterField);
  const status = element("select");
  status.setAttribute("aria-label", "Filter by " + filterField.toLowerCase());
  status.add(new Option(key === "incidents" ? "All severities" : "All statuses", ""));
  if (statusIndex >= 0) {
    for (const value of [...new Set(rows.map(row => row[statusIndex]))].sort()) status.add(new Option(value, value));
    controls.append(status);
  }
  const sort = element("select");
  sort.setAttribute("aria-label", "Sort records");
  sort.add(new Option("Default order", ""));
  for (const [index, field] of fields.entries()) {
    sort.add(new Option(field + " ↑", index + ":asc"));
    sort.add(new Option(field + " ↓", index + ":desc"));
  }
  const ownerFilter = element("select");
  const handling = element("select");
  if (key === "incidents") {
    handling.setAttribute("aria-label", "Filter by handling");
    handling.add(new Option("All handling states", ""));
    for (const value of ["Unassigned", "In progress", "Resolved"]) handling.add(new Option(value, value));
    ownerFilter.setAttribute("aria-label", "Filter by owner");
    ownerFilter.add(new Option("All owners", ""));
    ownerFilter.add(new Option("Assigned to me", "demo-admin"));
    ownerFilter.add(new Option("On-call operator", "demo-operator"));
    ownerFilter.add(new Option("No owner", "—"));
    controls.append(handling, ownerFilter);
  }
  controls.append(sort);
  toolbar.append(controls);
  const scope = element("div", undefined, "filter-scope");
  const scopeLabel = element("span");
  const clearScope = element("button", "Clear filter", "text-button");
  scope.append(scopeLabel, clearScope);
  const results = element("div");
  const footer = element("div", undefined, "table-footer");
  const pager = element("div", undefined, "pager");
  const previous = element("button", "Previous", "secondary");
  const next = element("button", "Next", "secondary");
  const pageNumber = element("span");
  const size = element("select");
  size.setAttribute("aria-label", "Rows per page");
  for (const option of [10, 25, 50, 100]) size.add(new Option(option + " rows", option));
  const jump = element("form", undefined, "page-jump");
  const destination = element("input");
  Object.assign(destination, { type: "number", min: "1", step: "1", required: true, placeholder: "Page" });
  destination.setAttribute("aria-label", "Go to page");
  jump.append(destination, element("button", "Go", "secondary"));
  pager.append(size, previous, pageNumber, next, jump);
  footer.append(count, pager);
  let page = 1;
  let pageSize = 10;
  const collator = new Intl.Collator("en", { numeric: true, sensitivity: "base" });
  function filter() {
    const query = search.value.trim().toLowerCase();
    scope.hidden = relatedField < 0;
    scopeLabel.textContent = relatedField < 0 ? "" : fields[relatedField] + " · " + search.value;
    const matches = rows.filter(row =>
      (!status.value || row[statusIndex] === status.value) &&
      (!handling.value || row[5] === handling.value) &&
      (!ownerFilter.value || row[6] === ownerFilter.value) &&
      (
        relatedField >= 0
          ? String(row[relatedField]).toLowerCase() === query
          : row.some(value => String(value).toLowerCase().includes(query))
      )
    );
    if (sort.value) {
      const [index, direction] = sort.value.split(":");
      matches.sort((left, right) => {
        const dateField = ["Joined", "Last run", "Time"].includes(fields[index]);
        const leftDate = dateField ? Date.parse(left[index]) : NaN;
        const rightDate = dateField ? Date.parse(right[index]) : NaN;
        const compare = Number.isFinite(leftDate) && Number.isFinite(rightDate)
          ? leftDate - rightDate
          : collator.compare(String(left[index]), String(right[index]));
        return direction === "asc" ? compare : -compare;
      });
    }
    const total = Math.max(1, Math.ceil(matches.length / pageSize));
    page = Math.min(page, total);
    const first = (page - 1) * pageSize + 1;
    const last = Math.min(page * pageSize, matches.length);
    count.textContent = matches.length
      ? format(first) + "–" + format(last) + " of " + format(matches.length) + " records"
      : "0 records";
    results.replaceChildren(tableFor(key, matches.slice((page - 1) * pageSize, page * pageSize)));
    pager.hidden = matches.length === 0;
    destination.max = String(total);
    destination.value = "";
    pageNumber.textContent = "Page " + page + " of " + total;
    previous.disabled = page === 1;
    next.disabled = page === total;
  }
  function resetPage() { page = 1; filter(); }
  search.addEventListener("input", () => { relatedField = -1; resetPage(); });
  clearScope.addEventListener("click", () => {
    location.hash = key;
  });
  status.addEventListener("change", resetPage);
  sort.addEventListener("change", resetPage);
  handling.addEventListener("change", resetPage);
  ownerFilter.addEventListener("change", resetPage);
  size.addEventListener("change", () => { pageSize = Number(size.value); resetPage(); });
  jump.addEventListener("submit", event => {
    event.preventDefault();
    page = destination.valueAsNumber;
    filter();
  });
  previous.addEventListener("click", () => { page--; filter(); });
  next.addEventListener("click", () => { page++; filter(); });
  filter();
  panel.append(toolbar, scope, results, footer);
  view.append(panel);
  if (key === "bans" || key === "quotas") view.append(managementForm(key));
}

function globalSearch() {
  const panel = element("div", undefined, "global-search");
  const input = element("input");
  Object.assign(input, { type: "search", placeholder: "Search pages and demo records…" });
  input.setAttribute("aria-label", "Search pages and demo records");
  const results = element("div", undefined, "search-results");
  function update() {
    const term = input.value.trim().toLowerCase();
    results.replaceChildren();
    for (const [key, name] of Object.entries(labels)) {
      const matchesPage = !term || name.toLowerCase().includes(term);
      const dataset = state.tables[key];
      const section = element("section", undefined, "result-group");
      const matches = term && dataset
        ? dataset.rows.filter(row => row.some(value => String(value).toLowerCase().includes(term)))
        : [];
      if (matchesPage || matches.length) section.append(matches.length ? filteredLink(key, name, term) : link(key));
      for (const row of matches.slice(0, 3)) {
        const entry = element("button", String(row[0]), "text-button");
        entry.addEventListener("click", () => {
          dialog.addEventListener("close", () => recordDetails(key, row), { once: true });
          dialog.close();
        });
        section.append(entry);
      }
      if (matches.length > 3) section.append(filteredLink(key, "View all " + format(matches.length) + " matches", term));
      if (section.childElementCount) results.append(section);
    }
    if (!results.childElementCount) results.append(element("p", "No matches."));
  }
  results.addEventListener("click", event => {
    if (event.target.closest("a")) dialog.close();
  });
  input.addEventListener("input", update);
  panel.append(input, results);
  update();
  openDialog("Search Dashboard", panel);
  input.focus();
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
  const preview = element("section", undefined, "panel preset-preview");
  preview.append(element("h2", "Chat preview"));
  const chat = element("div", undefined, "sample-chat");
  const header = element("div", undefined, "sample-chat-head");
  const appName = element("strong");
  const landing = element("small");
  header.append(appName, landing);
  const channel = element("h3");
  const presence = element("small");
  const thread = element("div", undefined, "sample-thread");
  thread.append(element("span", "The new design is ready for review.", "sample-message"),
    element("span", "Thanks! I’ll take a look.", "sample-message outgoing"));
  const receipt = element("small", "Read", "sample-receipt");
  const requests = element("small", "Message requests enabled", "sample-requests");
  chat.append(header, channel, presence, thread, receipt, requests);
  preview.append(chat);
  const systemTheme = matchMedia("(prefers-color-scheme: dark)");
  const save = element("button", "Save demo presets", "primary");
  const discard = element("button", "Discard changes", "secondary");
  discard.type = "button";
  const indicator = element("span", "", "preset-change-count");
  indicator.setAttribute("role", "status");
  const actions = element("div", undefined, "preset-actions");
  actions.append(save, discard, indicator);
  discard.addEventListener("click", () => {
    for (const [group, field, input] of inputs) {
      const value = state.settings[group][field];
      if (input.type === "checkbox") input.checked = value;
      else input.value = value;
    }
    refreshPreview();
    notice.textContent = "Draft discarded.";
  });
  function refreshPreview() {
    const draft = Object.fromEntries(inputs.map(([, field, input]) => [field, input.type === "checkbox" ? input.checked : input.value]));
    const changes = inputs.filter(([group, field, input]) => {
      const changed = (input.type === "checkbox" ? input.checked : input.value.trim()) !== state.settings[group][field];
      input.closest("label").classList.toggle("preset-edited", changed);
      return changed;
    }).length;
    save.disabled = discard.disabled = changes === 0;
    indicator.textContent = changes ? changes + (changes === 1 ? " unsaved change" : " unsaved changes") : "No pending changes";
    const theme = draft["Default theme"];
    chat.classList.toggle("dark", theme === "Dark" || (theme === "System" && systemTheme.matches));
    chat.classList.toggle("compact", draft["Message density"] === "Compact");
    chat.style.setProperty("--chat-accent", draft["Accent color"]);
    appName.textContent = draft["App name"].trim() || "App name";
    landing.textContent = "Opens in " + draft["Default landing page"];
    channel.textContent = (draft["Show channel icons"] ? "# " : "") + "design-review";
    presence.textContent = draft["Show online status"] ? "Maya · Online" : "Maya";
    receipt.hidden = !draft["Show read receipts"];
    requests.hidden = !draft["Allow message requests"];
  }
  form.addEventListener("input", refreshPreview);
  form.addEventListener("change", refreshPreview);
  refreshPreview();
  form.append(grid, actions, preview);
  form.addEventListener("submit", event => {
    event.preventDefault();
    if (save.disabled) return;
    if (inputs.some(([, , input]) => input.type === "text" && !input.value.trim())) {
      notice.textContent = "Enter an app name.";
      return;
    }
    for (const [group, field, input] of inputs) {
      state.settings[group][field] = input.type === "checkbox" ? input.checked : input.value.trim();
    }
    audit("Update app presets", "App appearance and defaults", "Preview settings");
    refreshPreview();
    notice.textContent = "Demo presets saved.";
  });
  view.append(form);
}

const accountToggle = document.querySelector("#login-toggle");
const avatar = document.querySelector("#avatar");
const photo = document.querySelector("#photo");
let demoSignedIn = sessionStorage.getItem("demo-session") !== "signed-out";
let photoUrl;
const profileMenu = avatar.closest("details");
const changePhoto = document.querySelector("#change-photo");
function closeProfileMenu() {
  profileMenu.open = false;
  avatar.focus();
}
changePhoto.onclick = () => {
  closeProfileMenu();
  photo.click();
};
document.addEventListener("pointerdown", event => {
  if (profileMenu.open && !profileMenu.contains(event.target)) profileMenu.open = false;
});
profileMenu.addEventListener("focusout", event => {
  if (event.relatedTarget && !profileMenu.contains(event.relatedTarget)) profileMenu.open = false;
});
profileMenu.addEventListener("keydown", event => {
  if (event.key === "Escape") closeProfileMenu();
});
photo.addEventListener("change", () => {
  const file = photo.files[0];
  photo.value = "";
  if (!file || !demoSignedIn) return;
  if (!["image/png", "image/jpeg", "image/webp"].includes(file.type) || file.size > 5 * 1024 * 1024) {
    notice.textContent = "Choose a PNG, JPEG or WebP under 5 MB.";
    return;
  }
  if (photoUrl) URL.revokeObjectURL(photoUrl);
  photoUrl = URL.createObjectURL(file);
  const image = avatar.querySelector("img");
  image.src = photoUrl;
  image.hidden = false;
  avatar.querySelector("span").hidden = true;
});
accountToggle.addEventListener("click", () => {
  closeProfileMenu();
  demoSignedIn = !demoSignedIn;
  sessionStorage.setItem("demo-session", demoSignedIn ? "signed-in" : "signed-out");
  if (!demoSignedIn && photoUrl) {
    URL.revokeObjectURL(photoUrl);
    photoUrl = undefined;
    const image = avatar.querySelector("img");
    image.hidden = true;
    image.removeAttribute("src");
    avatar.querySelector("span").hidden = false;
  }
  render();
});
const monitorToggle = element("button", "Monitor view", "secondary");
monitorToggle.type = "button";
monitorToggle.id = "monitor-view";
document.querySelector(".page-head").append(monitorToggle);
let monitorPreferred = localStorage.getItem("monitor-view") === "on";
function displayMonitor(active) {
  document.body.classList.toggle("monitor-view", active);
  monitorToggle.setAttribute("aria-pressed", String(active));
}
monitorToggle.onclick = () => {
  monitorPreferred = !monitorPreferred;
  localStorage.setItem("monitor-view", monitorPreferred ? "on" : "off");
  displayMonitor(monitorPreferred);
};
function render(message = "") {
  accountToggle.textContent = demoSignedIn ? "Log out" : "Log in";
  changePhoto.hidden = !demoSignedIn;
  nav.hidden = !demoSignedIn;
  document.querySelector("#search").hidden = !demoSignedIn;
  if (!demoSignedIn) {
    monitorToggle.hidden = true;
    displayMonitor(false);
    document.querySelector("#title").textContent = "Signed out";
    document.querySelector("#breadcrumb").textContent = "Dashboard";
    document.querySelector("#subtitle").textContent = "Log in to reopen the demo workspace.";
    view.replaceChildren();
    notice.textContent = "";
    return;
  }
  const [route, query] = location.hash.slice(1).split("?", 2);
  const key = Object.hasOwn(labels, route) ? route : "overview";
  monitorToggle.hidden = key !== "overview";
  displayMonitor(key === "overview" && monitorPreferred);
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
  else directory(key, new URLSearchParams(query));
}

document.querySelector("#search").addEventListener("click", globalSearch);
window.addEventListener("hashchange", () => render());
render();
