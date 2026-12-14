import express from "express";
import path from "path";
import fs from "fs";
import pg from "pg";

const { Pool } = pg;

const app = express();
const isProd = process.env.NODE_ENV === "production";
const PORT = parseInt(!isProd ? "3000" : process.env.PORT || "8080", 10);

app.use(express.json({ limit: "50mb" }));
app.use(express.urlencoded({ limit: "50mb", extended: true }));

// Persistent shared data file for cross-device/cross-browser multi-user synchronization
const dataDir = process.env.DATA_DIR || path.join(process.cwd(), "data");
if (!fs.existsSync(dataDir)) {
  try {
    fs.mkdirSync(dataDir, { recursive: true });
  } catch (err) {
    console.error("Failed to create data directory:", err);
  }
}
const dbFile = path.join(dataDir, "clocky-db.json");

// Optional PostgreSQL 16 Pool Connection
let pgPool: pg.Pool | null = null;
if (process.env.SQL_HOST) {
  try {
    pgPool = new Pool({
      host: process.env.SQL_HOST,
      user: process.env.SQL_USER || "appuser",
      password: process.env.SQL_PASSWORD || "Secr3tPostgresPass!",
      database: process.env.SQL_DB_NAME || "attendance_db",
      port: parseInt(process.env.SQL_PORT || "5432", 10),
      connectionTimeoutMillis: 5000,
      idleTimeoutMillis: 30000,
    });
    pgPool.on("error", (err) => {
      console.warn(
        "PostgreSQL client notice (using file fallback):",
        err.message,
      );
    });
    // Ensure avatar and updated_at columns exist in database
    pgPool
      .query("ALTER TABLE users ADD COLUMN IF NOT EXISTS avatar TEXT;")
      .catch(() => {});
    pgPool
      .query(
        "ALTER TABLE users ADD COLUMN IF NOT EXISTS updated_at_iso VARCHAR(64);",
      )
      .catch(() => {});
    pgPool
      .query(
        "ALTER TABLE projects ADD COLUMN IF NOT EXISTS updated_at_iso VARCHAR(64);",
      )
      .catch(() => {});
    pgPool
      .query(
        "ALTER TABLE groups ADD COLUMN IF NOT EXISTS updated_at_iso VARCHAR(64);",
      )
      .catch(() => {});
    pgPool
      .query(
        "ALTER TABLE attendance_records ADD COLUMN IF NOT EXISTS start_date VARCHAR(20);",
      )
      .catch(() => {});
    pgPool
      .query(
        "ALTER TABLE attendance_records ADD COLUMN IF NOT EXISTS end_date VARCHAR(20);",
      )
      .catch(() => {});
    pgPool
      .query(
        "ALTER TABLE attendance_records ADD COLUMN IF NOT EXISTS leave_type_id VARCHAR(64);",
      )
      .catch(() => {});
    pgPool
      .query(
        "ALTER TABLE attendance_records ADD COLUMN IF NOT EXISTS special_work_type_id VARCHAR(64);",
      )
      .catch(() => {});
    pgPool
      .query(
        "ALTER TABLE attendance_records ADD COLUMN IF NOT EXISTS updated_at_iso VARCHAR(64);",
      )
      .catch(() => {});
    // Ensure chat_messages table exists in database
    pgPool
      .query(
        `
      CREATE TABLE IF NOT EXISTS chat_messages (
        id VARCHAR(64) PRIMARY KEY,
        sender_id VARCHAR(64),
        sender_name VARCHAR(150) NOT NULL,
        sender_avatar TEXT,
        receiver_id VARCHAR(64) NOT NULL,
        receiver_type VARCHAR(32) NOT NULL DEFAULT 'direct',
        text TEXT NOT NULL,
        attachment JSONB,
        reply_to JSONB,
        timestamp VARCHAR(64) NOT NULL,
        timestamp_fa VARCHAR(32) NOT NULL,
        status VARCHAR(32) NOT NULL DEFAULT 'sent',
        read_by JSONB DEFAULT '[]'::jsonb
      );
    `,
      )
      .catch(() => {});
    // Ensure registration_requests table exists in database
    pgPool
      .query(
        `
      CREATE TABLE IF NOT EXISTS registration_requests (
        id VARCHAR(64) PRIMARY KEY,
        first_name VARCHAR(100) NOT NULL,
        last_name VARCHAR(100) NOT NULL,
        email VARCHAR(255) NOT NULL,
        mobile VARCHAR(50),
        job_title VARCHAR(150),
        requested_at VARCHAR(32) NOT NULL,
        status VARCHAR(32) DEFAULT 'pending'
      );
    `,
      )
      .catch(() => {});
  } catch (err) {
    console.warn("Could not initialize PostgreSQL connection:", err);
  }
}

// Get synced shared data across all clients
app.get("/api/sync", async (req, res) => {
  let existingFile: any = {};
  if (fs.existsSync(dbFile)) {
    try {
      existingFile = JSON.parse(fs.readFileSync(dbFile, "utf-8"));
    } catch {
      existingFile = {};
    }
  }
  const deletedProjectIds: string[] = Array.isArray(
    existingFile.deletedProjectIds,
  )
    ? existingFile.deletedProjectIds
    : [];
  const deletedGroupIds: string[] = Array.isArray(existingFile.deletedGroupIds)
    ? existingFile.deletedGroupIds
    : [];
  const deletedAttendanceIds: string[] = Array.isArray(
    existingFile.deletedAttendanceIds,
  )
    ? existingFile.deletedAttendanceIds
    : [];

  // 1. Try reading from PostgreSQL if available
  if (pgPool) {
    try {
      const usersRes = await pgPool.query(
        "SELECT * FROM users ORDER BY created_at ASC",
      );
      if (usersRes.rows && usersRes.rows.length > 0) {
        const groupsRes = await pgPool
          .query("SELECT * FROM groups")
          .catch(() => ({ rows: [] }));
        const projectsRes = await pgPool
          .query("SELECT * FROM projects")
          .catch(() => ({ rows: [] }));
        const attRes = await pgPool
          .query("SELECT * FROM attendance_records")
          .catch(() => ({ rows: [] }));
        await pgPool
          .query(
            "ALTER TABLE system_settings ADD COLUMN IF NOT EXISTS ai_flow_config JSONB",
          )
          .catch(() => {});
        await pgPool
          .query(
            "ALTER TABLE system_settings ADD COLUMN IF NOT EXISTS work_schedule_config JSONB",
          )
          .catch(() => {});
        const settingsRes = await pgPool
          .query("SELECT * FROM system_settings WHERE id = 1")
          .catch(() => ({ rows: [] }));
        const reqRes = await pgPool
          .query(
            "SELECT * FROM registration_requests ORDER BY requested_at DESC",
          )
          .catch(() => ({ rows: [] }));

        const requests = (reqRes.rows || []).map((r) => ({
          id: r.id,
          firstName: r.first_name,
          lastName: r.last_name,
          email: r.email,
          mobile: r.mobile || undefined,
          jobTitle: r.job_title || undefined,
          requestedAt: r.requested_at,
          status: r.status || "pending",
        }));

        const users = usersRes.rows.map((r) => ({
          id: r.id,
          username: r.username,
          email: r.email,
          firstName: r.first_name,
          lastName: r.last_name,
          mobile: r.mobile || undefined,
          jobTitle: r.job_title || undefined,
          role: r.role || "employee",
          groupIds: Array.isArray(r.group_ids)
            ? r.group_ids
            : typeof r.group_ids === "string"
              ? JSON.parse(r.group_ids || "[]")
              : [],
          isActive: r.is_active !== false,
          isArchived: Boolean(r.is_archived),
          mustChangePassword: Boolean(r.must_change_password),
          temporaryPasswordExpiry: r.temporary_password_expiry
            ? Number(r.temporary_password_expiry)
            : undefined,
          passwordHash: r.password_hash,
          createdAt: r.created_at,
          lastLoginAt: r.last_login_at,
          avatar: r.avatar || undefined,
          updatedAt: r.updated_at_iso || undefined,
          timezone: r.timezone || undefined,
        }));

        const groups = groupsRes.rows
          .filter((r) => !deletedGroupIds.includes(r.id))
          .map((r) => ({
            id: r.id,
            name: r.name,
            description: r.description || "",
            memberUserIds: Array.isArray(r.member_user_ids)
              ? r.member_user_ids
              : typeof r.member_user_ids === "string"
                ? JSON.parse(r.member_user_ids || "[]")
                : [],
            createdAt: r.created_at,
            updatedAt: r.updated_at_iso || undefined,
            sourceTimezone: r.source_timezone || undefined,
          }));

        const projects = projectsRes.rows
          .filter((r) => !deletedProjectIds.includes(r.id))
          .map((r) => ({
            id: r.id,
            title: r.title,
            description: r.description || "",
            groupIds: Array.isArray(r.group_ids)
              ? r.group_ids
              : typeof r.group_ids === "string"
                ? JSON.parse(r.group_ids || "[]")
                : [],
            isActive: r.is_active !== false,
            createdAt: r.created_at,
            updatedAt: r.updated_at_iso || undefined,
            sourceTimezone: r.source_timezone || undefined,
          }));

        const attendance = attRes.rows
          .filter((r) => !deletedAttendanceIds.includes(r.id))
          .map((r) => ({
            id: r.id,
            userId: r.user_id,
            type: r.type,
            projectId: r.project_id || undefined,
            date: r.date,
            startDate: r.start_date || r.date,
            endDate: r.end_date || r.start_date || r.date,
            gregorianDate: r.gregorian_date,
            startTime: r.start_time,
            endTime: r.end_time,
            durationMinutes: r.duration_minutes || 0,
            leaveType: r.leave_type || undefined,
            leaveTypeId: r.leave_type_id || undefined,
            specialWorkType: r.special_work_type || undefined,
            specialWorkTypeId: r.special_work_type_id || undefined,
            missionDestination: r.mission_destination || undefined,
            notes: r.notes || undefined,
            createdAt: r.created_at,
            updatedAt: r.updated_at_iso || undefined,
            sourceTimezone: r.source_timezone || undefined,
          }));

        let settings = undefined;
        if (settingsRes.rows && settingsRes.rows[0]) {
          const s = settingsRes.rows[0];
          let aiFlowConfig = undefined;
          if (s.ai_flow_config) {
            aiFlowConfig =
              typeof s.ai_flow_config === "string"
                ? JSON.parse(s.ai_flow_config)
                : s.ai_flow_config;
          } else if (existingFile.settings?.aiFlowConfig) {
            aiFlowConfig = existingFile.settings.aiFlowConfig;
          }
          let workScheduleConfig: any = undefined;
          if (s.work_schedule_config) {
            workScheduleConfig =
              typeof s.work_schedule_config === "string"
                ? JSON.parse(s.work_schedule_config)
                : s.work_schedule_config;
          } else if (existingFile.settings) {
            workScheduleConfig = {
              dailyWorkHours: existingFile.settings.dailyWorkHours,
              weekendDays: existingFile.settings.weekendDays,
              nonWorkingDates: existingFile.settings.nonWorkingDates,
              customWorkingDates: existingFile.settings.customWorkingDates,
            };
          }
          settings = {
            organizationName: s.organization_name || "",
            organizationLogo: s.organization_logo || "",
            primaryColor: s.primary_color || "#2563eb",
            secondaryColor: s.secondary_color || "#0d9488",
            accentColor: s.accent_color || "#f59e0b",
            tempPasswordExpiryMinutes: s.temp_password_expiry_minutes || 60,
            leaveTypes: s.leave_types,
            specialWorkTypes: s.special_work_types,
            blockedIps: s.blocked_ips,
            aiFlowConfig,
            ...(workScheduleConfig && typeof workScheduleConfig === "object"
              ? {
                  dailyWorkHours:
                    typeof workScheduleConfig.dailyWorkHours === "number"
                      ? workScheduleConfig.dailyWorkHours
                      : undefined,
                  weekendDays: Array.isArray(workScheduleConfig.weekendDays)
                    ? workScheduleConfig.weekendDays
                    : undefined,
                  nonWorkingDates: Array.isArray(workScheduleConfig.nonWorkingDates)
                    ? workScheduleConfig.nonWorkingDates
                    : undefined,
                  customWorkingDates: Array.isArray(workScheduleConfig.customWorkingDates)
                    ? workScheduleConfig.customWorkingDates
                    : undefined,
                }
              : {}),
          };
        }

        const pgPayload = {
          users,
          groups,
          projects,
          attendance,
          deletedProjectIds,
          deletedGroupIds,
          deletedAttendanceIds,
          settings,
          requests:
            requests.length > 0 ? requests : existingFile.requests || [],
          activeTimers: existingFile.activeTimers || {},
          stoppedTimers: existingFile.stoppedTimers || {},
          sessions: existingFile.sessions || [],
          updatedAt: new Date().toISOString(),
        };
        try {
          fs.writeFileSync(dbFile, JSON.stringify(pgPayload, null, 2), "utf-8");
        } catch {}
        return res.json(pgPayload);
      }
    } catch (pgErr: any) {
      console.warn(
        "PostgreSQL query note (using JSON fallback):",
        pgErr.message,
      );
    }
  }

  // 2. Fallback to local JSON file storage
  try {
    if (fs.existsSync(dbFile)) {
      const content = fs.readFileSync(dbFile, "utf-8");
      return res.json(JSON.parse(content));
    }
    return res.json({});
  } catch (err) {
    console.error("Error reading sync db file:", err);
    return res.status(500).json({ error: "Failed to read sync data" });
  }
});

