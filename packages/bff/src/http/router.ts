// Minimal method + path router over node:http: patterns like /api/workspaces/:ws/model.
export type HttpRequest = {
  params: Record<string, string>;
  query: URLSearchParams;
  body: unknown;
  /**
   * Who is calling. With token auth this is the token's actor (`authenticated: true`); without it,
   * the self-declared actor from the body or the X-Archi-Actor header, if any.
   */
  caller: { actor?: string; authenticated: boolean };
};

export type HttpResponse = { status?: number; body: unknown };

export type Handler = (req: HttpRequest) => HttpResponse | Promise<HttpResponse>;

export type Method = "GET" | "POST";

/** Permission a route needs (governance/access.ts); a function when it depends on the body. */
export type RoutePermission = string | ((req: HttpRequest) => string);

export type Route = {
  method: Method;
  path: string;
  handler: Handler;
  permission?: RoutePermission;
  /** The body has an `actor` field; with token auth it is filled from the token. */
  takesActor?: boolean;
};

type Compiled = Route & { pattern: RegExp; keys: string[] };

export type Match =
  | { kind: "found"; handler: Handler; params: Record<string, string>; permission?: RoutePermission; takesActor?: boolean }
  | { kind: "method-not-allowed"; allowed: Method[] }
  | { kind: "not-found" };

export class Router {
  private readonly routes: Compiled[] = [];

  add(routes: Route[]): this {
    for (const route of routes) {
      const keys: string[] = [];
      const source = route.path
        .split("/")
        .map((part) => {
          if (!part.startsWith(":")) return part.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
          keys.push(part.slice(1));
          return "([^/]+)";
        })
        .join("/");
      this.routes.push({ ...route, pattern: new RegExp(`^${source}/?$`), keys });
    }
    return this;
  }

  match(method: string, pathname: string): Match {
    const allowed: Method[] = [];
    for (const route of this.routes) {
      const m = route.pattern.exec(pathname);
      if (!m) continue;
      if (route.method !== method) {
        allowed.push(route.method);
        continue;
      }
      const params: Record<string, string> = {};
      route.keys.forEach((key, i) => (params[key] = decodeURIComponent(m[i + 1]!)));
      return { kind: "found", handler: route.handler, params, permission: route.permission, takesActor: route.takesActor };
    }
    return allowed.length ? { kind: "method-not-allowed", allowed } : { kind: "not-found" };
  }
}
