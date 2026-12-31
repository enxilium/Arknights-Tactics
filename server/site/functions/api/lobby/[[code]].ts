type Context = { request: Request; env: { MATCH: { fetch(request: Request): Promise<Response> } } };

/** Lobbies live on the match server, which has no address of its own. */
export const onRequest = ({ request, env }: Context): Promise<Response> => env.MATCH.fetch(request);
