export async function GET() {
  return Response.json({
    status: "ok",
    service: "pixworks",
    timestamp: new Date().toISOString(),
  });
}
