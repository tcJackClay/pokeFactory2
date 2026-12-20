// Zero-dependency Fetch- and Fastify-inject-compatible in-process HTTP router (browser + Node)

export interface RouteGeneric {
  Params?: Record<string, string>;
  Querystring?: Record<string, string | undefined>;
  Body?: unknown;
}

export interface LocalRequest<T extends RouteGeneric = RouteGeneric> {
  method: string;
  url: string;
  params: T['Params'] extends Record<string, string> ? T['Params'] : Record<string, string>;
  query: T['Querystring'] extends Record<string, string | undefined>
    ? T['Querystring']
    : Record<string, string | undefined>;
  body: T['Body'] extends undefined ? Record<string, unknown> : T['Body'];
  headers: Record<string, string | undefined>;
}

export interface LocalReply {
  code(statusCode: number): LocalReply;
  header(name: string, value: string): LocalReply;
  send(payload?: unknown): unknown;
}

export interface LocalInjectRequest {
  method?: string;
  url: string;
  payload?: unknown;
  headers?: Record<string, string | undefined>;
}

export interface LocalInjectResponse {
  statusCode: number;
  headers: Record<string, string>;
  body: string;
  json<T = Record<string, unknown>>(): T;
}

type RouteHandler = (req: LocalRequest<any>, reply: LocalReply) => unknown | Promise<unknown>;
type PreHandlerHook = (req: LocalRequest<any>, reply: LocalReply) => unknown | Promise<unknown>;

interface CompiledRoute {
  method: 'GET' | 'POST';
  pattern: string;
  segments: string[];
  staticScore: number;
  handler: RouteHandler;
}

class LocalReplyImpl implements LocalReply {
  statusCode = 200;
  readonly headers: Record<string, string> = {};
  sent = false;
  payload: unknown = undefined;

  code(statusCode: number): LocalReply {
    this.statusCode = statusCode;
    return this;
  }

  header(name: string, value: string): LocalReply {
    this.headers[name.toLowerCase()] = value;
    return this;
  }

  send(payload?: unknown): unknown {
    this.sent = true;
    this.payload = payload;
    return this;
  }
}

function splitPath(pathname: string): string[] {
  const cleaned = pathname.replace(/\/+$/, '') || '/';
  if (cleaned === '/') return [];
  return cleaned.slice(1).split('/');
}

function normalizeHeaders(raw?: Record<string, string | undefined> | Headers): Record<string, string | undefined> {
  const out: Record<string, string | undefined> = {};
  if (!raw) return out;
  if (typeof Headers !== 'undefined' && raw instanceof Headers) {
    raw.forEach((v, k) => {
      out[k.toLowerCase()] = v;
    });
    return out;
  }
  for (const [k, v] of Object.entries(raw)) {
    if (v !== undefined) out[k.toLowerCase()] = String(v);
  }
  return out;
}

export class LocalApp {
  private routes: CompiledRoute[] = [];
  private preHandlers: PreHandlerHook[] = [];

  addHook(name: 'preHandler', hook: PreHandlerHook): void {
    if (name === 'preHandler') {
      this.preHandlers.push(hook);
    }
  }

  get<T extends RouteGeneric = RouteGeneric>(
    pattern: string,
    handler: (req: LocalRequest<T>, reply: LocalReply) => unknown | Promise<unknown>
  ): void {
    this.registerRoute('GET', pattern, handler as RouteHandler);
  }

  post<T extends RouteGeneric = RouteGeneric>(
    pattern: string,
    handler: (req: LocalRequest<T>, reply: LocalReply) => unknown | Promise<unknown>
  ): void {
    this.registerRoute('POST', pattern, handler as RouteHandler);
  }

  private registerRoute(method: 'GET' | 'POST', pattern: string, handler: RouteHandler): void {
    const segments = splitPath(pattern);
    // Higher staticScore wins when both static and :param routes could match (e.g. /profile/import vs /profile/:id)
    let staticScore = 0;
    for (let i = 0; i < segments.length; i++) {
      if (!segments[i].startsWith(':')) {
        staticScore += 1 << Math.min(20, segments.length - i);
      }
    }
    this.routes.push({ method, pattern, segments, staticScore, handler });
  }