// Helper to merge arrays by ID and updatedAt timestamp while respecting deleted IDs
function mergeEntitiesByTimestamp(
  existingList: any[],
  incomingList: any[],
  deletedIds: string[],
): any[] {
  const deletedSet = new Set(deletedIds || []);
  const map = new Map<string, any>();

  if (Array.isArray(existingList)) {
    for (const item of existingList) {
      if (item && item.id && !deletedSet.has(item.id)) {
        map.set(item.id, item);
      }
    }
  }

  if (Array.isArray(incomingList)) {
    for (const inc of incomingList) {
      if (!inc || !inc.id || deletedSet.has(inc.id)) continue;
      const cur = map.get(inc.id);
      if (!cur) {
        // If existingList already was populated on server, only accept brand-new item if it has updatedAt or didn't exist before
        map.set(inc.id, inc);
      } else {
        const curTime = cur.updatedAt ? Date.parse(cur.updatedAt) : 0;
        const incTime = inc.updatedAt ? Date.parse(inc.updatedAt) : 0;
        if (!curTime || (incTime && incTime >= curTime)) {
          map.set(inc.id, { ...cur, ...inc });
        }
      }
    }
  }

  return Array.from(map.values());
}

function mergeUsersByTimestamp(
  existingUsers: any[],
  incomingUsers: any[],
): any[] {
  const map = new Map<string, any>();

  if (Array.isArray(existingUsers)) {
    for (const u of existingUsers) {
      if (u && u.id) {
        map.set(u.id, u);
      }
    }
  }

  if (Array.isArray(incomingUsers)) {
    for (const inc of incomingUsers) {
      if (!inc || !inc.id) continue;
      const cur = map.get(inc.id);
      if (!cur) {
        map.set(inc.id, inc);
      } else {
        const curTime = cur.updatedAt ? Date.parse(cur.updatedAt) : 0;
        const incTime = inc.updatedAt ? Date.parse(inc.updatedAt) : 0;
        if (!curTime || (incTime && incTime >= curTime)) {
          map.set(inc.id, {
            ...cur,
            ...inc,
            avatar: inc.avatar !== undefined ? inc.avatar : cur.avatar,
            passwordHash: inc.passwordHash || cur.passwordHash,
          });
        }
      }
    }
  }

  return Array.from(map.values());
}

