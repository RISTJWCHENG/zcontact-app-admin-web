const state = {
  shards: [
    { name: "chat-shard-01", status: "正常", load: 42, queue: 3 },
    { name: "chat-shard-02", status: "正常", load: 59, queue: 7 },
    { name: "chat-shard-03", status: "负载偏高", load: 86, queue: 32 }
  ],
  archives: [
    { name: "archive-01", status: "归档完成", records: 256000, updatedAt: "2026-11-30T09:10:00Z" },
    { name: "archive-02", status: "归档中", records: 192000, updatedAt: "2026-11-30T09:42:00Z" }
  ],
  quotas: [{ scope: "community-demo", limit: 5000 }],
  bans: [],
  audit: []
};
export const demoClient = {
  async session() { return { principal: "demo-admin", isAdmin: true }; },
  async list(tab) { return structuredClone(state[tab]); },
  async mutate(action, data) {
    const { target, limit, reason } = data;
    if (action === "setQuota") {
      const row = state.quotas.find(item => item.scope === target);
      if (row) row.limit = limit;
      else state.quotas.push({ scope: target, limit });
    } else if (action === "ban") {
      if (state.bans.some(item => item.principal === target)) throw Error("该账户已被封禁。");
      state.bans.push({ principal: target, reason, updatedAt: new Date().toISOString() });
    } else if (action === "unban") {
      const index = state.bans.findIndex(item => item.principal === target);
      if (index < 0) throw Error("未找到该账户的封禁记录。");
      state.bans.splice(index, 1);
    } else {
      throw Error("未知操作。");
    }
    state.audit.unshift({
      action, target, reason, actor: "demo-admin", updatedAt: new Date().toISOString()
    });
  }
};