  private matchRoute(
    method: 'GET' | 'POST',
    pathname: string
  ): { route: CompiledRoute; params: Record<string, string> } | null {
    const reqSegs = splitPath(pathname);
    let best: { route: CompiledRoute; params: Record<string, string> } | null = null;
    for (const route of this.routes) {
      if (route.method !== method || route.segments.length !== reqSegs.length) continue;
      const params: Record<string, string> = {};
      let matched = true;
      for (let i = 0; i < reqSegs.length; i++) {
        const pat = route.segments[i];
        const seg = reqSegs[i];
        if (pat.startsWith(':')) {
          try {
            params[pat.slice(1)] = decodeURIComponent(seg);
          } catch {
            params[pat.slice(1)] = seg;
          }
        } else if (pat !== seg) {
          matched = false;
          break;
        }
      }
      if (!matched) continue;
      if (!best || route.staticScore > best.route.staticScore) {
        best = { route, params };
      }
    }
    return best;
  }

  async inject(optsOrUrl: string | LocalInjectRequest): Promise<LocalInjectResponse> {
    const opts: LocalInjectRequest = typeof optsOrUrl === 'string' ? { url: optsOrUrl } : optsOrUrl;
    const method = (opts.method ?? 'GET').toUpperCase() as 'GET' | 'POST';
    const rawUrl = opts.url || '/';
    const qIdx = rawUrl.indexOf('?');
    const pathname = qIdx >= 0 ? rawUrl.slice(0, qIdx) : rawUrl;
    const queryStr = qIdx >= 0 ? rawUrl.slice(qIdx + 1) : '';
    const query: Record<string, string | undefined> = {};
    if (queryStr) {
      const sp = new URLSearchParams(queryStr);
      sp.forEach((v, k) => {
        query[k] = v;
      });
    }

    const headers = normalizeHeaders(opts.headers);
    let body: unknown = opts.payload;
    if (typeof body === 'string') {
      const trimmed = body.trim();
      if (trimmed.length === 0) {
        body = undefined;
      } else {
        try {
          body = JSON.parse(trimmed);
        } catch {
          return this.finalize(400, { 'content-type': 'application/json; charset=utf-8' }, { error: 'Invalid JSON body' });
        }
      }
    } else if (body !== undefined) {
      // Match HTTP/JSON wire semantics (strips keys with undefined values, normalizes Date/etc.)
      body = JSON.parse(JSON.stringify(body));
    }

    const match = this.matchRoute(method, pathname);
    if (!match) {
      return this.finalize(404, { 'content-type': 'application/json; charset=utf-8' }, { error: `Route ${method} ${pathname} not found` });
    }

    const req: LocalRequest = {
      method,
      url: rawUrl,
      params: match.params,
      query,
      body: body as Record<string, unknown>,
      headers,
    };
    const reply = new LocalReplyImpl();

    try {
      for (const hook of this.preHandlers) {
        await hook(req, reply);
        if (reply.sent) {
          return this.finalize(reply.statusCode, reply.headers, reply.payload);
        }
      }
      const returned = await match.route.handler(req, reply);
      if (reply.sent) {
        return this.finalize(reply.statusCode, reply.headers, reply.payload);
      }
      return this.finalize(reply.statusCode, reply.headers, returned);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Internal local engine error';
      return this.finalize(500, { 'content-type': 'application/json; charset=utf-8' }, { error: msg });
    }
  }

  private finalize(statusCode: number, headers: Record<string, string>, payload: unknown): LocalInjectResponse {
    const outHeaders: Record<string, string> = { ...headers };
    let body = '';
    if (statusCode !== 204 && statusCode !== 304 && payload !== undefined) {
      if (!outHeaders['content-type']) {
        outHeaders['content-type'] = 'application/json; charset=utf-8';
      }
      body = typeof payload === 'string' ? payload : JSON.stringify(payload);
    }
    return {
      statusCode,
      headers: outHeaders,
      body,
      json<T = Record<string, unknown>>() {
        return (body ? JSON.parse(body) : {}) as T;
      },
    };
  }

  async handleFetch(url: string, init?: RequestInit): Promise<Response> {
    const headers = normalizeHeaders(init?.headers instanceof Headers ? init.headers : (init?.headers as Record<string, string> | undefined));
    let payload: unknown = undefined;
    if (init?.body !== undefined && init.body !== null) {
      if (typeof init.body === 'string') {
        payload = init.body;
      } else if (init.body instanceof URLSearchParams) {
        payload = init.body.toString();
      } else {
        payload = init.body;
      }
    }
    const res = await this.inject({
      method: init?.method ?? 'GET',
      url,
      payload,
      headers,
    });
    const resHeaders = new Headers(res.headers);
    if (res.statusCode === 204 || res.statusCode === 304) {
      return new Response(null, { status: res.statusCode, headers: resHeaders });
    }
    return new Response(res.body, { status: res.statusCode, headers: resHeaders });
  }

  async close(): Promise<void> {
    // no-op for in-process router
  }
}
