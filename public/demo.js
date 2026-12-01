export const datasets = {
  users: {
    description: "Review account activity, status, and access restrictions.",
    fields: ["User", "Principal", "Role", "Status", "Joined"],
    rows: [
      ["Maya Chen", "demo-user-maya", "Member", "Active", "Nov 24, 2026"],
      ["Elliot Park", "demo-user-elliot", "Moderator", "Active", "Nov 20, 2026"],
      ["Sofia Marin", "demo-user-sofia", "Member", "Restricted", "Nov 12, 2026"]
    ]
  },
  groups: {
    description: "Inspect group membership counts, owners, and visibility.",
    fields: ["Group", "Owner", "Members", "Visibility", "Status"],
    rows: [["Design Studio", "Maya Chen", 18, "Private", "Active"], ["Build Lab", "Elliot Park", 42, "Invite only", "Active"], ["Weekend Crew", "Sofia Marin", 11, "Private", "Archived"]]
  },
  communities: {
    description: "Review community membership, moderation, and channel counts.",
    fields: ["Community", "Community ID", "Members", "Channels", "Status"],
    rows: [["Open Builders", "demo-community-1001", 412, 12, "Active"], ["Creative Commons", "demo-community-1002", 286, 8, "Active"], ["Beta Circle", "demo-community-1003", 64, 4, "Private"]]
  },
  channels: {
    description: "Browse channels by community and review their visibility.",
    fields: ["Channel", "Community", "Type", "Visibility", "Status"],
    rows: [["# announcements", "Open Builders", "Text", "Public", "Active"], ["# design-review", "Creative Commons", "Text", "Members", "Active"], ["# beta-feedback", "Beta Circle", "Text", "Members", "Archived"]]
  },
  canisters: {
    description: "Inspect service health, storage usage, and cycles balances.",
    fields: ["Service", "Canister ID", "Storage", "Cycles", "Status"],
    rows: [["Admin Dashboard", "hwssg-siaaa-aaaab-ahgiq-cai", "2.4 MB", "1.54 T", "Healthy"], ["Orchestrator", "oy56c-4yaaa-aaaac-bgguq-cai", "18.6 MB", "2.80 T", "Healthy"], ["Community", "5kc7i-hyaaa-aaaab-qhrfq-cai", "94.2 MB", "2.32 T", "Healthy"], ["Space", "464na-uaaaa-aaaao-qqoua-cai", "24.8 MB", "1.55 T", "Healthy"]]
  },
  shards: {
    description: "Compare capacity and utilization across chat shards.",
    fields: ["Shard", "Accounts", "Capacity", "Utilization", "Status"],
    rows: [["Inbox 01", 340, 500, "68%", "Healthy"], ["Inbox 02", 455, 500, "91%", "High load"], ["Inbox 03", 257, 500, "51%", "Healthy"]]
  },
  archives: {
    description: "Review archive jobs, record counts, and verification state.",
    fields: ["Archive", "Source", "Records", "Last run", "Status"],
    rows: [["November archive", "Inbox 01", 8920, "Nov 30, 2026", "Verified"], ["Weekly backup", "Inbox 02", 6140, "Nov 29, 2026", "In progress"]]
  },
  quotas: {
    description: "Review storage allowances and current usage by scope.",
    fields: ["Scope", "Usage", "Limit", "Unit", "Status"],
    rows: [["Default account", 20, 100, "MB", "Healthy"], ["Community uploads", 820, 1024, "MB", "Healthy"], ["Beta Circle", 88, 100, "MB", "Near limit"]]
  },
  bans: {
    description: "Review community-scoped restrictions by community and user principal.",
    fields: ["Community", "Principal", "Reason", "Status"],
    rows: [["Open Builders", "demo-user-sofia", "Repeated spam", "Active"]]
  },
  security: {
    description: "Review administrators, permissions, and the scope of access.",
    fields: ["Identity", "Role", "Scope", "Permission", "Status"],
    rows: [["demo-admin", "Administrator", "Workspace", "Manage settings", "Active"], ["demo-moderator", "Moderator", "Open Builders", "Manage community bans", "Active"], ["demo-auditor", "Auditor", "Workspace", "Read audit events", "Active"]]
  },
  audit: {
    description: "Review changes made in this preview session.",
    fields: ["Action", "Target", "Actor", "Reason", "Time"],
    rows: [["Preview initialized", "Dashboard", "demo-admin", "Sample event", "Dec 1, 2026"]]
  }
};

