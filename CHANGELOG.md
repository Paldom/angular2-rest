# Changelog

## 1.0.0

A rewrite for Angular 21 and 22, built on `HttpClient`. The README has a migration table.

- The package can be imported again (#25), and its types are bundled (#9, #14).
- Every call uses its own path values. In 0.1.0, later calls repeated the first URL.
- Path values are encoded. Empty values, `.` and `..` are refused.
- The query values `0`, `false` and `''` are sent. Arrays repeat the key, and dates are sent as ISO 8601 without quotes.
- Bodies can be text, `FormData` or `Blob` (#16).
- `@PATCH` is new, as proposed by steven166 in #26.
- Removed: `requestInterceptor`, `responseInterceptor`, `@DefaultHeaders` and `@Headers`, and `@Produces` and `@HEAD`, which were never on npm. Angular's interceptors and `HttpClient` replace them (#6).
