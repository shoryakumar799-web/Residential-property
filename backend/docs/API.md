# StayNest API reference

Base URL: `/api/v1` · JSON everywhere except file uploads (`multipart/form-data`) · all timestamps ISO-8601 UTC.
Money: property `price` is INR (serialised as a **string**, e.g. `"8500000.00"`); payment/plan amounts are integer **paise**.

## Conventions

**Success**
```json
{ "data": { ... } }
{ "data": [ ... ], "meta": { "page": 1, "limit": 20, "total": 57, "totalPages": 3 } }
```
Deletes return `204` with no body.

**Error**
```json
{ "error": { "code": "VALIDATION_ERROR", "message": "Request validation failed",
             "details": [ { "path": "pinCode", "message": "PIN code must be 6 digits" } ] } }
```
| Status | Codes |
|---|---|
| 400 | `VALIDATION_ERROR`, `BAD_REQUEST`, `INVALID_TOKEN`, `INVALID_SIGNATURE`, `AMOUNT_MISMATCH`, `UPLOAD_ERROR` |
| 401 | `UNAUTHORIZED`, `TOKEN_INVALID`, `TOKEN_REUSED`, `INVALID_CREDENTIALS`, `INVALID_OTP` |
| 403 | `FORBIDDEN`, `PHONE_NOT_VERIFIED`, `ADMIN_ACCESS_DISABLED`, `ACCOUNT_SUSPENDED` |
| 404 | `NOT_FOUND` |
| 409 | `CONFLICT`, `ACCOUNT_EXISTS`, `INVALID_STATE`, `DUPLICATE_INQUIRY`, `DUPLICATE_VISIT`, `SLOT_TAKEN`, `DUPLICATE_REPORT` |
| 422 | `UNPROCESSABLE` (business rules; `details` = `[{field, message}]`) |
| 429 | `RATE_LIMITED`, `ACCOUNT_LOCKED` |
| 502/503 | `OTP_PROVIDER_FAILED`, `OTP_PROVIDER_NOT_CONFIGURED` |

**Auth**: `Authorization: Bearer <accessToken>` (15 min). Roles: `BUYER`, `SELLER`, `AGENT`, `ADMIN`.
Request bodies are **strict**: unknown fields (e.g. `status`, `ownerId`, `price` on checkout) are rejected with 400.
**Pagination**: `?page=1&limit=20` (limit ≤ 50).

---

## Auth — `/auth`
| Method & path | Body | Notes |
|---|---|---|
| `POST /otp/request` | `{purpose: login\|register, name, email, phone, role?}` | Sends MSG91 OTP when the identity is eligible; response does not reveal account existence. Registration requires role `BUYER` or `SELLER`. |
| `POST /otp/verify` | request fields + `{otp}` | Verifies the phone and issues a session. Name, email, and phone must match the account on login. |
| `POST /admin-login` | `{email, password}` | Only the configured `SEED_ADMIN_EMAIL`; 5 failures → 15 min lock. |
| `POST /refresh` | `{refreshToken?}` or cookie | rotates; reuse of an old token revokes the session family |
| `POST /logout` | `{refreshToken?}` or cookie | |
| `POST /logout-all` | – (auth) | invalidates every access + refresh token |
| `GET /me` · `PATCH /me` | `{name?}` | Phone number changes require a new OTP flow. |

Login/refresh response:
```json
{ "data": { "user": { "id": "…", "email": "a@b.com", "name": "A", "role": "SELLER", "phoneVerified": true, "emailVerified": false,
                      "identityVerified": false, "agencyId": null, "agencyRole": null },
            "accessToken": "eyJ…", "expiresIn": 900 } }
```
The refresh token is set as an `httpOnly; SameSite=Strict; Path=/api/v1/auth` cookie (`sn_refresh`). Mobile clients send `x-client-type: mobile` and also receive `"refreshToken"` in the body.

## Properties — `/properties`
Property fields: `title, description, category (APARTMENT|FLAT|HOUSE|VILLA|PENTHOUSE|DUPLEX|RESIDENTIAL_PLOT), price, bedrooms, bathrooms, carpetArea, builtUpArea, plotArea (sq ft), furnishing (UNFURNISHED|SEMI_FURNISHED|FURNISHED), constructionAgeYears, floorNumber, totalFloors, coveredParking, openParking, addressLine1, addressLine2, locality, city, state, pinCode, latitude, longitude, ownershipType (FREEHOLD|LEASEHOLD|POWER_OF_ATTORNEY|CO_OPERATIVE_SOCIETY), ownershipNotes, reraApplicable, reraNumber, reraValidUntil, amenityIds[], assignedAgentId`.
Required on create: `title, description, category, price, addressLine1, city, state, pinCode`.
Server-owned (never accepted): `status, verificationStatus, ownerId, agencyId, featuredUntil, viewCount, rejectionReason`.

