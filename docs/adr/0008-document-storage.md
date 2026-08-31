# 0008 — Presigned object storage, and document access as its own rule

Status: Accepted · 2026-08-29

## Context

FR-02 attaches images and supporting documents to a listing; FR-03 has an
administrator review the ownership document before the listing goes live. Those
documents are the evidence a property is what it claims to be, and they contain
the owner's personal information.

Two questions had to be settled: how bytes move, and who may see them.

## Decision

**Bytes never pass through the API.** The client asks for a short-lived
presigned URL, PUTs the file straight to the bucket, then calls back to register
it. Downloads are the same in reverse. The API handles metadata only.

**The bucket is the authority on what was uploaded.** On registration the API
issues a `HeadObject` and takes the size and content type from the bucket, not
from the request body. A client that uploads directly can otherwise claim
anything about what it uploaded. A file that is too large or of the wrong type
is deleted, not merely rejected.

**Object keys are server-generated.** A client-supplied key is a path-traversal
and overwrite vector. The original filename lives in the database, where it
belongs. Registration additionally requires the key to sit under the property's
own prefix, so a key issued for one listing cannot be registered against
another.

**A listing has a public side and a private side, and they are separate rules.**
Only the owner, an administrator, and a broker holding a live mandate may see
the private side: the supporting documents _and the status history_. Everyone
else gets 404 on the document routes, and empty arrays on the listing detail.

The history belongs on the private side because it carries the administrator's
rejection remarks — "page 2 of the sale deed is illegible" is correspondence
between the administrator and the owner — and because the fact that a listing
was rejected before being approved is not a buyer's business.

One S3-compatible client throughout: MinIO in development, Cloudflare R2 or
Supabase Storage in production. No dev-only fake driver, so the code path that
runs locally is the code path that runs in production.

## Consequences

- Large uploads never occupy the Node event loop, and an ownership document is
  never cached by a proxy sitting in front of the API.
- **This rule was got wrong first.** The initial implementation checked document
  access by asking whether the caller could read the _listing_ — so any client
  could fetch a signed URL for a verified listing's ownership deed. A verified
  listing is public; the deed behind it never is. The two questions look alike
  and are not, which is why this ADR exists and why the check now has its own
  method rather than reusing `findOne`.
- Presigned PUT cannot enforce a size limit at upload time (only POST policies
  can). The `HeadObject` check closes that gap after the fact; a client can
  still waste bucket space with an oversized upload that is then deleted.
- Signed URLs live for five minutes by default (`S3_URL_TTL_SECONDS`, capped at
  an hour by the environment schema). A leaked link expires quickly.
- `S3_AUTO_CREATE_BUCKET` is convenient locally and refused in production, where
  a bucket should be provisioned deliberately with its own lifecycle policy.
