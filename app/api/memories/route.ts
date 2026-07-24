import { getSiteEnv } from "../../platform-env";

const memoriesSchema = `
  CREATE TABLE IF NOT EXISTS trip_memories (
    id TEXT PRIMARY KEY,
    object_key TEXT NOT NULL,
    caption TEXT NOT NULL DEFAULT '',
    uploader TEXT NOT NULL,
    created_at TEXT NOT NULL
  )
`;
const likesSchema = `
  CREATE TABLE IF NOT EXISTS trip_memory_likes (
    memory_id TEXT NOT NULL,
    user_email TEXT NOT NULL,
    created_at TEXT NOT NULL,
    PRIMARY KEY (memory_id, user_email)
  )
`;
const ownersSchema = `
  CREATE TABLE IF NOT EXISTS trip_memory_owners (
    memory_id TEXT PRIMARY KEY,
    delete_token TEXT NOT NULL
  )
`;

type MemoryRow = {
  id: string;
  object_key: string;
  caption: string;
  uploader: string;
  created_at: string;
  delete_token: string | null;
};

function clean(value: unknown, max: number) {
  return typeof value === "string"
    ? value.trim().replace(/\s+/g, " ").slice(0, max)
    : "";
}

function isTeamLeader(pin: string) {
  const configuredPin = getSiteEnv().TEAM_LEADER_PIN || "";
  return Boolean(configuredPin && pin && pin === configuredPin);
}

async function ready() {
  const { DB } = getSiteEnv();
  await DB.batch([
    DB.prepare(memoriesSchema),
    DB.prepare(likesSchema),
    DB.prepare(ownersSchema),
  ]);
  return DB;
}

export async function GET(request: Request) {
  const DB = await ready();
  const deviceToken = clean(request.headers.get("x-device-token"), 100);
  const teamLeaderMode = isTeamLeader(
    clean(request.headers.get("x-team-leader-pin"), 20),
  );

  const { results } = await DB.prepare(`
    SELECT
      m.id,
      m.object_key,
      m.caption,
      m.uploader,
      m.created_at,
      o.delete_token
    FROM trip_memories m
    LEFT JOIN trip_memory_owners o ON o.memory_id = m.id
    ORDER BY m.created_at DESC
  `).all<MemoryRow>();
  const { results: likeRows } = await DB.prepare(
    "SELECT memory_id, COUNT(*) AS total FROM trip_memory_likes GROUP BY memory_id",
  ).all<{ memory_id: string; total: number }>();
  const { results: deviceLikes } = deviceToken
    ? await DB.prepare(
        "SELECT memory_id FROM trip_memory_likes WHERE user_email = ?",
      ).bind(deviceToken).all<{ memory_id: string }>()
    : { results: [] as { memory_id: string }[] };

  const counts = new Map(
    likeRows.map((row) => [row.memory_id, Number(row.total)]),
  );
  const liked = new Set(deviceLikes.map((row) => row.memory_id));

  return Response.json({
    teamLeaderMode,
    memories: results.map(({ delete_token, ...memory }) => ({
      id: memory.id,
      url: `/api/images/${memory.object_key
        .split("/")
        .map(encodeURIComponent)
        .join("/")}`,
      caption: memory.caption,
      uploader: memory.uploader,
      createdAt: memory.created_at,
      likes: counts.get(memory.id) || 0,
      liked: liked.has(memory.id),
      canDelete:
        teamLeaderMode ||
        Boolean(deviceToken && delete_token && deviceToken === delete_token),
    })),
  });
}

