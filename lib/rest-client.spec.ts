import { HttpInterceptorFn, provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { Injectable, inject, InjectionToken } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { from, Observable, switchMap } from 'rxjs';
import { BaseUrl, Body, DELETE, GET, Header, Path, POST, Query, request, RestClient } from 'angular2-rest';

interface Todo {
  id: number;
}

@Injectable({ providedIn: 'root' })
@BaseUrl('/api/')
class Todos extends RestClient {
  @GET('/todo/{id}') byId(@Path('id') _id: string | number): Observable<Todo> {
    return request();
  }
  @GET('todo') list(
    @Query('page') _p?: number,
    @Query('q') _q?: string,
    @Query('tag') _t?: string[],
  ): Observable<Todo[]> {
    return request();
  }
  @POST('todo') create(@Body _b: unknown, @Header('X-Trace') _t?: string): Observable<Todo> {
    return request();
  }
  @POST('login') login(@Body _b: unknown): Observable<unknown> {
    return request();
  }
  @GET('') root(): Observable<unknown> {
    return request();
  }
  @GET('todo/{id}') noPath(): Observable<unknown> {
    return request();
  }
  @GET('todo/{wrong}') typo(@Path('id') _id: number): Observable<unknown> {
    return request();
  }
  @DELETE('todo/{id}') remove(@Path('id') _id: number): Observable<void> {
    return request();
  }
}
@Injectable({ providedIn: 'root' })
@BaseUrl('/v2')
class SubTodos extends Todos {
  @GET('sub/{id}') byId2(@Path('id') _id: number): Observable<Todo> {
    return request();
  }
  @GET('own/{id}') override byId(
    @Path('id') _id: string | number,
    @Query('x') _x?: number,
  ): Observable<Todo> {
    return request();
  }
}
const API = new InjectionToken<string>('api', { factory: () => 'https://rt.example' });
@Injectable({ providedIn: 'root' })
class Runtime extends RestClient {
  private readonly url = inject(API);
  protected override getBaseUrl() {
    return this.url;
  }
  @GET('x') x(): Observable<unknown> {
    return request();
  }
}
const asyncAuth: HttpInterceptorFn = (req, next) =>
  from(Promise.resolve('t0k')).pipe(switchMap((t) => next(req.clone({ setHeaders: { Authorization: t } }))));

describe('RestClient', () => {
  let http: HttpTestingController;
  const setup = (...i: HttpInterceptorFn[]) => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(withInterceptors(i)), provideHttpClientTesting()],
    });
    http = TestBed.inject(HttpTestingController);
  };
  afterEach(() => http.verify());

  it('fills the path on every call, and encodes it', () => {
    setup();
    const t = TestBed.inject(Todos);
    t.byId(1).subscribe();
    http.expectOne('/api/todo/1');
    t.byId(2).subscribe();
    http.expectOne('/api/todo/2');
    t.byId('a/b?x=1').subscribe();
    http.expectOne('/api/todo/a%2Fb%3Fx%3D1');
  });
  it('keeps 0 and "" and drops undefined', () => {
    setup();
    TestBed.inject(Todos)
      .list(0, '', ['a', 'b&c', null as never])
      .subscribe();
    const r = http.expectOne((q) => q.url === '/api/todo');
    expect(r.request.params.toString()).toBe('page=0&q=&tag=a&tag=b%26c');
    TestBed.inject(Todos).list().subscribe();
    expect(http.expectOne('/api/todo').request.params.keys()).toEqual([]);
  });
  it('serialises JSON once and leaves text and FormData alone', () => {
    setup();
    const t = TestBed.inject(Todos);
    t.create({ a: 1 }, 'x').subscribe();
    let r = http.expectOne('/api/todo').request;
    expect(r.serializeBody()).toBe('{"a":1}');
    expect(r.headers.get('X-Trace')).toBe('x');
    t.create('hello').subscribe();
    expect(http.expectOne('/api/todo').request.serializeBody()).toBe('hello');
    const f = new FormData();
    t.create(f).subscribe();
    expect(http.expectOne('/api/todo').request.serializeBody()).toBe(f);
  });
  it('is typed and parsed, reports errors, and rejects a missing path value', () => {
    setup();
    const t = TestBed.inject(Todos);
    let got: Todo | undefined;
    let status = 0;
    t.byId(1).subscribe((v) => (got = v));
    http.expectOne('/api/todo/1').flush({ id: 1 });
    expect(got).toEqual({ id: 1 });
    t.remove(9).subscribe({ error: (e) => (status = e.status) });
    http.expectOne('/api/todo/9').flush('no', { status: 404, statusText: 'NF' });
    expect(status).toBe(404);
    expect(() => t.byId(undefined as never)).toThrow(/id/);
  });
  it('refuses values and templates that would call another endpoint', () => {
    setup();
    const t = TestBed.inject(Todos);
    for (const bad of ['..', '.', '']) expect(() => t.byId(bad)).toThrow(/id/);
    expect(() => t.typo(1)).toThrow(/no {id}/);
    expect(() => t.noPath()).toThrow(/without a matching @Path/);
  });
  it('adds no slash for an empty path', () => {
    setup();
    TestBed.inject(SubTodos).root().subscribe();
    http.expectOne('/v2');
  });
  it('keeps inherited and overridden methods apart', () => {
    setup();
    const sub = TestBed.inject(SubTodos);
    const base = TestBed.inject(Todos);
    sub.byId(1, 5).subscribe();
    http.expectOne('/v2/own/1?x=5');
    sub.byId2(2).subscribe();
    http.expectOne('/v2/sub/2');
    sub.remove(3).subscribe();
    http.expectOne('/v2/todo/3');
    base.byId(4).subscribe();
    http.expectOne('/api/todo/4');
  });
  it('adds the token to its own API only, and not to the sign-in request', () => {
    const auth: HttpInterceptorFn = (req, next) => {
      if (!req.url.startsWith('/api/') || req.url === '/api/login') return next(req);
      return next(req.clone({ setHeaders: { Authorization: 'Bearer t' } }));
    };
    setup(auth);
    const hasToken = (url: string) => http.expectOne(url).request.headers.has('Authorization');
    TestBed.inject(Todos).byId(1).subscribe();
    expect(hasToken('/api/todo/1')).toBe(true);
    TestBed.inject(Todos).login({ user: 'u' }).subscribe();
    expect(hasToken('/api/login')).toBe(false);
    TestBed.inject(Runtime).x().subscribe();
    expect(hasToken('https://rt.example/x')).toBe(false);
  });
  it('takes the base URL from DI at run time', () => {
    setup();
    TestBed.inject(Runtime).x().subscribe();
    http.expectOne('https://rt.example/x');
  });
  it('works with an async interceptor (issue 6)', async () => {
    setup(asyncAuth);
    TestBed.inject(Todos).byId(1).subscribe();
    await Promise.resolve();
    expect(http.expectOne('/api/todo/1').request.headers.get('Authorization')).toBe('t0k');
  });
});
