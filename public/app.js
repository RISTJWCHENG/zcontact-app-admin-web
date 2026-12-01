import { mode } from "./config.js";
import { demoClient } from "./demo.js";
import { adminClient } from "./admin-client.js";

const demo = mode === "demo";
const client = demo ? demoClient : adminClient;
const pages = {
  shards: ["分片监控", "查看聊天分片的运行状态、负载和待处理队列。", [["分片", "name"], ["状态", "status"], ["负载", "load", "%"], ["排队请求", "queue"]]],
  archives: ["归档状态", "查看各归档分片的处理状态、记录数和最近更新时间。", [["归档分片", "name"], ["状态", "status"], ["已归档记录", "records"], ["更新时间", "updatedAt"]]],
  quotas: ["配额管理", "查看并更新业务范围的配额上限。", [["业务范围", "scope"], ["上限", "limit"]]],
  bans: ["封禁管理", "查看当前封禁记录，按 Principal 提交封禁或解封。", [["Principal", "principal"], ["封禁原因", "reason"], ["更新时间", "updatedAt"]]],
  audit: ["审计日志", "查看已记录的管理操作、操作者与原因。", [["操作", "action"], ["目标", "target"], ["操作者", "actor"], ["原因", "reason"], ["时间", "updatedAt"]]]
};
const actionNames = { setQuota: "更新配额", ban: "封禁账户", unban: "解除封禁" };
const byId = id => document.getElementById(id);
const tabs = [...document.querySelectorAll("[data-tab]")];
const sessionButton = byId("session");
const refresh = byId("refresh");
const view = byId("view");
const notice = byId("notice");
const dialog = byId("confirm");
const formatDate = new Intl.DateTimeFormat("zh-CN", { dateStyle: "medium", timeStyle: "short", timeZone: "UTC" });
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
  panel.append(el("h2", title + "明细"));
  if (!rows.length) {
    panel.append(el("p", "暂无记录。"));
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
        const warning = /偏高|异常|失败|离线/.test(value);
        cell.append(el("span", value, warning ? "pill warn" : "pill"));
      } else if (key === "updatedAt" && value && !Number.isNaN(Date.parse(value))) {
        cell.textContent = formatDate.format(new Date(value)) + " UTC";
      } else if (key === "action") {
        cell.textContent = actionNames[value] ?? value;
      } else {
        cell.textContent = value == null ? "—" : value.toLocaleString("zh-CN") + suffix;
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
    ["聊天分片", rows.length],
    ["状态正常", rows.filter(row => row.status === "正常").length],
    ["排队请求", rows.reduce((total, row) => total + row.queue, 0)]
  ];
  for (const [label, value] of measures) {
    const card = el("div", undefined, "card");
    card.append(el("small", label), el("strong", value.toLocaleString("zh-CN")));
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
  panel.append(el("h2", quota ? "更新配额" : "提交封禁操作"));
  const form = el("form", undefined, "management");
  const action = el("select");
  if (!quota) {
    const label = el("label", "操作");
    for (const key of ["ban", "unban"]) {
      const option = el("option", actionNames[key]);
      option.value = key;
      action.append(option);
    }
    label.append(action);
    form.append(label);
  }
  const target = field(form, quota ? "业务范围" : "Principal", "target");
  const limit = quota ? field(form, "配额上限", "limit", "number") : null;
  const reason = field(form, "操作原因", "reason");
  const submit = el("button", "检查并确认", "primary");
  form.append(submit);
  panel.append(form);
  form.addEventListener("submit", async event => {
    event.preventDefault();
    if (busy) return;
    const command = quota ? "setQuota" : action.value;
    const data = { target: target.value.trim(), reason: reason.value.trim() };
    if (quota) data.limit = limit.valueAsNumber;
    if (!data.target || !data.reason || (quota && (!Number.isSafeInteger(data.limit) || data.limit < 0))) {
      notice.textContent = "请填写有效的目标、操作原因和适用的配额。";
      return;
    }
    byId("operation").textContent = [actionNames[command], data.target, quota ? "上限 " + data.limit : "", "原因：" + data.reason].filter(Boolean).join(" · ");
    dialog.returnValue = "cancel";
    dialog.showModal();
    await new Promise(resolve => dialog.addEventListener("close", resolve, { once: true }));
    if (dialog.returnValue !== "confirm") return;
    busy = true;
    submit.disabled = true;
    refresh.disabled = true;
    sessionButton.disabled = true;
    tabs.forEach(button => { button.disabled = true; });
    notice.textContent = "正在提交操作…";
    try {
      await client.mutate(command, data);
      await load(demo ? "演示操作已记录。" : "管理操作已提交。");
    } catch (error) {
      notice.textContent = demo ? error.message : "操作结果未能确认。请查看审计日志，再决定是否重试。";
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
  byId("mode").textContent = demo ? "演示数据 · 刷新页面后重置" : "ICP 管理端";
  sessionButton.hidden = !client || demo;
  refresh.hidden = !client;
  if (!client) {
    notice.textContent = "尚未连接 zcontact-app-admin。当前部署不提供管理数据或操作。";
    return;
  }
  notice.textContent = "正在读取…";
  sessionButton.disabled = true;
  try {
    const session = await client.session();
    if (request !== generation) return;
    sessionButton.textContent = session ? "退出登录" : "管理员登录";
    sessionButton.disabled = busy || demo;
    if (!session?.isAdmin) {
      notice.textContent = session ? "此身份没有管理员权限。" : "请使用管理员身份登录。";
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
      sessionButton.textContent = "退出会话";
      sessionButton.disabled = busy || demo;
      notice.textContent = [message, "读取失败。请刷新重试。"].filter(Boolean).join(" ");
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
    if (revision === sessionRevision) await load("登录状态未能更新。");
  }
});
refresh.addEventListener("click", () => load());
tabs.forEach(button => button.addEventListener("click", () => {
  current = button.dataset.tab;
  load();
}));
load();
