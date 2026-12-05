
export default {
  async fetch(request, env) {
    const url = new URL(request.url);

    const headers = {
      "Content-Type": "application/json",
      "Cache-Control": "no-store"
    };

    const respond = (data, status = 200) =>
      new Response(JSON.stringify(data, null, 2), {
        status,
        headers
      });

    if (request.method !== "GET") {
      return respond({ error: "Method not allowed" }, 405);
    }

    if (url.pathname === "/") {
      return respond({
        application: "FieldEdge Analytics",
        version: "4.1",
        sport: "NFL",
        api: "online"
      });
    }

    if (url.pathname === "/api/health") {
      try {
        const result = await env.DB
          .prepare("SELECT 1 AS connected")
          .first();

        return respond({
          application: "FieldEdge Analytics",
          database: "connected",
          status: "healthy",
          verified: result.connected === 1,
          timestamp: new Date().toISOString()
        });
      } catch (error) {
        console.error(error);

        return respond({
          status: "error",
          database: "connection failed"
        }, 503);
      }
    }

    if (url.pathname === "/api/status") {
      try {
        const stats = await env.DB.prepare(`
          SELECT
            (SELECT COUNT(*) FROM teams) AS teams,
            (SELECT COUNT(*) FROM games) AS games,
            (SELECT COUNT(*) FROM players) AS players,
            (SELECT COUNT(*) FROM automation_agents) AS agents,
            (SELECT COUNT(*) FROM automation_logs) AS logs,
            (SELECT COUNT(*) FROM data_sources) AS sources,
            (SELECT COUNT(*) FROM predictions) AS predictions
        `).first();

        return respond({
          application: "FieldEdge Analytics",
          version: "4.1",
          status: "online",
          database: "connected",
          ...stats,
          timestamp: new Date().toISOString()
        });
      } catch (error) {
        console.error(error);

        return respond({
          status: "error",
          message: "Database query failed"
        }, 503);
      }
    }

    return respond({ error: "Route not found" }, 404);
  },

  async scheduled(controller, env, ctx) {
    const startedAt = new Date().toISOString();

    try {
      const result = await env.DB
        .prepare("SELECT 1 AS connected")
        .first();

      if (result?.connected !== 1) {
        throw new Error("Database health check failed");
      }

      await env.DB.prepare(`
        INSERT INTO automation_logs (
          agent_id,
          status,
          message,
          records_processed,
          started_at,
          finished_at
        )
        VALUES (?, ?, ?, ?, ?, ?)
      `).bind(
        "supervisor",
        "success",
        "Scheduled supervisor heartbeat: database verified",
        0,
        startedAt,
        new Date().toISOString()
      ).run();

      console.log("FieldEdge supervisor heartbeat successful");
await importNFLGames(env);
    } catch (error) {
      console.error("Scheduled execution failed", error);

      try {
        await env.DB.prepare(`
          INSERT INTO automation_logs (
            agent_id,
            status,
            message,
            records_processed,
            started_at,
            finished_at
          )
          VALUES (?, ?, ?, ?, ?, ?)
        `).bind(
          "supervisor",
          "error",
          "Scheduled health check failed",
          0,
          startedAt,
          new Date().toISOString()
        ).run();
      } catch (logError) {
        console.error("Unable to save error log", logError);
      }

      throw error;
    }
  }
};
async function importNFLGames(env) {
  const startedAt = new Date().toISOString();

  try {
    const source = await env.DB.prepare(`
      SELECT source_url, last_success_at
      FROM data_sources
      WHERE source_id = 3
    `).first();

    if (!source?.source_url) {
      throw new Error("NFL data source missing");
    }

    if (
      source.last_success_at &&
      Date.now() - Date.parse(source.last_success_at)
      < 3600000
    ) {
      return;
    }

    const response = await fetch(source.source_url);

    if (!response.ok) {
      throw new Error("NFL feed HTTP " + response.status);
    }

    const csv = await response.text();

    const columns = csv.split(/\r?\n/)[0].split(",");

    const required = [
      "game_id",
      "season",
      "week",
      "gameday",
      "gametime",
      "home_team",
      "away_team",
      "home_score",
      "away_score"
    ];

    if (!required.every(c => columns.includes(c))) {
      throw new Error("Unexpected NFL data format");
    }

    await env.DB.prepare(`
      INSERT INTO automation_logs
      (agent_id, status, message,
       records_processed, started_at, finished_at)
      VALUES (?, ?, ?, ?, ?, ?)
    `).bind(
      "data",
      "success",
      "NFL feed downloaded and schema verified",
      0,
      startedAt,
      new Date().toISOString()
    ).run();

  } catch (error) {
    await env.DB.prepare(`
      INSERT INTO automation_logs
      (agent_id, status, message,
       records_processed, started_at, finished_at)
      VALUES (?, ?, ?, ?, ?, ?)
    `).bind(
      "data",
      "error",
      String(error.message).slice(0, 500),
      0,
      startedAt,
      new Date().toISOString()
    ).run();

    throw error;
  }
}