#!/usr/bin/env node
/**
 * 通过 OpenList HTTP API 上传备份到夸克网盘。
 *
 * 为什么不用 WebDAV/rclone 写入：
 * 当前 OpenList 的夸克驱动 WebDAV PUT 会返回 403，但官方 /api/fs/put 上传正常。
 * 上传接口不依赖 WebDAV，也不会被 Quark 的 302/代理策略影响。
 *
 * 用法：
 *   node kanle-quark-upload.js --db /path/db.sql.gz --manifest /path/manifest.json \
 *     [--media /path/uploads --media-remote /kanle-backup/media/uploads --state /path/state.json]
 */
const fs = require("fs");
const path = require("path");

const OPENLIST_URL = (process.env.OPENLIST_URL || "http://127.0.0.1:5244").replace(/\/$/, "");
const OPENLIST_USER = process.env.OPENLIST_USER || "admin";
const OPENLIST_PASSWORD = process.env.OPENLIST_PASSWORD || "";
const DEFAULT_REMOTE_ROOT = process.env.OPENLIST_BACKUP_ROOT || "/kanle-backup";

function arg(name, fallback = "") {
  const index = process.argv.indexOf(name);
  return index >= 0 ? process.argv[index + 1] || fallback : fallback;
}
function hasFlag(name) {
  return process.argv.includes(name);
}

function log(message) {
  console.log(`[quark-upload] ${message}`);
}

function encodeRemotePath(remotePath) {
  return remotePath
    .split("/")
    .map((part) => encodeURIComponent(part))
    .join("/");
}