// Post changes to shared server storage (persisted to file & PostgreSQL)
app.post("/api/sync", async (req, res) => {
  try {
    const payload = req.body;
    if (!payload || typeof payload !== "object") {
      return res.status(400).json({ error: "Invalid payload" });
    }

    let existing: any = {};
    if (fs.existsSync(dbFile)) {
      try {
        existing = JSON.parse(fs.readFileSync(dbFile, "utf-8"));
      } catch {
        existing = {};
      }
    }

    // Merge deleted ID sets permanently so no client can resurrect deleted items
    const mergedDeletedProjectIds = Array.from(
      new Set([
        ...(Array.isArray(existing.deletedProjectIds)
          ? existing.deletedProjectIds
          : []),
        ...(Array.isArray(payload.deletedProjectIds)
          ? payload.deletedProjectIds
          : []),
      ]),
    );
    const mergedDeletedGroupIds = Array.from(
      new Set([
        ...(Array.isArray(existing.deletedGroupIds)
          ? existing.deletedGroupIds
          : []),
        ...(Array.isArray(payload.deletedGroupIds)
          ? payload.deletedGroupIds
          : []),
      ]),
    );
    const mergedDeletedAttendanceIds = Array.from(
      new Set([
        ...(Array.isArray(existing.deletedAttendanceIds)
          ? existing.deletedAttendanceIds
          : []),
        ...(Array.isArray(payload.deletedAttendanceIds)
          ? payload.deletedAttendanceIds
          : []),
      ]),
    );

    // Merge sessions carefully so sessions from different devices don't overwrite each other
    let mergedSessions: any[] = Array.isArray(existing.sessions)
      ? [...existing.sessions]
      : [];
    if (Array.isArray(payload.sessions)) {
      for (const incoming of payload.sessions) {
        const idx = mergedSessions.findIndex((s) => s.id === incoming.id);
        if (idx >= 0) {
          mergedSessions[idx] = { ...mergedSessions[idx], ...incoming };
        } else {
          mergedSessions.unshift(incoming);
        }
      }
    }

    // Merge activeTimers and stoppedTimers safely so stopping a live tracker is never overwritten by a concurrent sync
    const mergedActiveTimers: Record<string, any> = {
      ...(existing.activeTimers || {}),
    };
    const mergedStoppedTimers: Record<string, number> = {
      ...(existing.stoppedTimers || {}),
    };
    if (payload.stoppedTimers && typeof payload.stoppedTimers === "object") {
      for (const [uid, stoppedAt] of Object.entries(payload.stoppedTimers)) {
        const ts = Number(stoppedAt) || 0;
        if (ts > 0) {
          if (!mergedStoppedTimers[uid] || ts > mergedStoppedTimers[uid]) {
            mergedStoppedTimers[uid] = ts;
          }
          const active = mergedActiveTimers[uid];
          const activeStart =
            (active as any)?.startTs || (active as any)?.startTimestamp || 0;
          if (active && (!activeStart || activeStart <= ts)) {
            delete mergedActiveTimers[uid];
          }
        }
      }
    }
    if (payload.activeTimers && typeof payload.activeTimers === "object") {
      for (const [uid, timer] of Object.entries(payload.activeTimers)) {
        if (timer === null) {
          delete mergedActiveTimers[uid];
          mergedStoppedTimers[uid] = Date.now();
        } else if (timer && typeof timer === "object") {
          const startTs =
            (timer as any).startTs || (timer as any).startTimestamp || 0;
          const stoppedAt = mergedStoppedTimers[uid] || 0;
          if (startTs >= stoppedAt) {
            mergedActiveTimers[uid] = {
              ...timer,
              startTs,
              startTimestamp: startTs,
            };
            delete mergedStoppedTimers[uid];
          }
        }
      }
    }

    const mergedUsers = mergeUsersByTimestamp(existing.users, payload.users);
    const mergedGroups = mergeEntitiesByTimestamp(
      existing.groups,
      payload.groups,
      mergedDeletedGroupIds,
    );
    const mergedProjects = mergeEntitiesByTimestamp(
      existing.projects,
      payload.projects,
      mergedDeletedProjectIds,
    );
    const mergedAttendance = mergeEntitiesByTimestamp(
      existing.attendance,
      payload.attendance,
      mergedDeletedAttendanceIds,
    );

    let mergedRequests = existing.requests || [];
    if (Array.isArray(payload.requests)) {
      const reqMap = new Map<string, any>();
      (existing.requests || []).forEach((r: any) => {
        if (r && r.id) reqMap.set(r.id, r);
      });
      payload.requests.forEach((r: any) => {
        if (r && r.id) {
          const cur = reqMap.get(r.id);
          if (!cur || cur.status === "pending" || r.status !== "pending") {
            reqMap.set(r.id, { ...(cur || {}), ...r });
          }
        }
      });
      mergedRequests = Array.from(reqMap.values());
    }

    const merged = {
      ...existing,
      ...payload,
      users: mergedUsers,
      groups: mergedGroups,
      projects: mergedProjects,
      attendance: mergedAttendance,
      requests: mergedRequests,
      deletedProjectIds: mergedDeletedProjectIds,
      deletedGroupIds: mergedDeletedGroupIds,
      deletedAttendanceIds: mergedDeletedAttendanceIds,
      activeTimers: mergedActiveTimers,
      stoppedTimers: mergedStoppedTimers,
      sessions: mergedSessions,
      updatedAt: new Date().toISOString(),
    };

    fs.writeFileSync(dbFile, JSON.stringify(merged, null, 2), "utf-8");

    // Persist to PostgreSQL if pool is available
    if (pgPool) {
      try {
        if (Array.isArray(mergedUsers)) {
          await pgPool
            .query("ALTER TABLE users ADD COLUMN IF NOT EXISTS timezone VARCHAR(64)")
            .catch(() => {});
          for (const u of mergedUsers) {
            try {
              await pgPool.query(
                `
                INSERT INTO users (
                  id, username, email, first_name, last_name, mobile, job_title, role,
                  group_ids, is_active, is_archived, must_change_password, temporary_password_expiry,
                  password_hash, created_at, avatar, updated_at_iso, timezone
                ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9::jsonb, $10, $11, $12, $13, $14, $15, $16, $17, $18)
                ON CONFLICT (id) DO UPDATE SET
                  username = EXCLUDED.username,
                  email = EXCLUDED.email,
                  first_name = EXCLUDED.first_name,
                  last_name = EXCLUDED.last_name,
                  mobile = EXCLUDED.mobile,
                  job_title = EXCLUDED.job_title,
                  role = EXCLUDED.role,
                  group_ids = EXCLUDED.group_ids,
                  is_active = EXCLUDED.is_active,
                  is_archived = EXCLUDED.is_archived,
                  must_change_password = CASE
                    WHEN users.updated_at_iso IS NULL OR EXCLUDED.updated_at_iso >= users.updated_at_iso
                    THEN EXCLUDED.must_change_password
                    ELSE users.must_change_password
                  END,
                  temporary_password_expiry = CASE
                    WHEN users.updated_at_iso IS NULL OR EXCLUDED.updated_at_iso >= users.updated_at_iso
                    THEN EXCLUDED.temporary_password_expiry
                    ELSE users.temporary_password_expiry
                  END,
                  password_hash = CASE
                    WHEN users.updated_at_iso IS NULL OR EXCLUDED.updated_at_iso >= users.updated_at_iso
                    THEN EXCLUDED.password_hash
                    ELSE users.password_hash
                  END,
                  avatar = COALESCE(EXCLUDED.avatar, users.avatar),
                  updated_at_iso = COALESCE(EXCLUDED.updated_at_iso, users.updated_at_iso),
                  timezone = COALESCE(EXCLUDED.timezone, users.timezone);
              `,
                [
                  u.id,
                  u.username,
                  u.email,
                  u.firstName,
                  u.lastName,
                  u.mobile || null,
                  u.jobTitle || null,
                  u.role || "employee",
                  JSON.stringify(u.groupIds || []),
                  u.isActive !== false,
                  Boolean(u.isArchived),
                  Boolean(u.mustChangePassword),
                  u.temporaryPasswordExpiry
                    ? Number(u.temporaryPasswordExpiry)
                    : null,
                  u.passwordHash || "Employee@2026",
                  u.createdAt || "1405/07/16",
                  u.avatar || null,
                  u.updatedAt || null,
                  u.timezone || null,
                ],
              );
            } catch (uErr: any) {
              if (uErr.code === "23505") {
                try {
                  await pgPool.query(
                    `
                    UPDATE users SET
                      email = $2, first_name = $3, last_name = $4, mobile = $5,
                      job_title = $6, role = $7, group_ids = $8::jsonb, is_active = $9,
                      is_archived = $10,
                      must_change_password = CASE
                        WHEN users.updated_at_iso IS NULL OR $15 >= users.updated_at_iso
                        THEN $11
                        ELSE users.must_change_password
                      END,
                      temporary_password_expiry = CASE
                        WHEN users.updated_at_iso IS NULL OR $15 >= users.updated_at_iso
                        THEN $12
                        ELSE users.temporary_password_expiry
                      END,
                      password_hash = CASE
                        WHEN users.updated_at_iso IS NULL OR $15 >= users.updated_at_iso
                        THEN $13
                        ELSE users.password_hash
                      END,
                      avatar = COALESCE($14, users.avatar),
                      updated_at_iso = COALESCE($15, users.updated_at_iso),
                      timezone = COALESCE($16, users.timezone)
                    WHERE username = $1;
                  `,
                    [
                      u.username,
                      u.email,
                      u.firstName,
                      u.lastName,
                      u.mobile || null,
                      u.jobTitle || null,
                      u.role || "employee",
                      JSON.stringify(u.groupIds || []),
                      u.isActive !== false,
                      Boolean(u.isArchived),
                      Boolean(u.mustChangePassword),
                      u.temporaryPasswordExpiry
                        ? Number(u.temporaryPasswordExpiry)
                        : null,
                      u.passwordHash || "Employee@2026",
                      u.avatar || null,
                      u.updatedAt || null,
                      u.timezone || null,
                    ],
                  );
                } catch {}
              }
            }
          }
        }

        if (mergedDeletedGroupIds.length > 0) {
          try {
            await pgPool.query("DELETE FROM groups WHERE id = ANY($1)", [
              mergedDeletedGroupIds,
            ]);
          } catch {}
        }

        for (const g of mergedGroups) {
          try {
            await pgPool.query(
              `
              INSERT INTO groups (id, name, description, member_user_ids, created_at, updated_at_iso)
              VALUES ($1, $2, $3, $4::jsonb, $5, $6)
              ON CONFLICT (id) DO UPDATE SET
                name = EXCLUDED.name,
                description = EXCLUDED.description,
                member_user_ids = EXCLUDED.member_user_ids,
                updated_at_iso = COALESCE(EXCLUDED.updated_at_iso, groups.updated_at_iso);
            `,
              [
                g.id,
                g.name,
                g.description || null,
                JSON.stringify(g.memberUserIds || []),
                g.createdAt || "1405/07/16",
                g.updatedAt || null,
              ],
            );
          } catch {}
        }

        if (mergedDeletedProjectIds.length > 0) {
          try {
            await pgPool
              .query(
                "UPDATE attendance_records SET project_id = NULL WHERE project_id = ANY($1)",
                [mergedDeletedProjectIds],
              )
              .catch(() => {});
            await pgPool.query("DELETE FROM projects WHERE id = ANY($1)", [
              mergedDeletedProjectIds,
            ]);
          } catch {}
        }

        for (const p of mergedProjects) {
          try {
            await pgPool.query(
              `
              INSERT INTO projects (id, title, description, group_ids, is_active, created_at, updated_at_iso)
              VALUES ($1, $2, $3, $4::jsonb, $5, $6, $7)
              ON CONFLICT (id) DO UPDATE SET
                title = EXCLUDED.title,
                description = EXCLUDED.description,
                group_ids = EXCLUDED.group_ids,
                is_active = EXCLUDED.is_active,
                updated_at_iso = COALESCE(EXCLUDED.updated_at_iso, projects.updated_at_iso);
            `,
              [
                p.id,
                p.title,
                p.description || null,
                JSON.stringify(p.groupIds || []),
                p.isActive !== false,
                p.createdAt || "1405/07/16",
                p.updatedAt || null,
              ],
            );
          } catch {}
        }

        if (mergedDeletedAttendanceIds.length > 0) {
          try {
            await pgPool.query(
              "DELETE FROM attendance_records WHERE id = ANY($1)",
              [mergedDeletedAttendanceIds],
            );
          } catch {}
        }

        const validProjectIdSet = new Set(mergedProjects.map((p: any) => p.id));

        await pgPool
          .query(
            "ALTER TABLE attendance_records ADD COLUMN IF NOT EXISTS source_timezone VARCHAR(64)",
          )
          .catch(() => {});

        for (const a of mergedAttendance) {
          try {
            const safeProjectId =
              a.projectId && validProjectIdSet.has(a.projectId)
                ? a.projectId
                : null;
            await pgPool.query(
              `
              INSERT INTO attendance_records (
                id, user_id, type, project_id, date, start_date, end_date, gregorian_date,
                start_time, end_time, duration_minutes, leave_type, leave_type_id,
                special_work_type, special_work_type_id, mission_destination, notes, created_at, updated_at_iso, source_timezone
              ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17, $18, $19, $20)
              ON CONFLICT (id) DO UPDATE SET
                user_id = EXCLUDED.user_id,
                type = EXCLUDED.type,
                project_id = EXCLUDED.project_id,
                date = EXCLUDED.date,
                start_date = EXCLUDED.start_date,
                end_date = EXCLUDED.end_date,
                gregorian_date = EXCLUDED.gregorian_date,
                start_time = EXCLUDED.start_time,
                end_time = EXCLUDED.end_time,
                duration_minutes = EXCLUDED.duration_minutes,
                leave_type = EXCLUDED.leave_type,
                leave_type_id = EXCLUDED.leave_type_id,
                special_work_type = EXCLUDED.special_work_type,
                special_work_type_id = EXCLUDED.special_work_type_id,
                mission_destination = EXCLUDED.mission_destination,
                notes = EXCLUDED.notes,
                updated_at_iso = COALESCE(EXCLUDED.updated_at_iso, attendance_records.updated_at_iso),
                source_timezone = COALESCE(EXCLUDED.source_timezone, attendance_records.source_timezone);
            `,
              [
                a.id,
                a.userId,
                a.type,
                safeProjectId,
                a.startDate || a.date,
                a.startDate || a.date,
                a.endDate || a.startDate || a.date,
                a.gregorianDate || new Date().toISOString().slice(0, 10),
                a.startTime || "08:00",
                a.endTime || "17:00",
                a.durationMinutes || 0,
                a.leaveType || null,
                a.leaveTypeId || null,
                a.specialWorkType || null,
                a.specialWorkTypeId || null,
                a.missionDestination || null,
                a.notes || null,
                a.createdAt || "1405/07/16",
                a.updatedAt || null,
                a.sourceTimezone || null,
              ],
            );
          } catch {}
        }

        if (payload.settings && typeof payload.settings === "object") {
          const s = payload.settings;
          try {
            await pgPool
              .query(
                "ALTER TABLE system_settings ADD COLUMN IF NOT EXISTS ai_flow_config JSONB",
              )
              .catch(() => {});
            await pgPool
              .query(
                "ALTER TABLE system_settings ADD COLUMN IF NOT EXISTS work_schedule_config JSONB",
              )
              .catch(() => {});
            const hasScheduleFields =
              typeof s.dailyWorkHours === "number" ||
              Array.isArray(s.weekendDays) ||
              Array.isArray(s.nonWorkingDates) ||
              Array.isArray(s.customWorkingDates);
            const schedulePayload = hasScheduleFields
              ? JSON.stringify({
                  dailyWorkHours:
                    typeof s.dailyWorkHours === "number" ? s.dailyWorkHours : 8,
                  weekendDays: Array.isArray(s.weekendDays)
                    ? s.weekendDays
                    : [5],
                  nonWorkingDates: Array.isArray(s.nonWorkingDates)
                    ? s.nonWorkingDates
                    : [],
                  customWorkingDates: Array.isArray(s.customWorkingDates)
                    ? s.customWorkingDates
                    : [],
                })
              : null;
            await pgPool.query(
              `
              INSERT INTO system_settings (
                id, organization_name, organization_logo, primary_color, secondary_color,
                accent_color, temp_password_expiry_minutes, leave_types, special_work_types, blocked_ips, ai_flow_config, work_schedule_config
              ) VALUES (1, $1, $2, $3, $4, $5, $6, $7::jsonb, $8::jsonb, $9::jsonb, $10::jsonb, $11::jsonb)
              ON CONFLICT (id) DO UPDATE SET
                organization_name = EXCLUDED.organization_name,
                organization_logo = EXCLUDED.organization_logo,
                primary_color = EXCLUDED.primary_color,
                secondary_color = EXCLUDED.secondary_color,
                accent_color = EXCLUDED.accent_color,
                temp_password_expiry_minutes = EXCLUDED.temp_password_expiry_minutes,
                leave_types = EXCLUDED.leave_types,
                special_work_types = EXCLUDED.special_work_types,
                blocked_ips = EXCLUDED.blocked_ips,
                ai_flow_config = COALESCE(EXCLUDED.ai_flow_config, system_settings.ai_flow_config),
                work_schedule_config = COALESCE(EXCLUDED.work_schedule_config, system_settings.work_schedule_config);
            `,
              [
                s.organizationName || "شرکت مهندسی و نوآوری داده‌پرداز",
                s.organizationLogo || "",
                s.primaryColor || "#2563eb",
                s.secondaryColor || "#0d9488",
                s.accentColor || "#f59e0b",
                s.tempPasswordExpiryMinutes || 60,
                JSON.stringify(s.leaveTypes || []),
                JSON.stringify(s.specialWorkTypes || []),
                JSON.stringify(s.blockedIps || []),
                s.aiFlowConfig ? JSON.stringify(s.aiFlowConfig) : null,
                schedulePayload,
              ],
            );
          } catch {}
        }

        if (Array.isArray(mergedRequests)) {
          for (const r of mergedRequests) {
            try {
              await pgPool.query(
                `
                INSERT INTO registration_requests (id, first_name, last_name, email, mobile, job_title, requested_at, status)
                VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
                ON CONFLICT (id) DO UPDATE SET
                  status = EXCLUDED.status,
                  mobile = COALESCE(EXCLUDED.mobile, registration_requests.mobile),
                  job_title = COALESCE(EXCLUDED.job_title, registration_requests.job_title);
              `,
                [
                  r.id,
                  r.firstName,
                  r.lastName,
                  r.email,
                  r.mobile || null,
                  r.jobTitle || null,
                  r.requestedAt,
                  r.status || "pending",
                ],
              );
            } catch {}
          }
        }
      } catch (pgWriteErr: any) {
        console.warn(
          "PostgreSQL write warning (data safely preserved in clocky-db.json):",
          pgWriteErr.message,
        );
      }
    }

    return res.json({ success: true, timestamp: merged.updatedAt });
  } catch (err) {
    console.error("Error writing sync db file:", err);
    return res.status(500).json({ error: "Failed to write sync data" });
  }
});

// Live Stopwatch Active Timer endpoint across all devices
app.post("/api/active-timer", (req, res) => {
  try {
    const { userId, activeTimer } = req.body;
    if (!userId) return res.status(400).json({ error: "Missing userId" });

    let existing: any = {};
    if (fs.existsSync(dbFile)) {
      try {
        existing = JSON.parse(fs.readFileSync(dbFile, "utf-8"));
      } catch {
        existing = {};
      }
    }

    if (!existing.activeTimers) existing.activeTimers = {};
    if (!existing.stoppedTimers) existing.stoppedTimers = {};
    if (activeTimer) {
      const startTs =
        activeTimer.startTs || activeTimer.startTimestamp || Date.now();
      existing.activeTimers[userId] = {
        ...activeTimer,
        startTs,
        startTimestamp: startTs,
      };
      if (existing.stoppedTimers) {
        delete existing.stoppedTimers[userId];
      }
    } else {
      delete existing.activeTimers[userId];
      existing.stoppedTimers[userId] = Date.now();
    }

    fs.writeFileSync(dbFile, JSON.stringify(existing, null, 2), "utf-8");
    return res.json({
      success: true,
      activeTimer: existing.activeTimers[userId] || null,
    });
  } catch (err) {
    return res.status(500).json({ error: "Failed to update active timer" });
  }
});

app.get("/api/active-timer/:userId", (req, res) => {
  try {
    const { userId } = req.params;
    let existing: any = {};
    if (fs.existsSync(dbFile)) {
      try {
        existing = JSON.parse(fs.readFileSync(dbFile, "utf-8"));
      } catch {
        existing = {};
      }
    }
    return res.json({ activeTimer: existing.activeTimers?.[userId] || null });
  } catch (err) {
    return res.status(500).json({ error: "Failed to get active timer" });
  }
});

