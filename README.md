# angular2-rest

Typed REST clients for Angular 21 and 22, written with decorators on top of `HttpClient`.

```ts
import { Injectable } from '@angular/core';
import { BaseUrl, Body, DELETE, GET, Path, POST, PUT, Query, request, RestClient } from 'angular2-rest';
import { Observable } from 'rxjs';

@Injectable({ providedIn: 'root' })
@BaseUrl('/api')
export class TodoClient extends RestClient {
  @GET('todo') list(@Query('sort') sort?: string): Observable<Todo[]> { return request(); }
  @GET('todo/{id}') byId(@Path('id') id: number): Observable<Todo> { return request(); }
  @POST('todo') create(@Body todo: Todo): Observable<Todo> { return request(); }
  @PUT('todo/{id}') update(@Path('id') id: number, @Body todo: Todo): Observable<Todo> { return request(); }
  @DELETE('todo/{id}') remove(@Path('id') id: number): Observable<void> { return request(); }
}
```

```ts
private readonly todos = inject(TodoClient);

this.todos.byId(1).subscribe((todo) => console.log(todo));
```

Nothing is sent until you subscribe, and each subscription sends a request, as with `HttpClient`. To share one response, add `.pipe(shareReplay(1))` and keep the returned observable.

## Do you need it?

- For a few calls, use [`HttpClient`](https://angular.dev/guide/http) directly. To load data into a signal, use [`httpResource`](https://angular.dev/guide/http/http-resource).
- If your backend has an OpenAPI file, generate the client, for example with [ng-openapi-gen](https://github.com/cyclosproject/ng-openapi-gen).
- This library is for hand-written clients with many endpoints.

## Install

```sh
npm install angular2-rest@next
```

1.0.0 is a release candidate, so it needs the `next` tag. Without the tag you get the old 0.1.0, which does not work.

You need Angular 21.2.19 or later.

`experimentalDecorators` has to be on in `tsconfig.json`. New Angular projects have it on.

## Decorators

| Decorator | What it does |
| --- | --- |
| `@BaseUrl('/api')` | Prefix for all URLs of the class |
| `@GET(url)`, `@POST`, `@PUT`, `@PATCH`, `@DELETE` | Send the request. The optional second argument sets fixed headers: `@GET('todo', { headers: { 'X-Version': '2' } })` |
| `@Path('id')` | Fills `{id}` with one encoded path segment. Throws for an empty value, `.` and `..`. It throws when you call the method, so `catchError` does not see it |
| `@Query('sort')` | Adds a query value. `undefined` and `null` are left out; `0`, `false` and `''` are sent. An array repeats the key, a `Date` becomes ISO 8601, and other objects become JSON |
| `@Header('X-Trace')` | Sets a header. `undefined` and `null` are left out |
| `@Body` | Sends the value as `HttpClient` does: objects as JSON; text, `FormData` and `Blob` unchanged |

`return request();` is a placeholder that keeps TypeScript happy. The decorator replaces the method, so code you write there never runs, and default parameter values have no effect.

## Limits

Responses are parsed as JSON, and you get the body only. For text, files, status codes, response headers or `HEAD`, use the inherited `http`:

```ts
exists(id: number) {
  return this.http.head(`/api/todo/${id}`, { observe: 'response' });
}
```

## Base URL from configuration

Override `getBaseUrl()` and leave out `@BaseUrl`:

```ts
@Injectable({ providedIn: 'root' })
export class TodoClient extends RestClient {
  private readonly config = inject(APP_CONFIG);
  protected override getBaseUrl() { return this.config.apiUrl; }
}
```

## Authentication

Use an Angular [interceptor](https://angular.dev/guide/http/interceptors). It sees every request of the app, so check the address before you add a token, and skip the sign-in request. This example fits `@BaseUrl('/api')`; if your base URL is a full address, compare with that:

```ts
export const auth: HttpInterceptorFn = (req, next) => {
  if (!req.url.startsWith('/api/') || req.url === '/api/login') return next(req);
  return next(req.clone({ setHeaders: { Authorization: `Bearer ${inject(Session).token()}` } }));
};

// in app.config.ts
providers: [provideHttpClient(withInterceptors([auth]))]
```

Interceptors can be asynchronous, for example to refresh a token first.

## Errors, timeouts and mapping

Use RxJS operators on the returned observable:

```ts
this.todos.byId(1).pipe(
  timeout(5000),
  map((todo) => todo.title),
  catchError(() => of('Not available')),
);
```

## Testing

```ts
TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
TestBed.inject(TodoClient).byId(1).subscribe();
TestBed.inject(HttpTestingController).expectOne('/api/todo/1').flush({ id: 1 });
```

## Coming from 0.1.0 or a copy of the source

Version 1.0.0 is a rewrite. Do not use 0.1.0 from npm: after the first call, it requests the same record again, whatever ID you pass, also for `PUT` and `DELETE`.

| Before | Now |
| --- | --- |
| Constructor with `super(http)` | Not needed |
| `RESTClient` | `RestClient` |
| `return null;` | `return request();` |
| `@DefaultHeaders`, `requestInterceptor` | An interceptor that checks the address |
| `responseInterceptor` | An interceptor, or `.pipe()` where you call the method |
| `@Headers({…})` | `@GET('todo', { headers: {…} })` |
| `@Produces(MediaType.JSON)` | Remove it |
| `Observable<Response>` | `Observable<Todo>`, the parsed body |
| `@HEAD` | `this.http.head(…)` |
| Base URL and path joined as they are | Joined with exactly one slash |
| `@Query` with an array or a `Date` was sent as JSON | An array repeats the key, a `Date` is sent as ISO 8601 |
| `@Query` with `0`, `false` or `''` was dropped | It is sent |
| `@Body` with text was sent in JSON quotes | The text is sent as it is |
| Path values with several segments, or already encoded | One value is one encoded segment |

## Support

Security fixes, and a check with each new major version of Angular. This ends when Angular or TypeScript drops `experimentalDecorators`, because the standard decorators cannot be used on parameters.

## License

MIT