async function login() {
  if (!OPENLIST_PASSWORD) throw new Error("OPENLIST_PASSWORD 未配置");
  const response = await fetch(`${OPENLIST_URL}/api/auth/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ username: OPENLIST_USER, password: OPENLIST_PASSWORD }),
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok || data.code !== 200 || !data.data?.token) {
    throw new Error(`OpenList 登录失败: ${response.status} ${data.message || ""}`);
  }
  return data.data.token;
}

async function uploadFile(token, localFile, remoteFile) {
  const stat = fs.statSync(localFile);
  for (let attempt = 1; attempt <= 3; attempt += 1) {
    try {
      const response = await fetch(`${OPENLIST_URL}/api/fs/put`, {
        method: "PUT",
        headers: {
          Authorization: token,
          "File-Path": encodeRemotePath(remoteFile),
          "Content-Type": "application/octet-stream",
          "Content-Length": String(stat.size),
        },
        body: fs.createReadStream(localFile),
        duplex: "half",
      });
      const data = await response.json().catch(() => ({}));
      if (response.ok && data.code === 200) return;
      throw new Error(`HTTP ${response.status} ${data.message || ""}`);
    } catch (error) {
      if (attempt === 3) throw error;
      await new Promise((resolve) => setTimeout(resolve, 1000 * attempt));
    }
  }
}

function readState(stateFile) {
  try {
    return JSON.parse(fs.readFileSync(stateFile, "utf8"));
  } catch {
    return {};
  }
}
function writeState(stateFile, state) {
  const tmp = `${stateFile}.tmp`;
  fs.mkdirSync(path.dirname(stateFile), { recursive: true });
  fs.writeFileSync(tmp, JSON.stringify(state, null, 2));
  fs.renameSync(tmp, stateFile);
}

function walkFiles(root) {
  const files = [];
  const stack = [""];
  while (stack.length > 0) {
    const relDir = stack.pop();
    const absoluteDir = path.join(root, relDir);
    for (const entry of fs.readdirSync(absoluteDir, { withFileTypes: true })) {
      const rel = path.join(relDir, entry.name);
      if (entry.isDirectory()) {
        if (entry.name === "douban-cache") continue;
        stack.push(rel);
      } else if (entry.isFile()) {
        if (entry.name === ".DS_Store") continue;
        files.push(rel.split(path.sep).join("/"));
      }
    }
  }
  return files;
}

async function syncMedia(token, localRoot, remoteRoot, stateFile, full) {
  if (!fs.existsSync(localRoot)) {
    log("media directory does not exist, skip");
    return { uploaded: 0, skipped: 0 };
  }
  const state = full ? {} : readState(stateFile);
  const files = walkFiles(localRoot);
  let uploaded = 0;
  let skipped = 0;

  for (const rel of files) {
    const local = path.join(localRoot, rel);
    const stat = fs.statSync(local);
    const previous = state[rel];
    if (!full && previous && previous.size === stat.size && previous.mtimeMs === stat.mtimeMs) {
      skipped += 1;
      continue;
    }
    const remote = `${remoteRoot.replace(/\/$/, "")}/${rel}`;
    await uploadFile(token, local, remote);
    state[rel] = { size: stat.size, mtimeMs: stat.mtimeMs };
    uploaded += 1;
    if (uploaded % 20 === 0) log(`media uploaded ${uploaded}/${files.length}`);
  }
  writeState(stateFile, state);
  log(`media done: uploaded=${uploaded}, skipped=${skipped}, total=${files.length}`);
  return { uploaded, skipped };
}

async function listRemote(token, remoteDir) {
  const response = await fetch(`${OPENLIST_URL}/api/fs/list`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: token },
    body: JSON.stringify({ path: remoteDir, password: "", page: 1, per_page: 500, refresh: false }),
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok || data.code !== 200) {
    throw new Error(`list ${remoteDir} failed: HTTP ${response.status} ${data.message || ""}`);
  }
  return Array.isArray(data.data?.content) ? data.data.content : [];
}

async function pruneRemote(token, remoteRoot, keepDays) {
  if (!keepDays || keepDays <= 0) return;
  const cutoff = Date.now() - keepDays * 24 * 60 * 60 * 1000;
  for (const sub of ["db", "manifest"]) {
    const dir = `${remoteRoot.replace(/\/$/, "")}/${sub}`;
    let entries = [];
    try {
      entries = await listRemote(token, dir);
    } catch (error) {
      log(`prune ${dir} skipped: ${error.message}`);
      continue;
    }
    const expired = entries
      .filter((entry) => !entry.is_dir && entry.name && entry.modified)
      .filter((entry) => new Date(entry.modified).getTime() < cutoff)
      .map((entry) => entry.name);
    if (expired.length === 0) continue;
    try {
      const response = await fetch(`${OPENLIST_URL}/api/fs/remove`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: token },
        body: JSON.stringify({ dir, names: expired }),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok || data.code !== 200) throw new Error(`HTTP ${response.status} ${data.message || ""}`);
      log(`pruned ${expired.length} old files from ${dir}`);
    } catch (error) {
      log(`prune ${dir} failed: ${error.message}`);
    }
  }
}
(async () => {
  const token = await login();
  const remoteRoot = arg("--root", DEFAULT_REMOTE_ROOT).replace(/\/$/, "");
  const dbFile = arg("--db");
  const manifestFile = arg("--manifest");
  const mediaDir = arg("--media");
  const mediaRemote = arg("--media-remote", `${remoteRoot}/media/uploads`);
  const stateFile = arg("--state", "/www/backup/kanle/media-state.json");
  const fullMedia = hasFlag("--full-media");
  const pruneDays = Number(arg("--prune-days", "0")) || 0;

  if (dbFile) {
    const remote = `${remoteRoot}/db/${path.basename(dbFile)}`;
    await uploadFile(token, dbFile, remote);
    log(`database uploaded: ${remote}`);
  }
  if (manifestFile && fs.existsSync(manifestFile)) {
    const remote = `${remoteRoot}/manifest/${path.basename(manifestFile)}`;
    await uploadFile(token, manifestFile, remote);
    log(`manifest uploaded: ${remote}`);
  }
  if (mediaDir) {
    await syncMedia(token, mediaDir, mediaRemote, stateFile, fullMedia);
  }
  await pruneRemote(token, remoteRoot, pruneDays);
  log("done");
})().catch((error) => {
  console.error(`[quark-upload] ERROR: ${error.message}`);
  process.exitCode = 1;
});
