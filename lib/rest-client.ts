import { HttpClient, HttpHeaders, HttpParams } from '@angular/common/http';
import { inject } from '@angular/core';
import { Observable } from 'rxjs';

type Kind = 'path' | 'query' | 'header' | 'body';
type Param = { kind: Kind; key: string; index: number };

/** Decorated parameters, by prototype and method name. */
const params = new WeakMap<object, Map<PropertyKey, Param[]>>();

/**
 * Base class of a REST client. Responses are parsed as JSON; use `http` directly for anything else.
 * Auth, retries and logging belong in Angular's HTTP interceptors.
 */
export abstract class RestClient {
  protected readonly http = inject(HttpClient);

  /** Set by `@BaseUrl`. When the URL comes from injected configuration, override this and leave out the decorator. */
  protected getBaseUrl(): string {
    return '';
  }
}

/** Body of every decorated method. It only runs, and throws, when the method has no `@GET`, `@POST` and so on. */
export function request<T>(): Observable<T> {
  throw new Error('Add @GET, @POST, @PUT, @PATCH or @DELETE to this method');
}

export function BaseUrl(url: string) {
  return (target: { prototype: object }): void => {
    Object.defineProperty(target.prototype, 'getBaseUrl', { configurable: true, value: () => url });
  };
}

function param(kind: Kind, key: string) {
  return (target: object, method: string | symbol | undefined, index: number): void => {
    const methods = params.get(target) ?? new Map<PropertyKey, Param[]>();
    methods.set(method!, [...(methods.get(method!) ?? []), { kind, key, index }]);
    params.set(target, methods);
  };
}

/** Fills `{key}` in the URL with one encoded path segment. */
export const Path = (key: string) => param('path', key);
/** Adds a query value. `null` and `undefined` are left out, and an array repeats the key. */
export const Query = (key: string) => param('query', key);
/** Sets a request header. `null` and `undefined` are left out. */
export const Header = (key: string) => param('header', key);
/** Sends the value as the request body: an object as JSON, text, `FormData` and `Blob` as they are. */
export const Body = param('body', '');

function queryText(value: unknown): string {
  if (value instanceof Date) return value.toISOString();
  return typeof value === 'object' ? JSON.stringify(value) : String(value);
}

function verb(method: string) {
  return (url: string, options: { headers?: Record<string, string> } = {}) =>
    (target: object, name: string | symbol, descriptor: PropertyDescriptor): void => {
      // TypeScript runs parameter decorators from right to left.
      const defs = (params.get(target)?.get(name) ?? []).sort((a, b) => a.index - b.index);

      descriptor.value = function (
        this: { http: HttpClient; getBaseUrl(): string },
        ...args: unknown[]
      ): Observable<unknown> {
        let path = url;
        let query = new HttpParams();
        let headers = new HttpHeaders(options.headers);
        let body: unknown = null;

        for (const { kind, key, index } of defs) {
          const value = args[index];
          if (kind === 'body') {
            body = value;
          } else if (kind === 'path') {
            // Encoding does not change "." and "..", and they would lead to another endpoint.
            if (value == null || ['', '.', '..'].includes(String(value))) {
              throw new Error(`${String(name)}: invalid path value for "${key}"`);
            }
            if (!path.includes(`{${key}}`)) throw new Error(`${String(name)}: no {${key}} in "${url}"`);
            path = path.replaceAll(`{${key}}`, encodeURIComponent(String(value)));
          } else if (kind === 'header') {
            if (value != null) headers = headers.set(key, String(value));
          } else {
            for (const item of [value].flat()) {
              if (item != null) query = query.append(key, queryText(item));
            }
          }
        }
        if (/[{}]/.test(path)) {
          throw new Error(`${String(name)}: "${path}" has a placeholder without a matching @Path`);
        }

        const base = this.getBaseUrl();
        const fullUrl =
          base && path ? `${base.replace(/\/+$/, '')}/${path.replace(/^\/+/, '')}` : base || path;
        return this.http.request(method, fullUrl, { body, headers, params: query });
      };
    };
}
export const GET = verb('GET');
export const POST = verb('POST');
export const PUT = verb('PUT');
export const PATCH = verb('PATCH');
export const DELETE = verb('DELETE');