export const presets = {
  App: { "App name": "zcontact", "Default landing page": "Chats", "Accent color": "#5b50d6" },
  Appearance: { "Default theme": "System", "Message density": "Comfortable", "Show channel icons": true },
  Privacy: { "Show online status": true, "Allow message requests": true, "Show read receipts": false }
};

// Deterministic fixtures exercise multi-page tables and operational edge cases.
const regions = ["Amsterdam", "Singapore", "Toronto", "São Paulo", "Seoul", "Nairobi"];
const topics = ["Product", "Engineering", "Community", "Support", "Localization", "Research"];
for (const [regionIndex, region] of regions.entries()) {
  const community = region + " Hub";
  datasets.communities.rows.push([community, "demo-community-" + (1100 + regionIndex), 1250 + regionIndex * 317, topics.length, regionIndex === 4 ? "Private" : "Active"]);
  for (const [topicIndex, topic] of topics.entries()) {
    const key = regionIndex * topics.length + topicIndex;
    const user = "Member " + String(key + 101);
    const principal = "demo-principal-" + String(key + 101);
    const status = key % 13 === 0 ? "Suspended" : key % 7 === 0 ? "Restricted" : "Active";
    datasets.users.rows.push([user, principal, topicIndex === 0 ? "Moderator" : "Member", status, "Nov " + String(1 + key % 30) + ", 2026"]);
    datasets.groups.rows.push([topic + " · " + region, user, 15 + key * 3, topicIndex % 2 ? "Private" : "Invite only", topicIndex === 5 ? "Archived" : "Active"]);
    datasets.channels.rows.push(["# " + topic.toLowerCase(), community, "Text", topicIndex === 0 ? "Public" : "Members", topicIndex === 5 ? "Archived" : "Active"]);
    if (status !== "Active") datasets.bans.rows.push([community, principal, "Sample moderation case", "Active"]);
  }
  const utilization = [34, 61, 84, 96, 22, 100][regionIndex];
  datasets.shards.rows.push(["Inbox " + String(regionIndex + 4).padStart(2, "0"), utilization * 50, 5000, utilization + "%", utilization >= 95 ? "High load" : "Healthy"]);
  datasets.quotas.rows.push([community, 210 + regionIndex * 165, 1000, "MB", regionIndex === 5 ? "Over limit" : "Healthy"]);
}
datasets.canisters.rows.push(
  ["Search", "4z5lu-zyaaa-aaaao-qqouq-cai", "410.2 MB", "0.29 T", "Low cycles"],
  ["Gateway", "ey3tv-myaaa-aaaae-ahhcq-cai", "51.1 MB", "1.02 T", "Degraded"],
  ["Archive replica", "demo-canister-archive", "Unavailable", "Unavailable", "Offline"]
);
datasets.archives.rows.push(
  ["Regional archive", "Inbox 04", 43420, "Nov 25, 2026", "Verified"],
  ["Archive retry", "Inbox 08", 0, "Dec 1, 2026", "Failed"],
  ["Cold storage sync", "Inbox 09", 132600, "Dec 1, 2026", "Queued"]
);
datasets.audit.rows.push(
  ["Flag low cycles", "Search", "demo-monitor", "Balance below sample threshold", "Nov 30, 2026"],
  ["Report archive failure", "Inbox 08", "demo-monitor", "Sample archive job timed out", "Nov 29, 2026"],
  ["Review restriction", "Amsterdam Hub", "demo-moderator", "Sample moderation case", "Nov 28, 2026"]
);
