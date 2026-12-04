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
        version: "4.0",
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
        console.error("Database connection failed", error);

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
  }
};