export async function POST(request: Request) {
  const form = await request.formData();
  const file = form.get("file");
  const uploader = clean(form.get("uploader"), 60);
  const deleteToken = clean(form.get("deleteToken"), 100);

  if (!(file instanceof File)) {
    return new Response("Photo required", { status: 400 });
  }
  if (!uploader || !deleteToken) {
    return new Response("Choose your name before uploading.", { status: 400 });
  }
  if (!file.type.startsWith("image/") || file.size > 20_000_000) {
    return new Response("Please use an image under 20MB.", { status: 400 });
  }

  const { BUCKET } = getSiteEnv();
  const DB = await ready();
  const id = crypto.randomUUID();
  const extension = (file.name.split(".").pop() || "jpg")
    .replace(/[^a-z0-9]/gi, "")
    .toLowerCase();
  const objectKey = `memories/${id}.${extension || "jpg"}`;

  await BUCKET.put(objectKey, await file.arrayBuffer(), {
    httpMetadata: { contentType: file.type },
  });
  await DB.batch([
    DB.prepare(
      "INSERT INTO trip_memories (id, object_key, caption, uploader, created_at) VALUES (?, ?, '', ?, ?)",
    ).bind(id, objectKey, uploader, new Date().toISOString()),
    DB.prepare(
      "INSERT INTO trip_memory_owners (memory_id, delete_token) VALUES (?, ?)",
    ).bind(id, deleteToken),
  ]);

  return Response.json({ ok: true });
}

export async function DELETE(request: Request) {
  const body = (await request.json().catch(() => null)) as Record<
    string,
    unknown
  > | null;
  const id = clean(body?.id, 100);
  const deviceToken = clean(body?.deviceToken, 100);
  const teamLeaderPin = clean(body?.teamLeaderPin, 20);

  if (!id || (!deviceToken && !teamLeaderPin)) {
    return new Response("Photo id and deletion permission are required.", {
      status: 400,
    });
  }

  const { BUCKET } = getSiteEnv();
  const DB = await ready();
  const memory = await DB.prepare(`
    SELECT m.object_key, o.delete_token
    FROM trip_memories m
    LEFT JOIN trip_memory_owners o ON o.memory_id = m.id
    WHERE m.id = ?
  `).bind(id).first<{ object_key: string; delete_token: string | null }>();

  if (!memory) return new Response("Photo not found", { status: 404 });
  if (
    !isTeamLeader(teamLeaderPin) &&
    (!deviceToken ||
      !memory.delete_token ||
      deviceToken !== memory.delete_token)
  ) {
    return new Response(
      "Use the device that uploaded this photo or activate Team Leader Mode.",
      { status: 403 },
    );
  }

  await DB.batch([
    DB.prepare("DELETE FROM trip_memories WHERE id = ?").bind(id),
    DB.prepare("DELETE FROM trip_memory_likes WHERE memory_id = ?").bind(id),
    DB.prepare("DELETE FROM trip_memory_owners WHERE memory_id = ?").bind(id),
  ]);
  try {
    await BUCKET.delete(memory.object_key);
  } catch {
    // The gallery entry is already removed; asset cleanup can be retried.
  }

  return Response.json({ ok: true });
}

export async function PUT(request: Request) {
  const body = (await request.json().catch(() => null)) as Record<
    string,
    unknown
  > | null;
  const id = clean(body?.id, 100);
  const deviceToken = clean(body?.deviceToken, 100);
  if (!id || !deviceToken) {
    return new Response("Photo id and device token are required.", {
      status: 400,
    });
  }

  const DB = await ready();
  const memory = await DB.prepare(
    "SELECT id FROM trip_memories WHERE id = ?",
  ).bind(id).first();
  if (!memory) return new Response("Photo not found", { status: 404 });

  const existing = await DB.prepare(
    "SELECT memory_id FROM trip_memory_likes WHERE memory_id = ? AND user_email = ?",
  ).bind(id, deviceToken).first();
  if (existing) {
    await DB.prepare(
      "DELETE FROM trip_memory_likes WHERE memory_id = ? AND user_email = ?",
    ).bind(id, deviceToken).run();
  } else {
    await DB.prepare(
      "INSERT INTO trip_memory_likes (memory_id, user_email, created_at) VALUES (?, ?, ?)",
    ).bind(id, deviceToken, new Date().toISOString()).run();
  }

  const count = await DB.prepare(
    "SELECT COUNT(*) AS total FROM trip_memory_likes WHERE memory_id = ?",
  ).bind(id).first<{ total: number }>();
  return Response.json({
    id,
    likes: Number(count?.total || 0),
    liked: !existing,
  });
}
