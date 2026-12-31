// Guards for the development pages, which read and write files of the project.
export const LOCAL = process.env.NODE_ENV === "development";
export const missing = () => new Response("Not found", { status: 404 });
export const refuse = (error: string, status = 400) => Response.json({ error }, { status });

/** Whether a change was asked for by this app's own pages. Other sites must not be able to trigger one. */
export function fromHere(request: Request): boolean {
  // Next may use an internal hostname in request.url; the browser uses the Host header.
  const origin = `${new URL(request.url).protocol}//${request.headers.get("host")}`;
  return request.headers.get("origin") === origin && !!request.headers.get("content-type")?.startsWith("application/json");
}