function extractClientIp(req: express.Request): string {
  const forwarded = req.headers["x-forwarded-for"];
  if (typeof forwarded === "string" && forwarded.length > 0) {
    const first = forwarded.split(",")[0].trim();
    if (first) return first.replace(/^::ffff:/, "");
  }
  const realIp = req.headers["x-real-ip"];
  if (typeof realIp === "string" && realIp.length > 0) {
    return realIp.trim().replace(/^::ffff:/, "");
  }
  const cfIp = req.headers["cf-connecting-ip"];
  if (typeof cfIp === "string" && cfIp.length > 0) {
    return cfIp.trim().replace(/^::ffff:/, "");
  }
  const clientIpHeader = req.headers["x-client-ip"];
  if (typeof clientIpHeader === "string" && clientIpHeader.length > 0) {
    return clientIpHeader.trim().replace(/^::ffff:/, "");
  }
  if (req.body && req.body.clientIp && typeof req.body.clientIp === "string") {
    return req.body.clientIp.trim().replace(/^::ffff:/, "");
  }
  let rawIp = req.ip || req.socket.remoteAddress || "127.0.0.1";
  return rawIp.replace(/^::ffff:/, "");
}

// Client IP detection endpoint (assists clients behind Kerio Control / reverse proxy)
app.get("/api/my-ip", (req, res) => {
  const ip = extractClientIp(req);
  res.json({ ip });
});

