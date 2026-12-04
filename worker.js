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
return respond({ error: "Route not found" }, 404);
    return respond({ error: "Route not found" }, 404);
  }
};