| Method & path | Who | Notes |
|---|---|---|
| `GET /` | public | search, see below |
| `GET /:id` | public (PUBLISHED) · owner/agency/admin (any status) | adds `isFavorite`, `isFeatured`, `canEdit`; counts a view |
| `POST /` | SELLER/AGENT, OTP-verified phone | creates `DRAFT` → `201` property |
| `PATCH /:id` | manager | not while `PENDING_REVIEW`/`SOLD`/`ARCHIVED`. Editing material fields of a `PUBLISHED` listing returns it to `PENDING_REVIEW` (price/parking/furnishing/amenities don't) |
| `DELETE /:id` | manager | soft-archive → `204` |
| `POST /:id/submit` | manager | needs ≥3 photos + complete data (else `422` with per-field `details`) → `PENDING_REVIEW` |
| `POST /:id/withdraw` | manager | `PENDING_REVIEW` → `DRAFT` |
| `POST /:id/mark-sold` | manager | `PUBLISHED` → `SOLD` |
| `GET /:id/performance` | manager | views, inquiries/favorites (total + 30 d), visits, conversion |
| `POST /:id/images` | manager | multipart field `images` (≤10 files, 5 MB, JPEG/PNG/WebP, max 20 per listing) |
| `PATCH /:id/images/:imageId` | manager | `{caption?, position?, isPrimary?: true}` |
| `DELETE /:id/images/:imageId` | manager | |
| `POST /:id/documents` | manager | multipart `file` (PDF/JPEG/PNG, 10 MB) + field `type` (`SALE_DEED, TITLE_DEED, ENCUMBRANCE_CERTIFICATE, RERA_CERTIFICATE, PROPERTY_TAX_RECEIPT, OCCUPANCY_CERTIFICATE, OWNER_ID_PROOF, OTHER`) |
| `GET /:id/documents` · `GET /:id/documents/:docId/download` · `DELETE …/:docId` | manager / admin | documents are never public; approved ones can't be deleted |

File types are verified from magic bytes, not from the client's mimetype. Images are served from `/uploads/images/<key>` (the `url` field).

### Search — `GET /properties`
Only `PUBLISHED` listings by active owners. Promoted listings rank first under the default sort.
| Param | Meaning |
|---|---|
| `q` | text match on title, locality, city, address |
| `city, state, locality, pinCode` | exact (case-insensitive except PIN) |
| `category`, `furnishing`, `ownershipType` | one value or comma list |
| `minPrice, maxPrice` | INR |
| `minBedrooms, maxBedrooms, minBathrooms` | |
| `minArea, maxArea` | sq ft — carpet area, or plot area for plots |
| `maxAge` | max construction age (years) |
| `hasParking, rera, verifiedOnly` | `true`/`false` |
| `amenities` | comma list of slugs; **all** must match |
| `lat, lng, radiusKm` | together; bounding-box radius (≤200 km) |
| `sort` | `relevance` (default) · `newest` · `price_asc` · `price_desc` · `area_desc` |
| `page, limit` | |

Item shape (summary): `id, title, category, price, bedrooms, bathrooms, carpetArea, builtUpArea, plotArea, furnishing, city, state, locality, pinCode, latitude, longitude, reraApplicable, reraNumber, verificationStatus, isFeatured, isFavorite, publishedAt, images[0]`.

## Buyer
| Method & path | Body | Notes |
|---|---|---|
| `POST /properties/:id/favorite` · `DELETE …` | – | idempotent |
| `GET /me/favorites` | | `[{savedAt, available, property}]` |
| `POST /properties/:id/inquiries` | `{message(10–1000), contactPhone?}` | OTP-verified phone; 1 open inquiry per property; 10/day |
| `GET /me/inquiries?status=` | | |
| `POST /properties/:id/visits` | `{scheduledAt, note?, inquiryId?}` | 2 h – 60 days ahead; 1 upcoming visit per property |
| `GET /me/visits?status=` | | visit history |
| `POST /me/visits/:id/cancel` | – | |
| `GET /properties/:id/reviews` · `POST …` | `{rating 1–5, comment?}` | posting requires a `COMPLETED` visit |
| `POST /reports` | `{propertyId? \| reportedUserId?, reason, description}` | reasons: `FRAUD, DUPLICATE, WRONG_INFO, ALREADY_SOLD, INAPPROPRIATE, SPAM, OTHER` |

## Messaging — `/conversations` (poll; no websockets)
`GET /` (with `lastMessage`, `unreadCount`) · `POST /` `{propertyId, message}` (one thread per buyer+property) · `GET /:id/messages` (newest first) · `POST /:id/messages` `{body}` · `POST /:id/read`.
Non-participants get `404`.

## Seller / agent — `/seller`
`GET /dashboard` · `GET /properties?status=&q=` · `GET /inquiries` · `PATCH /inquiries/:id` `{status?, sellerNotes?, assignedToId?}` · `GET /visits` · `PATCH /visits/:id` `{status: CONFIRMED|DECLINED|CANCELLED|COMPLETED|NO_SHOW, sellerNote?}`.
Visit transitions: `REQUESTED → CONFIRMED|DECLINED|CANCELLED`, `CONFIRMED → COMPLETED|NO_SHOW|CANCELLED` (complete only after the visit time; confirmed slots can't overlap within 60 min).
Inquiry statuses: `NEW, CONTACTED, VISIT_SCHEDULED, NEGOTIATING, CLOSED_WON, CLOSED_LOST`.

Dashboard:
```json
{ "data": { "listings": {"PUBLISHED": 4, "DRAFT": 1}, "totalViews": 812,
  "inquiries": {"byStatus": {"NEW": 3}, "last30Days": 9}, "visits": {"CONFIRMED": 2},
  "totalFavorites": 17, "activePromotions": 1,
  "topListings": [{"id":"…","title":"…","viewCount":300,"_count":{"inquiries":4,"favorites":9,"visits":2}}] } }
```

## Promotions & payments
| Method & path | Notes |
|---|---|
| `GET /plans` | public: `[{id, code, name, description, pricePaise, durationDays}]` |
| `POST /promotions/checkout` | `{planId, propertyId}` → `201 {paymentId, orderId, amount, currency, provider, keyId, plan}`. **Price comes from the plan row**; there is no price field. Listing must be `PUBLISHED` and yours. |
| `POST /payments/verify` | `{orderId, paymentId, signature}` — gateway callback; signature = `HMAC_SHA256(orderId|paymentId, KEY_SECRET)` hex |
| `POST /payments/webhook` | gateway → server. Header `x-razorpay-signature` = HMAC-SHA256 of the **raw body** with the webhook secret. Handles `payment.captured`/`order.paid`, `payment.failed`, `refund.processed` |
| `GET /payments` · `GET /promotions` | my payments / promotions |

A promotion activates **only** when a correctly signed confirmation arrives whose amount equals the stored order amount. Stacked purchases extend `featuredUntil`. A background job expires lapsed promotions every 5 minutes.

## Agency — `/agency` (AGENT accounts)
`POST /` `{name, description?, reraAgentNumber?, email?, phone?, website?, city?, state?}` · `GET /` · `PATCH /` (owner) · `GET /members` · `POST /members` `{email, agencyRole: MANAGER|AGENT}` · `PATCH /members/:userId` `{agencyRole}` (owner) · `DELETE /members/:userId` · `GET /leads` (inquiries on agency listings; update via `PATCH /seller/inquiries/:id`).
Agency `OWNER`/`MANAGER` manage every agency listing and lead; plain `AGENT` members only listings they own or are assigned (`assignedAgentId`) and leads on them. Removed members' listings transfer to the owner.

## Misc
`GET /amenities` (public) · `GET /notifications?unread=true` (meta has `unreadCount`) · `PATCH /notifications/:id/read` · `POST /notifications/read-all` · `POST /verifications` (multipart `file` + `type: IDENTITY|AGENT_LICENSE|BUSINESS`, `documentLast4?`) · `GET /verifications`.

## Admin — `/admin` (ADMIN only)
| Method & path | Notes |
|---|---|
| `GET /users?q=&role=&status=` · `PATCH /users/:id` | `{status?: ACTIVE\|SUSPENDED, role?: BUYER\|SELLER\|AGENT, reason}`; invalidates sessions; can't touch admins or self |
| `GET /properties?status=PENDING_REVIEW` | oldest first review queue |
| `POST /properties/:id/approve` · `reject` `{reason}` · `archive` `{reason}` | compare-and-set transitions |
| `POST /properties/:id/verification` | `{status: VERIFIED\|REJECTED\|UNVERIFIED, note?}`; `VERIFIED` needs an approved sale/title deed (+ RERA certificate if RERA applies) |
| `GET /documents?status=` · `PATCH /documents/:id` | `{status: APPROVED\|REJECTED, note?}` (note required to reject) |
| `GET /verifications` · `PATCH /verifications/:id` | approving `IDENTITY` sets `identityVerified` |
| `GET /reports?status=` · `PATCH /reports/:id` | `{status: UNDER_REVIEW\|RESOLVED\|DISMISSED, resolution?, action?: NONE\|ARCHIVE_PROPERTY\|SUSPEND_USER}` |
| `PATCH /reviews/:id` | `{status: PUBLISHED\|HIDDEN}` |
| `GET /payments?status=&userId=&from=&to=` · `GET /payments/summary` | revenue by status and plan |
| `GET /analytics?from=&to=` | users, listings, engagement, revenue, moderation queue |
| `GET /audit-logs?actorId=&entityType=&entityId=&action=&from=&to=` | append-only |
| `POST /plans` · `PATCH /plans/:id` · `POST /amenities` | plan price changes affect future checkouts only |

---

## Security model (what is *not* trusted)
| Never trusted from the client | Enforced by |
|---|---|
| Roles / account status | Loaded from the DB on every request; JWT has no role; `tokenVersion` kills old tokens; ADMIN not registrable |
| Listing status / verification / promotion flags | Absent from schemas (strict → 400); changed only by dedicated endpoints using compare-and-set updates |
| Ownership / agency | `ownerId`, `agencyId` derived from the authenticated user |
| Prices | Checkout accepts ids only; amount copied from `ListingPlan` |
| Payment success | Only HMAC-verified webhook/callback, amount re-checked, idempotent transaction |
| File types | Magic-byte sniffing; random server-side names; documents never served statically |

Every state change writes an `AuditLog` row (actor, action, entity, metadata, IP, user agent).