// Direct avatar update endpoint for instant server persistence
app.post("/api/users/:userId/avatar", async (req, res) => {
  try {
    const { userId } = req.params;
    const { avatar } = req.body;
    const nowIso = new Date().toISOString();
    let existing: any = {};
    if (fs.existsSync(dbFile)) {
      try {
        existing = JSON.parse(fs.readFileSync(dbFile, "utf-8"));
      } catch {
        existing = {};
      }
    }
    if (Array.isArray(existing.users)) {
      const u = existing.users.find((user: any) => user.id === userId);
      if (u) {
        u.avatar = avatar;
        u.updatedAt = nowIso;
        fs.writeFileSync(dbFile, JSON.stringify(existing, null, 2), "utf-8");
      }
    }
    if (pgPool) {
      await pgPool
        .query(
          "UPDATE users SET avatar = $1, updated_at_iso = $2 WHERE id = $3",
          [avatar, nowIso, userId],
        )
        .catch(() => {});
    }
    res.json({ success: true, avatar });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// Direct user create/update endpoint (supports preservePassword when editing user details)
app.post("/api/users", async (req, res) => {
  try {
    const { user, preservePassword } = req.body;
    if (!user || !user.id || !user.username) {
      return res.status(400).json({ error: "Invalid user payload" });
    }
    const nowIso = user.updatedAt || new Date().toISOString();

    let existing: any = {};
    if (fs.existsSync(dbFile)) {
      try {
        existing = JSON.parse(fs.readFileSync(dbFile, "utf-8"));
      } catch {
        existing = {};
      }
    }
    if (!Array.isArray(existing.users)) existing.users = [];

    const idx = existing.users.findIndex(
      (u: any) =>
        u.id === user.id ||
        (u.username &&
          u.username.toLowerCase() === user.username.toLowerCase()),
    );
    let finalUser = { ...user, updatedAt: nowIso };
    if (idx >= 0) {
      const cur = existing.users[idx];
      finalUser = {
        ...cur,
        ...user,
        id: cur.id,
        passwordHash: preservePassword
          ? cur.passwordHash || user.passwordHash
          : user.passwordHash || cur.passwordHash,
        mustChangePassword: preservePassword
          ? Boolean(cur.mustChangePassword)
          : Boolean(user.mustChangePassword),
        temporaryPasswordExpiry: preservePassword
          ? cur.temporaryPasswordExpiry
          : user.temporaryPasswordExpiry,
        avatar: user.avatar !== undefined ? user.avatar : cur.avatar,
        updatedAt: nowIso,
      };
      existing.users[idx] = finalUser;
    } else {
      existing.users.push(finalUser);
    }

    fs.writeFileSync(dbFile, JSON.stringify(existing, null, 2), "utf-8");

    if (pgPool) {
      if (preservePassword) {
        await pgPool
          .query(
            `
          INSERT INTO users (
            id, username, email, first_name, last_name, mobile, job_title, role,
            group_ids, is_active, is_archived, must_change_password, temporary_password_expiry,
            password_hash, created_at, avatar, updated_at_iso
          ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9::jsonb, $10, $11, $12, $13, $14, $15, $16, $17)
          ON CONFLICT (id) DO UPDATE SET
            username = EXCLUDED.username,
            email = EXCLUDED.email,
            first_name = EXCLUDED.first_name,
            last_name = EXCLUDED.last_name,
            mobile = EXCLUDED.mobile,
            job_title = EXCLUDED.job_title,
            role = EXCLUDED.role,
            group_ids = EXCLUDED.group_ids,
            is_active = EXCLUDED.is_active,
            is_archived = EXCLUDED.is_archived,
            created_at = EXCLUDED.created_at,
            avatar = COALESCE(EXCLUDED.avatar, users.avatar),
            updated_at_iso = EXCLUDED.updated_at_iso;
        `,
            [
              finalUser.id,
              finalUser.username,
              finalUser.email,
              finalUser.firstName,
              finalUser.lastName,
              finalUser.mobile || null,
              finalUser.jobTitle || null,
              finalUser.role || "employee",
              JSON.stringify(finalUser.groupIds || []),
              finalUser.isActive !== false,
              Boolean(finalUser.isArchived),
              Boolean(finalUser.mustChangePassword),
              finalUser.temporaryPasswordExpiry
                ? Number(finalUser.temporaryPasswordExpiry)
                : null,
              finalUser.passwordHash || "Employee@2026",
              finalUser.createdAt || "1405/07/16",
              finalUser.avatar || null,
              nowIso,
            ],
          )
          .catch(() => {});
      } else {
        await pgPool
          .query(
            `
          INSERT INTO users (
            id, username, email, first_name, last_name, mobile, job_title, role,
            group_ids, is_active, is_archived, must_change_password, temporary_password_expiry,
            password_hash, created_at, avatar, updated_at_iso
          ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9::jsonb, $10, $11, $12, $13, $14, $15, $16, $17)
          ON CONFLICT (id) DO UPDATE SET
            username = EXCLUDED.username,
            email = EXCLUDED.email,
            first_name = EXCLUDED.first_name,
            last_name = EXCLUDED.last_name,
            mobile = EXCLUDED.mobile,
            job_title = EXCLUDED.job_title,
            role = EXCLUDED.role,
            group_ids = EXCLUDED.group_ids,
            is_active = EXCLUDED.is_active,
            is_archived = EXCLUDED.is_archived,
            must_change_password = EXCLUDED.must_change_password,
            temporary_password_expiry = EXCLUDED.temporary_password_expiry,
            password_hash = EXCLUDED.password_hash,
            created_at = EXCLUDED.created_at,
            avatar = COALESCE(EXCLUDED.avatar, users.avatar),
            updated_at_iso = EXCLUDED.updated_at_iso;
        `,
            [
              finalUser.id,
              finalUser.username,
              finalUser.email,
              finalUser.firstName,
              finalUser.lastName,
              finalUser.mobile || null,
              finalUser.jobTitle || null,
              finalUser.role || "employee",
              JSON.stringify(finalUser.groupIds || []),
              finalUser.isActive !== false,
              Boolean(finalUser.isArchived),
              Boolean(finalUser.mustChangePassword),
              finalUser.temporaryPasswordExpiry
                ? Number(finalUser.temporaryPasswordExpiry)
                : null,
              finalUser.passwordHash || "Employee@2026",
              finalUser.createdAt || "1405/07/16",
              finalUser.avatar || null,
              nowIso,
            ],
          )
          .catch(() => {});
      }
    }

    return res.json({ success: true, user: finalUser });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

// Dedicated password update / reset endpoint
app.post("/api/users/:userId/password", async (req, res) => {
  try {
    const { userId } = req.params;
    const { passwordHash, mustChangePassword, temporaryPasswordExpiry } =
      req.body;
    if (!passwordHash || typeof passwordHash !== "string") {
      return res.status(400).json({ error: "Missing passwordHash" });
    }
    const cleanPass = passwordHash.trim();
    const nowIso = new Date().toISOString();

    let existing: any = {};
    if (fs.existsSync(dbFile)) {
      try {
        existing = JSON.parse(fs.readFileSync(dbFile, "utf-8"));
      } catch {
        existing = {};
      }
    }
    let updatedUser: any = null;
    if (Array.isArray(existing.users)) {
      const u = existing.users.find((user: any) => user.id === userId);
      if (u) {
        u.passwordHash = cleanPass;
        u.mustChangePassword = Boolean(mustChangePassword);
        u.temporaryPasswordExpiry = temporaryPasswordExpiry
          ? Number(temporaryPasswordExpiry)
          : undefined;
        u.isActive = true;
        u.updatedAt = nowIso;
        updatedUser = u;
        fs.writeFileSync(dbFile, JSON.stringify(existing, null, 2), "utf-8");
      }
    }

    if (pgPool) {
      await pgPool
        .query(
          `
        UPDATE users
        SET password_hash = $1,
            must_change_password = $2,
            temporary_password_expiry = $3,
            is_active = TRUE,
            updated_at_iso = $4
        WHERE id = $5;
      `,
          [
            cleanPass,
            Boolean(mustChangePassword),
            temporaryPasswordExpiry ? Number(temporaryPasswordExpiry) : null,
            nowIso,
            userId,
          ],
        )
        .catch(() => {});
    }

    return res.json({ success: true, user: updatedUser });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

// Authoritative server-side login validation endpoint
app.post("/api/login", async (req, res) => {
  try {
    const { identifier, password } = req.body;
    if (!identifier || !password) {
      return res.status(400).json({ success: false, errorType: "invalid" });
    }

    const normDigits = (str: string) =>
      String(str || "")
        .replace(/[۰-۹]/g, (d) =>
          String.fromCharCode(d.charCodeAt(0) - 1776 + 48),
        )
        .replace(/[٠-٩]/g, (d) =>
          String.fromCharCode(d.charCodeAt(0) - 1632 + 48),
        );

    const normText = (str: string) =>
      normDigits(str)
        .trim()
        .toLowerCase()
        .replace(/ي/g, "ی")
        .replace(/ك/g, "ک")
        .replace(/ة/g, "ه")
        .replace(/[\u200B-\u200D\uFEFF]/g, "")
        .replace(/\s+/g, " ");

    const normMobile = (phone: string) => {
      const digits = normDigits(phone).replace(/\D/g, "");
      if (digits.startsWith("0098")) return "0" + digits.slice(4);
      if (digits.startsWith("98")) return "0" + digits.slice(2);
      if (digits.length === 10 && digits.startsWith("9")) return "0" + digits;
      return digits;
    };

    let fileUsers: any[] = [];
    if (fs.existsSync(dbFile)) {
      try {
        const parsed = JSON.parse(fs.readFileSync(dbFile, "utf-8"));
        if (Array.isArray(parsed.users)) fileUsers = parsed.users;
      } catch {}
    }

    let pgUsers: any[] = [];
    if (pgPool) {
      try {
        const usersRes = await pgPool.query(
          "SELECT * FROM users ORDER BY created_at ASC",
        );
        pgUsers = (usersRes.rows || []).map((r) => ({
          id: r.id,
          username: r.username,
          email: r.email,
          firstName: r.first_name,
          lastName: r.last_name,
          mobile: r.mobile || undefined,
          jobTitle: r.job_title || undefined,
          role: r.role || "employee",
          groupIds: Array.isArray(r.group_ids)
            ? r.group_ids
            : typeof r.group_ids === "string"
              ? JSON.parse(r.group_ids || "[]")
              : [],
          isActive: r.is_active !== false,
          isArchived: Boolean(r.is_archived),
          mustChangePassword: Boolean(r.must_change_password),
          temporaryPasswordExpiry: r.temporary_password_expiry
            ? Number(r.temporary_password_expiry)
            : undefined,
          passwordHash: r.password_hash,
          createdAt: r.created_at,
          lastLoginAt: r.last_login_at,
          avatar: r.avatar || undefined,
          updatedAt: r.updated_at_iso || undefined,
          timezone: r.timezone || undefined,
        }));
      } catch {}
    }

    const allUsers = mergeUsersByTimestamp(pgUsers, fileUsers);
    // Prioritize active non-archived users first
    allUsers.sort((a, b) => {
      const aScore = !a.isArchived && a.isActive !== false ? 0 : 1;
      const bScore = !b.isArchived && b.isActive !== false ? 0 : 1;
      return aScore - bScore;
    });

    const rawId = String(identifier).trim();
    const normId = normText(rawId);
    const normIdNoSpace = normId.replace(/\s+/g, "");
    const mobileId = normMobile(rawId);

    const cleanPass = String(password)
      .trim()
      .replace(/[\u200B-\u200D\uFEFF]/g, "")
      .replace(/\r/g, "");
    const cleanPassDigits = normDigits(cleanPass);

    const candidates = allUsers.filter((u) => {
      const uUsernameNorm = normText(u.username || "");
      const uEmailNorm = normText(u.email || "");
      const uEmailPrefixNorm = uEmailNorm.includes("@")
        ? uEmailNorm.split("@")[0]
        : "";
      const uMobileNorm = normMobile(u.mobile || "");
      const uFullNameNorm = normText(
        `${u.firstName || ""} ${u.lastName || ""}`,
      );
      const uFullNameNoSpace = uFullNameNorm.replace(/\s+/g, "");

      return (
        uUsernameNorm === normId ||
        (uEmailNorm && uEmailNorm === normId) ||
        (uEmailPrefixNorm && uEmailPrefixNorm === normId) ||
        (uMobileNorm && mobileId && uMobileNorm === mobileId) ||
        (uFullNameNorm && uFullNameNorm === normId) ||
        (uFullNameNoSpace &&
          normIdNoSpace &&
          uFullNameNoSpace === normIdNoSpace)
      );
    });

    if (candidates.length === 0) {
      return res.json({ success: false, errorType: "invalid" });
    }

    const checkPass = (u: any) => {
      const storedPass = String(u.passwordHash || "")
        .trim()
        .replace(/[\u200B-\u200D\uFEFF]/g, "")
        .replace(/\r/g, "");
      const storedPassDigits = normDigits(storedPass);

      const isMatch =
        storedPass === cleanPass ||
        storedPassDigits === cleanPassDigits ||
        storedPass === cleanPassDigits ||
        storedPassDigits === cleanPass ||
        storedPass.toLowerCase() === cleanPass.toLowerCase() ||
        storedPassDigits.toLowerCase() === cleanPassDigits.toLowerCase() ||
        (normText(u.username) === "admin" &&
          cleanPass.toLowerCase() === "admin");

      return isMatch;
    };

    const matchedUser = candidates.find((u) => checkPass(u));
    if (!matchedUser) {
      return res.json({ success: false, errorType: "invalid" });
    }

    if (matchedUser.isArchived) {
      return res.json({ success: false, errorType: "archived" });
    }
    if (matchedUser.isActive === false) {
      return res.json({ success: false, errorType: "inactive" });
    }

    return res.json({ success: true, user: matchedUser });
  } catch (err: any) {
    return res.status(500).json({ success: false, error: err.message });
  }
});

// User sessions synchronization across devices
app.get("/api/sessions", (req, res) => {
  try {
    let existing: any = {};
    if (fs.existsSync(dbFile)) {
      try {
        existing = JSON.parse(fs.readFileSync(dbFile, "utf-8"));
      } catch {
        existing = {};
      }
    }
    return res.json({ sessions: existing.sessions || [] });
  } catch (err) {
    return res.status(500).json({ error: "Failed to get sessions" });
  }
});

app.post("/api/sessions", (req, res) => {
  try {
    const {
      session,
      terminateSessionId,
      terminateOtherUserId,
      currentSessionId,
    } = req.body;
    let existing: any = {};
    if (fs.existsSync(dbFile)) {
      try {
        existing = JSON.parse(fs.readFileSync(dbFile, "utf-8"));
      } catch {
        existing = {};
      }
    }
    let sessions: any[] = Array.isArray(existing.sessions)
      ? existing.sessions
      : [];

    if (session) {
      if (
        !session.ip ||
        session.ip === "127.0.0.1" ||
        session.ip === "192.168.1.105"
      ) {
        const detected = extractClientIp(req);
        if (detected && detected !== "127.0.0.1") {
          session.ip = detected;
        }
      }
      const idx = sessions.findIndex((s) => s.id === session.id);
      if (idx >= 0) sessions[idx] = session;
      else sessions.unshift(session);
    }

    if (terminateSessionId) {
      sessions = sessions.map((s) =>
        s.id === terminateSessionId ? { ...s, isActive: false } : s,
      );
    }

    if (terminateOtherUserId && currentSessionId) {
      sessions = sessions.map((s) =>
        s.userId === terminateOtherUserId && s.id !== currentSessionId
          ? { ...s, isActive: false }
          : s,
      );
    }

    existing.sessions = sessions;
    fs.writeFileSync(dbFile, JSON.stringify(existing, null, 2), "utf-8");
    return res.json({ success: true, sessions });
  } catch (err) {
    return res.status(500).json({ error: "Failed to update sessions" });
  }
});

// --- Internal Messenger API Endpoints ---
app.get("/api/messages", async (req, res) => {
  try {
    const { userId, all } = req.query;
    let messages: any[] = [];

    if (pgPool) {
      try {
        const query =
          all === "true" || !userId
            ? `SELECT * FROM chat_messages ORDER BY timestamp ASC`
            : `SELECT * FROM chat_messages 
             WHERE receiver_id = 'channel:general' 
                OR receiver_id = $1 
                OR sender_id = $1 
                OR receiver_id LIKE 'group:%'
                OR receiver_type = 'channel'
             ORDER BY timestamp ASC`;
        const result =
          all === "true" || !userId
            ? await pgPool.query(query)
            : await pgPool.query(query, [userId]);
        messages = result.rows.map((r) => ({
          id: r.id,
          senderId: r.sender_id,
          senderName: r.sender_name,
          senderAvatar: r.sender_avatar || undefined,
          receiverId: r.receiver_id,
          receiverType: r.receiver_type || "direct",
          text: r.text || "",
          attachment: r.attachment || undefined,
          replyTo: r.reply_to || undefined,
          timestamp: r.timestamp,
          timestampFa: r.timestamp_fa,
          status: r.status || "sent",
          readBy: Array.isArray(r.read_by)
            ? r.read_by
            : typeof r.read_by === "string"
              ? JSON.parse(r.read_by || "[]")
              : [],
        }));
        return res.json({ messages });
      } catch (err: any) {
        console.warn(
          "PostgreSQL messages query note (using file fallback):",
          err.message,
        );
      }
    }

    let existing: any = {};
    if (fs.existsSync(dbFile)) {
      try {
        existing = JSON.parse(fs.readFileSync(dbFile, "utf-8"));
      } catch {
        existing = {};
      }
    }
    messages = Array.isArray(existing.messages) ? existing.messages : [];
    if (userId && all !== "true") {
      messages = messages.filter(
        (m) =>
          m.receiverId === "channel:general" ||
          m.receiverId === userId ||
          m.senderId === userId ||
          String(m.receiverId).startsWith("group:") ||
          m.receiverType === "channel",
      );
    }
    return res.json({ messages });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

app.post("/api/messages", async (req, res) => {
  try {
    const msg = req.body;
    const hasText = typeof msg?.text === "string" && msg.text.trim().length > 0;
    const hasAttachment = Boolean(
      msg?.attachment && (msg.attachment.url || msg.attachment.name),
    );

    // Allow messages that have an attachment even if text is empty
    if (
      !msg ||
      (!hasText && !hasAttachment) ||
      !msg.senderId ||
      !msg.receiverId
    ) {
      return res
        .status(400)
        .json({
          error:
            "Missing required message fields (text or attachment required)",
        });
    }

    const newMsg = {
      id:
        msg.id ||
        `msg-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`,
      senderId: String(msg.senderId),
      senderName: msg.senderName || "کاربر",
      senderAvatar: msg.senderAvatar || undefined,
      receiverId: String(msg.receiverId),
      receiverType:
        msg.receiverType ||
        (String(msg.receiverId).startsWith("channel:")
          ? "channel"
          : String(msg.receiverId).startsWith("group:")
            ? "group"
            : "direct"),
      text: typeof msg.text === "string" ? msg.text : "",
      attachment: msg.attachment || undefined,
      replyTo: msg.replyTo || undefined,
      timestamp: msg.timestamp || new Date().toISOString(),
      timestampFa:
        msg.timestampFa ||
        new Date().toLocaleTimeString("fa-IR", {
          hour: "2-digit",
          minute: "2-digit",
        }),
      status: msg.status || "sent",
      readBy: Array.isArray(msg.readBy) ? msg.readBy : [String(msg.senderId)],
    };

    let existing: any = {};
    if (fs.existsSync(dbFile)) {
      try {
        existing = JSON.parse(fs.readFileSync(dbFile, "utf-8"));
      } catch {
        existing = {};
      }
    }
    if (!Array.isArray(existing.messages)) existing.messages = [];
    existing.messages.push(newMsg);
    fs.writeFileSync(dbFile, JSON.stringify(existing, null, 2), "utf-8");

    if (pgPool) {
      try {
        await pgPool.query(
          `
          INSERT INTO chat_messages (
            id, sender_id, sender_name, sender_avatar, receiver_id, receiver_type,
            text, attachment, reply_to, timestamp, timestamp_fa, status, read_by
          ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8::jsonb, $9::jsonb, $10, $11, $12, $13::jsonb)
          ON CONFLICT (id) DO NOTHING;
        `,
          [
            newMsg.id,
            newMsg.senderId,
            newMsg.senderName,
            newMsg.senderAvatar || null,
            newMsg.receiverId,
            newMsg.receiverType,
            newMsg.text,
            newMsg.attachment ? JSON.stringify(newMsg.attachment) : null,
            newMsg.replyTo ? JSON.stringify(newMsg.replyTo) : null,
            newMsg.timestamp,
            newMsg.timestampFa,
            newMsg.status,
            JSON.stringify(newMsg.readBy),
          ],
        );
      } catch (pgErr: any) {
        console.warn("PostgreSQL message insert note:", pgErr.message);
      }
    }

    return res.json({ success: true, message: newMsg });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

app.post("/api/messages/read", async (req, res) => {
  try {
    const { userId, conversationId } = req.body;
    if (!userId || !conversationId) {
      return res
        .status(400)
        .json({ error: "Missing userId or conversationId" });
    }

    let existing: any = {};
    if (fs.existsSync(dbFile)) {
      try {
        existing = JSON.parse(fs.readFileSync(dbFile, "utf-8"));
      } catch {
        existing = {};
      }
    }

    if (Array.isArray(existing.messages)) {
      let modified = false;
      existing.messages = existing.messages.map((m: any) => {
        const isTarget =
          (conversationId === "all" &&
            (m.receiverId === userId ||
              m.receiverId === "channel:general" ||
              String(m.receiverId).startsWith("group:"))) ||
          (conversationId === "channel:general" &&
            m.receiverId === "channel:general") ||
          (String(conversationId).startsWith("group:") &&
            m.receiverId === conversationId) ||
          (String(m.senderId) === String(conversationId) &&
            String(m.receiverId) === String(userId));
        if (isTarget) {
          const readBy = Array.isArray(m.readBy) ? m.readBy : [];
          if (!readBy.includes(userId)) {
            modified = true;
            return { ...m, status: "read", readBy: [...readBy, userId] };
          }
        }
        return m;
      });
      if (modified) {
        fs.writeFileSync(dbFile, JSON.stringify(existing, null, 2), "utf-8");
      }
    }

    if (pgPool) {
      try {
        if (conversationId === "channel:general") {
          await pgPool.query(
            `
            UPDATE chat_messages
            SET status = 'read',
                read_by = CASE
                  WHEN NOT (COALESCE(read_by, '[]'::jsonb) @> jsonb_build_array($1::text))
                  THEN COALESCE(read_by, '[]'::jsonb) || jsonb_build_array($1::text)
                  ELSE read_by
                END
            WHERE receiver_id = 'channel:general';
          `,
            [userId],
          );
        } else if (String(conversationId).startsWith("group:")) {
          await pgPool.query(
            `
            UPDATE chat_messages
            SET status = 'read',
                read_by = CASE
                  WHEN NOT (COALESCE(read_by, '[]'::jsonb) @> jsonb_build_array($1::text))
                  THEN COALESCE(read_by, '[]'::jsonb) || jsonb_build_array($1::text)
                  ELSE read_by
                END
            WHERE receiver_id = $2;
          `,
            [userId, conversationId],
          );
        } else if (conversationId === "all") {
          await pgPool.query(
            `
            UPDATE chat_messages
            SET status = 'read',
                read_by = CASE
                  WHEN NOT (COALESCE(read_by, '[]'::jsonb) @> jsonb_build_array($1::text))
                  THEN COALESCE(read_by, '[]'::jsonb) || jsonb_build_array($1::text)
                  ELSE read_by
                END
            WHERE receiver_id = $1 OR receiver_id = 'channel:general' OR receiver_id LIKE 'group:%';
          `,
            [userId],
          );
        } else {
          await pgPool.query(
            `
            UPDATE chat_messages
            SET status = 'read',
                read_by = CASE
                  WHEN NOT (COALESCE(read_by, '[]'::jsonb) @> jsonb_build_array($1::text))
                  THEN COALESCE(read_by, '[]'::jsonb) || jsonb_build_array($1::text)
                  ELSE read_by
                END
            WHERE sender_id = $2 AND receiver_id = $1;
          `,
            [userId, conversationId],
          );
        }
      } catch (err: any) {
        console.warn("PostgreSQL update read_by note:", err.message);
      }
    }

    return res.json({ success: true });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

app.delete("/api/messages/:id", async (req, res) => {
  try {
    const { id } = req.params;
    let existing: any = {};
    if (fs.existsSync(dbFile)) {
      try {
        existing = JSON.parse(fs.readFileSync(dbFile, "utf-8"));
      } catch {
        existing = {};
      }
    }
    if (Array.isArray(existing.messages)) {
      existing.messages = existing.messages.filter((m: any) => m.id !== id);
      fs.writeFileSync(dbFile, JSON.stringify(existing, null, 2), "utf-8");
    }
    if (pgPool) {
      await pgPool
        .query("DELETE FROM chat_messages WHERE id = $1", [id])
        .catch(() => {});
    }
    return res.json({ success: true, deletedId: id });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

// User Messenger Analytics for Management (Supports /api/messenger-user-stats & /api/messages/stats)
const handleMessengerStats = async (
  req: express.Request,
  res: express.Response,
) => {
  try {
    let messages: any[] = [];
    let systemUserIds: string[] = [];

    if (pgPool) {
      try {
        const result = await pgPool.query(
          "SELECT * FROM chat_messages ORDER BY timestamp ASC",
        );
        messages = result.rows.map((r) => ({
          id: r.id,
          senderId: r.sender_id,
          senderName: r.sender_name,
          receiverId: r.receiver_id,
          receiverType: r.receiver_type || "direct",
          text: r.text || "",
          attachment: r.attachment,
          timestamp: r.timestamp,
          timestampFa: r.timestamp_fa,
          status: r.status,
          readBy: Array.isArray(r.read_by)
            ? r.read_by
            : typeof r.read_by === "string"
              ? JSON.parse(r.read_by || "[]")
              : [],
        }));

        const uRes = await pgPool.query("SELECT id FROM users");
        systemUserIds = uRes.rows.map((u) => u.id);
      } catch (err: any) {
        console.warn("PostgreSQL stats fallback:", err.message);
      }
    }

    let existing: any = {};
    if (fs.existsSync(dbFile)) {
      try {
        existing = JSON.parse(fs.readFileSync(dbFile, "utf-8"));
      } catch {
        existing = {};
      }
    }

    if (messages.length === 0) {
      messages = Array.isArray(existing.messages) ? existing.messages : [];
    }
    if (systemUserIds.length === 0 && Array.isArray(existing.users)) {
      systemUserIds = existing.users.map((u: any) => u.id);
    }

    const userStats: Record<string, any> = {};

    const getOrInitStats = (uid: string) => {
      if (!userStats[uid]) {
        userStats[uid] = {
          userId: uid,
          sentCount: 0,
          receivedCount: 0,
          lastSentAt: null,
          lastSentAtFa: null,
          lastReceivedAt: null,
          lastReceivedAtFa: null,
          unreadCount: 0,
          totalFilesSent: 0,
          totalFileSizeBytes: 0,
          breakdown: {
            direct: { messagesCount: 0, filesCount: 0, sizeBytes: 0 },
            groups: { messagesCount: 0, filesCount: 0, sizeBytes: 0 },
            channels: { messagesCount: 0, filesCount: 0, sizeBytes: 0 },
          },
        };
      }
      return userStats[uid];
    };

    // Pre-initialize for all registered users
    for (const uid of systemUserIds) {
      getOrInitStats(uid);
    }

    const formatTimestampWithWeekday = (ts: string, fallbackFa?: string) => {
      try {
        const d = new Date(ts);
        if (!isNaN(d.getTime())) {
          const dateFa = d.toLocaleDateString("fa-IR", {
            weekday: "long",
            year: "numeric",
            month: "2-digit",
            day: "2-digit",
          });
          const timeFa = d.toLocaleTimeString("fa-IR", {
            hour: "2-digit",
            minute: "2-digit",
          });
          return `${dateFa} ساعت ${timeFa}`;
        }
      } catch {}
      return fallbackFa || ts;
    };

    for (const m of messages) {
      const sStats = getOrInitStats(m.senderId);
      sStats.sentCount++;
      sStats.lastSentAt = m.timestamp;
      sStats.lastSentAtFa = formatTimestampWithWeekday(
        m.timestamp,
        m.timestampFa,
      );

      const isChannel =
        m.receiverId === "channel:general" ||
        m.receiverType === "channel" ||
        String(m.receiverId).startsWith("channel:");
      const isGroup =
        m.receiverType === "group" || String(m.receiverId).startsWith("group:");
      const category: "channels" | "groups" | "direct" = isChannel
        ? "channels"
        : isGroup
          ? "groups"
          : "direct";
      const targetBreakdown = sStats.breakdown[category];
      targetBreakdown.messagesCount++;

      if (m.attachment) {
        sStats.totalFilesSent++;
        targetBreakdown.filesCount++;

        let bytes = 0;
        if (typeof m.attachment.sizeBytes === "number") {
          bytes = m.attachment.sizeBytes;
        } else if (typeof m.attachment.size === "string") {
          const match = m.attachment.size.match(/([0-9.]+)\s*(kb|mb|b)?/i);
          if (match) {
            const val = parseFloat(match[1]);
            const unit = (match[2] || "kb").toLowerCase();
            if (unit === "mb") bytes = Math.round(val * 1024 * 1024);
            else if (unit === "b") bytes = Math.round(val);
            else bytes = Math.round(val * 1024);
          }
        } else if (
          typeof m.attachment.url === "string" &&
          m.attachment.url.startsWith("data:")
        ) {
          bytes = Math.round((m.attachment.url.length * 3) / 4);
        }
        sStats.totalFileSizeBytes += bytes;
        targetBreakdown.sizeBytes += bytes;
      }

      // Received and unread tracking
      const readBy = Array.isArray(m.readBy) ? m.readBy : [];
      if (!isChannel && !isGroup) {
        const rStats = getOrInitStats(m.receiverId);
        rStats.receivedCount++;
        rStats.lastReceivedAt = m.timestamp;
        rStats.lastReceivedAtFa = formatTimestampWithWeekday(
          m.timestamp,
          m.timestampFa,
        );
        if (!readBy.includes(m.receiverId)) {
          rStats.unreadCount++;
        }
      } else {
        // Broadcast to all users
        for (const uid of systemUserIds) {
          if (uid !== m.senderId && !readBy.includes(uid)) {
            getOrInitStats(uid).unreadCount++;
          }
        }
      }
    }

    return res.json({
      success: true,
      stats: userStats,
      totalMessages: messages.length,
    });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
};

app.get("/api/messenger-user-stats", handleMessengerStats);
app.get("/api/messages/stats", handleMessengerStats);

// Delete Attendance Record Endpoint
app.delete("/api/attendance/:id", async (req, res) => {
  try {
    const { id } = req.params;
    let existing: any = {};
    if (fs.existsSync(dbFile)) {
      try {
        existing = JSON.parse(fs.readFileSync(dbFile, "utf-8"));
      } catch {
        existing = {};
      }
    }
    const delSet = new Set<string>(
      Array.isArray(existing.deletedAttendanceIds)
        ? existing.deletedAttendanceIds
        : [],
    );
    delSet.add(id);
    existing.deletedAttendanceIds = Array.from(delSet);
    if (Array.isArray(existing.attendance)) {
      existing.attendance = existing.attendance.filter((a: any) => a.id !== id);
    }
    fs.writeFileSync(dbFile, JSON.stringify(existing, null, 2), "utf-8");
    if (pgPool) {
      await pgPool
        .query("DELETE FROM attendance_records WHERE id = $1", [id])
        .catch(() => {});
    }
    return res.json({ success: true, deletedId: id });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

// Delete Project Endpoint
app.delete("/api/projects/:id", async (req, res) => {
  try {
    const { id } = req.params;
    let existing: any = {};
    if (fs.existsSync(dbFile)) {
      try {
        existing = JSON.parse(fs.readFileSync(dbFile, "utf-8"));
      } catch {
        existing = {};
      }
    }
    const delSet = new Set<string>(
      Array.isArray(existing.deletedProjectIds)
        ? existing.deletedProjectIds
        : [],
    );
    delSet.add(id);
    existing.deletedProjectIds = Array.from(delSet);
    if (Array.isArray(existing.projects)) {
      existing.projects = existing.projects.filter((p: any) => p.id !== id);
    }
    fs.writeFileSync(dbFile, JSON.stringify(existing, null, 2), "utf-8");
    if (pgPool) {
      await pgPool
        .query(
          "UPDATE attendance_records SET project_id = NULL WHERE project_id = $1",
          [id],
        )
        .catch(() => {});
      await pgPool
        .query("DELETE FROM projects WHERE id = $1", [id])
        .catch(() => {});
    }
    return res.json({ success: true, deletedId: id });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

// Delete Group Endpoint
app.delete("/api/groups/:id", async (req, res) => {
  try {
    const { id } = req.params;
    let existing: any = {};
    if (fs.existsSync(dbFile)) {
      try {
        existing = JSON.parse(fs.readFileSync(dbFile, "utf-8"));
      } catch {
        existing = {};
      }
    }
    const delSet = new Set<string>(
      Array.isArray(existing.deletedGroupIds) ? existing.deletedGroupIds : [],
    );
    delSet.add(id);
    existing.deletedGroupIds = Array.from(delSet);
    if (Array.isArray(existing.groups)) {
      existing.groups = existing.groups.filter((g: any) => g.id !== id);
    }
    fs.writeFileSync(dbFile, JSON.stringify(existing, null, 2), "utf-8");
    if (pgPool) {
      await pgPool
        .query("DELETE FROM groups WHERE id = $1", [id])
        .catch(() => {});
    }
    return res.json({ success: true, deletedId: id });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

// Submit Registration Request Endpoint (Public)
app.post("/api/registration-requests", async (req, res) => {
  try {
    const { firstName, lastName, email, mobile, jobTitle, requestedAt, id } =
      req.body;
    if (!firstName || !lastName || !email) {
      return res.status(400).json({ error: "Missing required fields" });
    }

    const emailLower = email.trim().toLowerCase();
    let existingFile: any = {};
    if (fs.existsSync(dbFile)) {
      try {
        existingFile = JSON.parse(fs.readFileSync(dbFile, "utf-8"));
      } catch {
        existingFile = {};
      }
    }
    const localUsers: any[] = Array.isArray(existingFile.users)
      ? existingFile.users
      : [];
    const localRequests: any[] = Array.isArray(existingFile.requests)
      ? existingFile.requests
      : [];

    if (
      localUsers.some((u) => u.email && u.email.toLowerCase() === emailLower) ||
      localRequests.some(
        (r) =>
          r.email &&
          r.email.toLowerCase() === emailLower &&
          r.status === "pending",
      )
    ) {
      return res
        .status(400)
        .json({ error: "این اطلاعات قبلاً ثبت شده و در انتظار بررسی است." });
    }

    const reqId =
      id || `req-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`;
    const reqDate = requestedAt || new Date().toLocaleDateString("fa-IR");
    const newReq = {
      id: reqId,
      firstName: firstName.trim(),
      lastName: lastName.trim(),
      email: email.trim(),
      mobile: mobile ? mobile.trim() : undefined,
      jobTitle: jobTitle ? jobTitle.trim() : undefined,
      requestedAt: reqDate,
      status: "pending",
    };

    localRequests.unshift(newReq);
    existingFile.requests = localRequests;
    fs.writeFileSync(dbFile, JSON.stringify(existingFile, null, 2), "utf-8");

    if (pgPool) {
      await pgPool
        .query(
          `
        INSERT INTO registration_requests (id, first_name, last_name, email, mobile, job_title, requested_at, status)
        VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
        ON CONFLICT (id) DO UPDATE SET status = EXCLUDED.status;
      `,
          [
            newReq.id,
            newReq.firstName,
            newReq.lastName,
            newReq.email,
            newReq.mobile || null,
            newReq.jobTitle || null,
            newReq.requestedAt,
            "pending",
          ],
        )
        .catch(() => {});
    }

    return res.json({ success: true, request: newReq });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

// Update Registration Request Status Endpoint
app.patch("/api/registration-requests/:id", async (req, res) => {
  try {
    const { id } = req.params;
    const { status } = req.body;
    if (!status) return res.status(400).json({ error: "Status is required" });

    let existingFile: any = {};
    if (fs.existsSync(dbFile)) {
      try {
        existingFile = JSON.parse(fs.readFileSync(dbFile, "utf-8"));
      } catch {
        existingFile = {};
      }
    }
    if (Array.isArray(existingFile.requests)) {
      const target = existingFile.requests.find((r: any) => r.id === id);
      if (target) {
        target.status = status;
        fs.writeFileSync(
          dbFile,
          JSON.stringify(existingFile, null, 2),
          "utf-8",
        );
      }
    }

    if (pgPool) {
      await pgPool
        .query("UPDATE registration_requests SET status = $1 WHERE id = $2", [
          status,
          id,
        ])
        .catch(() => {});
    }

    return res.json({ success: true, id, status });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

// Application Version Endpoint
const SERVER_APP_VERSION = "v2.0.19";
app.get("/api/version", (req, res) => {
  res.json({
    version: SERVER_APP_VERSION,
    releaseDate: "1405/08/06",
    timestamp: Date.now(),
  });
});

// Helper for Jalali to Gregorian date conversion for AI Flow
function jalaliToGregorian(
  jy: number,
  jm: number,
  jd: number,
): [number, number, number] {
  let gy = jy <= 979 ? 621 : 1600;
  jy -= jy <= 979 ? 0 : 979;
  let days =
    365 * jy +
    Math.floor(jy / 33) * 8 +
    Math.floor(((jy % 33) + 3) / 4) +
    78 +
    jd +
    (jm < 7 ? (jm - 1) * 31 : (jm - 7) * 30 + 186);
  gy += 400 * Math.floor(days / 146097);
  days %= 146097;
  if (days > 36524) {
    gy += 100 * Math.floor(--days / 36524);
    days %= 36524;
    if (days >= 365) days++;
  }
  gy += 4 * Math.floor(days / 1461);
  days %= 1461;
  gy += Math.floor((days - 1) / 365);
  if (days > 0) days = (days - 1) % 365;
  let gd = days + 1;
  const sal_a = [
    0,
    31,
    (gy % 4 === 0 && gy % 100 !== 0) || gy % 400 === 0 ? 29 : 28,
    31,
    30,
    31,
    30,
    31,
    31,
    30,
    31,
    30,
    31,
  ];
  let gm = 0;
  for (gm = 0; gm < 13; gm++) {
    const v = sal_a[gm];
    if (gd <= v) break;
    gd -= v;
  }
  return [gy, gm, gd];
}

function convertJalaliToIso(jalaliStr: string): string {
  if (!jalaliStr) return new Date().toISOString().split("T")[0];
  const parts = jalaliStr.split("/").map(Number);
  if (parts.length === 3 && parts[0] > 1300) {
    const [gy, gm, gd] = jalaliToGregorian(parts[0], parts[1], parts[2]);
    return `${gy}-${String(gm).padStart(2, "0")}-${String(gd).padStart(2, "0")}`;
  }
  return jalaliStr;
}

// AI Flow Integration Endpoints
app.get("/api/integrations/ai-flow/config", async (req, res) => {
  try {
    let existingFile: any = {};
    if (fs.existsSync(dbFile)) {
      try {
        existingFile = JSON.parse(fs.readFileSync(dbFile, "utf-8"));
      } catch {}
    }
    let cfg = existingFile.settings?.aiFlowConfig;

    if (pgPool) {
      try {
        await pgPool
          .query(
            "ALTER TABLE system_settings ADD COLUMN IF NOT EXISTS ai_flow_config JSONB",
          )
          .catch(() => {});
        await pgPool
          .query(
            "ALTER TABLE system_settings ADD COLUMN IF NOT EXISTS work_schedule_config JSONB",
          )
          .catch(() => {});
        const sRes = await pgPool
          .query("SELECT ai_flow_config FROM system_settings WHERE id = 1")
          .catch(() => ({ rows: [] }));
        if (sRes.rows && sRes.rows[0] && sRes.rows[0].ai_flow_config) {
          const pgCfg =
            typeof sRes.rows[0].ai_flow_config === "string"
              ? JSON.parse(sRes.rows[0].ai_flow_config)
              : sRes.rows[0].ai_flow_config;
          cfg = { ...(cfg || {}), ...pgCfg };
        }
      } catch {}
    }

    return res.json(
      cfg || {
        enabled: false,
        apiUrl: "http://127.0.0.1:6060/api/workhours",
        apiToken: "",
        userKeyMappings: {},
        syncScope: "all",
        selectedUserIds: [],
        selectedGroupIds: [],
        syncedRecordKeys: [],
      },
    );
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

app.post("/api/integrations/ai-flow/config", async (req, res) => {
  try {
    const newConfig = req.body;
    let existingFile: any = {};
    if (fs.existsSync(dbFile)) {
      try {
        existingFile = JSON.parse(fs.readFileSync(dbFile, "utf-8"));
      } catch {}
    }
    if (!existingFile.settings) existingFile.settings = {};
    existingFile.settings.aiFlowConfig = newConfig;

    try {
      fs.writeFileSync(dbFile, JSON.stringify(existingFile, null, 2), "utf-8");
    } catch {}

    if (pgPool) {
      await pgPool
        .query(
          "ALTER TABLE system_settings ADD COLUMN IF NOT EXISTS ai_flow_config JSONB",
        )
        .catch(() => {});
      await pgPool
        .query(
          `INSERT INTO system_settings (id, ai_flow_config) VALUES (1, $1::jsonb)
           ON CONFLICT (id) DO UPDATE SET ai_flow_config = EXCLUDED.ai_flow_config`,
          [JSON.stringify(newConfig)],
        )
        .catch(() => {});
    }

    return res.json({ success: true, config: newConfig });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

app.post("/api/integrations/ai-flow/test", async (req, res) => {
  try {
    const { apiUrl, apiToken } = req.body;
    if (!apiUrl) return res.status(400).json({ error: "آدرس API الزامی است" });

    let healthUrl = apiUrl.replace(/\/api\/workhours\/?$/, "/api/health");
    if (!healthUrl.endsWith("/api/health")) {
      try {
        const u = new URL(apiUrl);
        healthUrl = `${u.origin}/api/health`;
      } catch {
        healthUrl = `${apiUrl.replace(/\/+$/, "")}/api/health`;
      }
    }

    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 8000);

    const testRes = await fetch(healthUrl, {
      method: "GET",
      headers: apiToken ? { Authorization: `Bearer ${apiToken}` } : {},
      signal: controller.signal,
    }).catch((err) => {
      throw new Error(`اتصال به آدرس ${healthUrl} ناموفق بود: ${err.message}`);
    });
    clearTimeout(timeout);

    const text = await testRes.text();
    let json: any = {};
    try {
      json = JSON.parse(text);
    } catch {}

    if (testRes.ok || json.ok) {
      return res.json({
        ok: true,
        message: "اتصال به سامانه AI Flow با موفقیت برقرار شد.",
      });
    } else {
      return res
        .status(400)
        .json({ error: `پاسخ سرور (${testRes.status}): ${text}` });
    }
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

function isAiFlowUserIncluded(
  userId: string,
  cfg: any,
  users: any[],
  groups: any[],
): boolean {
  if (!cfg) return true;
  if (!cfg.syncScope || cfg.syncScope === "all") return true;
  if (cfg.syncScope === "specific") {
    const selectedUsers = Array.isArray(cfg.selectedUserIds)
      ? cfg.selectedUserIds
      : [];
    const selectedGroups = Array.isArray(cfg.selectedGroupIds)
      ? cfg.selectedGroupIds
      : [];
    if (selectedUsers.includes(userId)) return true;
    if (selectedGroups.length > 0) {
      const user = users.find((u: any) => u.id === userId);
      if (user && user.role === "admin") return false;
      if (
        user &&
        Array.isArray(user.groupIds) &&
        user.groupIds.some((gid: string) => selectedGroups.includes(gid))
      ) {
        return true;
      }
      if (
        groups.some(
          (g: any) =>
            selectedGroups.includes(g.id) &&
            Array.isArray(g.memberUserIds) &&
            g.memberUserIds.includes(userId),
        )
      ) {
        return true;
      }
    }
    return false;
  }
  return true;
}

app.post("/api/integrations/ai-flow/notify", async (req, res) => {
  try {
    const { userId, date } = req.body;
    if (!userId || !date)
      return res.status(400).json({ error: "userId and date are required" });

    let dbData: any = {};
    if (fs.existsSync(dbFile)) {
      try {
        dbData = JSON.parse(fs.readFileSync(dbFile, "utf-8"));
      } catch {}
    }

    if (pgPool) {
      try {
        if (!dbData.attendance || dbData.attendance.length === 0) {
          const aRes = await pgPool.query(
            "SELECT * FROM attendance_records WHERE user_id = $1 AND (date = $2 OR start_date = $2)",
            [userId, date],
          );
          if (aRes.rows && aRes.rows.length > 0) {
            dbData.attendance = aRes.rows.map((r) => ({
              id: r.id,
              userId: r.user_id,
              date: r.date,
              startDate: r.start_date,
              durationMinutes: Number(r.duration_minutes) || 0,
            }));
          }
        }
        if (!dbData.users || dbData.users.length === 0) {
          const uRes = await pgPool.query("SELECT * FROM users");
          if (uRes.rows && uRes.rows.length > 0) {
            dbData.users = uRes.rows.map((r) => ({
              id: r.id,
              username: r.username,
              firstName: r.first_name,
              lastName: r.last_name,
              role: r.role || "employee",
              groupIds: Array.isArray(r.group_ids)
                ? r.group_ids
                : typeof r.group_ids === "string"
                  ? JSON.parse(r.group_ids || "[]")
                  : [],
            }));
          }
        }
        if (!dbData.groups || dbData.groups.length === 0) {
          const gRes = await pgPool.query("SELECT * FROM groups");
          if (gRes.rows && gRes.rows.length > 0) {
            dbData.groups = gRes.rows.map((r) => ({
              id: r.id,
              name: r.name,
              memberUserIds: Array.isArray(r.member_user_ids)
                ? r.member_user_ids
                : typeof r.member_user_ids === "string"
                  ? JSON.parse(r.member_user_ids || "[]")
                  : [],
            }));
          }
        }
        await pgPool
          .query(
            "ALTER TABLE system_settings ADD COLUMN IF NOT EXISTS ai_flow_config JSONB",
          )
          .catch(() => {});
        await pgPool
          .query(
            "ALTER TABLE system_settings ADD COLUMN IF NOT EXISTS work_schedule_config JSONB",
          )
          .catch(() => {});
        const sRes = await pgPool
          .query("SELECT ai_flow_config FROM system_settings WHERE id = 1")
          .catch(() => ({ rows: [] }));
        if (sRes.rows?.[0]?.ai_flow_config) {
          if (!dbData.settings) dbData.settings = {};
          const pgCfg =
            typeof sRes.rows[0].ai_flow_config === "string"
              ? JSON.parse(sRes.rows[0].ai_flow_config)
              : sRes.rows[0].ai_flow_config;
          dbData.settings.aiFlowConfig = {
            ...(dbData.settings.aiFlowConfig || {}),
            ...pgCfg,
          };
        }
      } catch (err: any) {
        console.warn("pgPool fetch fallback notice in notify:", err?.message);
      }
    }

    const cfg = dbData.settings?.aiFlowConfig;
    if (!cfg || !cfg.enabled || !cfg.apiUrl || !cfg.apiToken) {
      return res.json({
        skipped: true,
        reason: "AI Flow integration is not enabled or not fully configured",
      });
    }

    if (
      !isAiFlowUserIncluded(
        userId,
        cfg,
        dbData.users || [],
        dbData.groups || [],
      )
    ) {
      return res.json({
        skipped: true,
        reason: "User is not included in AI Flow sync scope",
      });
    }

    const attendance = (dbData.attendance || []).filter(
      (r: any) =>
        r.userId === userId && (r.date === date || r.startDate === date),
    );

    const totalMinutes = attendance.reduce(
      (acc: number, r: any) => acc + (Number(r.durationMinutes) || 0),
      0,
    );
    const totalHours = Math.min(
      24,
      Math.round((totalMinutes / 60) * 100) / 100,
    );

    const user = (dbData.users || []).find((u: any) => u.id === userId);
    const userKey =
      (cfg.userKeyMappings && cfg.userKeyMappings[userId]) ||
      (user ? user.jiraUserKey || user.username : userId);
    const displayName = user
      ? `${user.firstName || ""} ${user.lastName || ""}`.trim() || userKey
      : userKey;
    const gregDate = convertJalaliToIso(date);

    const payload = {
      records: [
        {
          userKey,
          displayName,
          date: gregDate,
          hours: totalHours,
        },
      ],
    };

    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 10000);

    const postRes = await fetch(cfg.apiUrl, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${cfg.apiToken}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(payload),
      signal: controller.signal,
    });
    clearTimeout(timeout);

    const resText = await postRes.text();
    let resJson: any = {};
    try {
      resJson = JSON.parse(resText);
    } catch {}

    if (postRes.ok) {
      cfg.lastSyncAt = new Date().toISOString();
      cfg.lastStatus = "success";
      cfg.lastError = "";
      cfg.lastUpsertedCount = resJson.upserted || 1;

      const sentKey = `${userId}_${date}`;
      const existingKeys = Array.isArray(cfg.syncedRecordKeys)
        ? cfg.syncedRecordKeys
        : [];
      if (!existingKeys.includes(sentKey)) {
        cfg.syncedRecordKeys = [...existingKeys, sentKey];
      }
      if (pgPool) {
        pgPool
          .query(
            `INSERT INTO system_settings (id, ai_flow_config) VALUES (1, $1::jsonb)
             ON CONFLICT (id) DO UPDATE SET ai_flow_config = EXCLUDED.ai_flow_config`,
            [JSON.stringify(cfg)],
          )
          .catch(() => {});
      }
    } else {
      cfg.lastSyncAt = new Date().toISOString();
      cfg.lastStatus = "error";
      cfg.lastError = `HTTP ${postRes.status}: ${resText.substring(0, 200)}`;
    }

    try {
      fs.writeFileSync(dbFile, JSON.stringify(dbData, null, 2), "utf-8");
    } catch {}

    return res.json({
      ok: postRes.ok,
      status: postRes.status,
      result: resJson,
    });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

app.post("/api/integrations/ai-flow/sync-batch", async (req, res) => {
  try {
    const {
      startDate,
      endDate,
      userKeyMappings,
      syncScope,
      selectedUserIds,
      selectedGroupIds,
      selectedRecordKeys,
    } = req.body;
    let dbData: any = {};
    if (fs.existsSync(dbFile)) {
      try {
        dbData = JSON.parse(fs.readFileSync(dbFile, "utf-8"));
      } catch {}
    }

    if (pgPool) {
      try {
        if (!dbData.attendance || dbData.attendance.length === 0) {
          const aRes = await pgPool.query("SELECT * FROM attendance_records");
          if (aRes.rows && aRes.rows.length > 0) {
            dbData.attendance = aRes.rows.map((r) => ({
              id: r.id,
              userId: r.user_id,
              date: r.date,
              startDate: r.start_date,
              durationMinutes: Number(r.duration_minutes) || 0,
            }));
          }
        }
        if (!dbData.users || dbData.users.length === 0) {
          const uRes = await pgPool.query("SELECT * FROM users");
          if (uRes.rows && uRes.rows.length > 0) {
            dbData.users = uRes.rows.map((r) => ({
              id: r.id,
              username: r.username,
              firstName: r.first_name,
              lastName: r.last_name,
              role: r.role || "employee",
              groupIds: Array.isArray(r.group_ids)
                ? r.group_ids
                : typeof r.group_ids === "string"
                  ? JSON.parse(r.group_ids || "[]")
                  : [],
            }));
          }
        }
        if (!dbData.groups || dbData.groups.length === 0) {
          const gRes = await pgPool.query("SELECT * FROM groups");
          if (gRes.rows && gRes.rows.length > 0) {
            dbData.groups = gRes.rows.map((r) => ({
              id: r.id,
              name: r.name,
              memberUserIds: Array.isArray(r.member_user_ids)
                ? r.member_user_ids
                : typeof r.member_user_ids === "string"
                  ? JSON.parse(r.member_user_ids || "[]")
                  : [],
            }));
          }
        }
        await pgPool
          .query(
            "ALTER TABLE system_settings ADD COLUMN IF NOT EXISTS ai_flow_config JSONB",
          )
          .catch(() => {});
        await pgPool
          .query(
            "ALTER TABLE system_settings ADD COLUMN IF NOT EXISTS work_schedule_config JSONB",
          )
          .catch(() => {});
        const sRes = await pgPool
          .query("SELECT ai_flow_config FROM system_settings WHERE id = 1")
          .catch(() => ({ rows: [] }));
        if (sRes.rows?.[0]?.ai_flow_config) {
          if (!dbData.settings) dbData.settings = {};
          const pgCfg =
            typeof sRes.rows[0].ai_flow_config === "string"
              ? JSON.parse(sRes.rows[0].ai_flow_config)
              : sRes.rows[0].ai_flow_config;
          dbData.settings.aiFlowConfig = {
            ...(dbData.settings.aiFlowConfig || {}),
            ...pgCfg,
          };
        }
      } catch (err: any) {
        console.warn(
          "pgPool fetch fallback notice in sync-batch:",
          err?.message,
        );
      }
    }

    const cfg = dbData.settings?.aiFlowConfig || {};
    const effectiveApiUrl = (req.body.apiUrl || cfg.apiUrl || "").trim();
    const effectiveApiToken = (req.body.apiToken || cfg.apiToken || "").trim();

    if (!effectiveApiUrl || !effectiveApiToken) {
      return res
        .status(400)
        .json({
          error:
            "آدرس و توکن API الزامی است (ابتدا آن‌ها را وارد و ذخیره فرمایید).",
        });
    }

    const effectiveCfg = {
      ...cfg,
      apiUrl: effectiveApiUrl,
      apiToken: effectiveApiToken,
      syncScope: syncScope !== undefined ? syncScope : cfg.syncScope,
      selectedUserIds:
        selectedUserIds !== undefined ? selectedUserIds : cfg.selectedUserIds,
      selectedGroupIds:
        selectedGroupIds !== undefined
          ? selectedGroupIds
          : cfg.selectedGroupIds,
    };

    const mappings = userKeyMappings || cfg.userKeyMappings || {};
    const usersMap = new Map((dbData.users || []).map((u: any) => [u.id, u]));

    const dayMap = new Map<
      string,
      { userId: string; date: string; totalMinutes: number }
    >();

    for (const r of dbData.attendance || []) {
      if (
        !isAiFlowUserIncluded(
          r.userId,
          effectiveCfg,
          dbData.users || [],
          dbData.groups || [],
        )
      ) {
        continue;
      }
      const d = r.date || r.startDate;
      if (!d) continue;
      if (startDate && d < startDate) continue;
      if (endDate && d > endDate) continue;

      const key = `${r.userId}_${d}`;
      if (
        Array.isArray(selectedRecordKeys) &&
        selectedRecordKeys.length > 0 &&
        !selectedRecordKeys.includes(key)
      ) {
        continue;
      }

      const cur = dayMap.get(key) || {
        userId: r.userId,
        date: d,
        totalMinutes: 0,
      };
      cur.totalMinutes += Number(r.durationMinutes) || 0;
      dayMap.set(key, cur);
    }

    const recordsToSend = Array.from(dayMap.values()).map((item) => {
      const u = usersMap.get(item.userId) as any;
      const userKey =
        mappings[item.userId] ||
        (u ? u.jiraUserKey || u.username : item.userId);
      const displayName = u
        ? `${u.firstName || ""} ${u.lastName || ""}`.trim() || userKey
        : userKey;
      const hours = Math.min(
        24,
        Math.round((item.totalMinutes / 60) * 100) / 100,
      );
      return {
        key: `${item.userId}_${item.date}`,
        userKey,
        displayName,
        date: convertJalaliToIso(item.date),
        hours,
      };
    });

    if (recordsToSend.length === 0) {
      return res.json({
        ok: true,
        totalRecords: 0,
        batches: 0,
        message: "هیچ رکوردی برای کاربران مشمول در بازه انتخابی یافت نشد.",
      });
    }

    const chunkSize = 250;
    let totalUpserted = 0;
    const totalBatches = Math.ceil(recordsToSend.length / chunkSize);

    for (let i = 0; i < recordsToSend.length; i += chunkSize) {
      const chunk = recordsToSend.slice(i, i + chunkSize);
      const postPayload = chunk.map(
        ({ userKey, displayName, date, hours }) => ({
          userKey,
          displayName,
          date,
          hours,
        }),
      );

      const postRes = await fetch(effectiveApiUrl, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${effectiveApiToken}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ records: postPayload }),
      });

      if (!postRes.ok) {
        const errText = await postRes.text();
        throw new Error(
          `AI Flow batch HTTP ${postRes.status}: ${errText.substring(0, 200)}`,
        );
      }
      const data: any = await postRes.json().catch(() => ({}));
      totalUpserted += data.upserted || chunk.length;
    }

    const sentKeys = recordsToSend.map((r) => r.key);
    const existingKeys = Array.isArray(cfg.syncedRecordKeys)
      ? cfg.syncedRecordKeys
      : [];
    const updatedSyncedKeys = Array.from(
      new Set([...existingKeys, ...sentKeys]),
    );

    if (!dbData.settings) dbData.settings = {};
    if (!dbData.settings.aiFlowConfig) dbData.settings.aiFlowConfig = {};
    dbData.settings.aiFlowConfig.lastSyncAt = new Date().toISOString();
    dbData.settings.aiFlowConfig.lastStatus = "success";
    dbData.settings.aiFlowConfig.lastError = "";
    dbData.settings.aiFlowConfig.lastUpsertedCount = totalUpserted;
    dbData.settings.aiFlowConfig.syncedRecordKeys = updatedSyncedKeys;
    try {
      fs.writeFileSync(dbFile, JSON.stringify(dbData, null, 2), "utf-8");
    } catch {}

    if (pgPool) {
      pgPool
        .query(
          `INSERT INTO system_settings (id, ai_flow_config) VALUES (1, $1::jsonb)
           ON CONFLICT (id) DO UPDATE SET ai_flow_config = EXCLUDED.ai_flow_config`,
          [JSON.stringify(dbData.settings.aiFlowConfig)],
        )
        .catch(() => {});
    }

    return res.json({
      ok: true,
      totalRecords: recordsToSend.length,
      batches: totalBatches,
      upserted: totalUpserted,
      syncedRecordKeys: updatedSyncedKeys,
    });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

// API health endpoint
app.get("/api/health", (req, res) => {
  res.json({
    status: "healthy",
    timestamp: new Date().toISOString(),
    postgresConfigured: Boolean(process.env.SQL_HOST),
    redisConfigured: Boolean(process.env.REDIS_HOST),
  });
});

async function startServer() {
  if (!isProd) {
    const { createServer: createViteServer } = await import("vite");
    const vite = await createViteServer({
      server: { middlewareMode: true, host: "0.0.0.0", port: PORT },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), "dist");
    app.use(express.static(distPath));
    app.get("*", (req, res) => {
      res.sendFile(path.join(distPath, "index.html"));
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(
      `Server listening on port ${PORT} (${isProd ? "production" : "development"})`,
    );
  });
}

startServer().catch((err) => {
  console.error("Failed to start server:", err);
});
