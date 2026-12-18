# Tradly E-Commerce — Implementation Roadmap

> Companion to `agents/plan.md`. This file tracks **execution status only**.
> Source of truth for architecture and behavior: `agents/plan.md` + the actual source code.
> Status values: `[ ]` Not Started · `[~]` In Progress · `[x]` Completed and Approved · `[!]` Blocked / Requires My Decision

---

## 1. Overall project progress

| Metric | Value |
|---|---|
| Current branch | `main` at `75d71eb` (`apply solid principals in user`); source clean — only documentation files changed (modified roadmap, untracked `description.md`) |
| Steps in plan | **58** across 12 phases (0–11): 57 original + documentation Step 0.3 |
| Completed & approved | **2** (Steps 0.1, 0.2 — approved on the former dirty baseline) |
| In progress | **1** (Step 0.3 — business-logic `description.md`) |
| Not started | **49** |
| Blocked by pending decisions | **6** (1.4, 1.5, 4.2, 4.5, 8.2, 11.3) |
| Current phase | Phase 0 — documentation (Step 0.3 in progress) |
| Next eligible step | **Step 0.3 — awaiting review; do not start another step without `NEXT`** |
| Last command from user | Create `description.md` with business logic, all flows/functions, and the folder/file tree |

### 1.1 Actual-state audit vs `plan.md`

Verified by reading source files, `README.md`, `package.json`, `.gitignore`, and read-only shell checks.

| Finding | Plan claim | Actual state | Impact |
|---|---|---|---|
| Partial WIP in auth/user/cloudinary | Yes | Confirmed: `auth.setrvice.js` empty + import missing `.js`; `user.service.js` has undefined `next` and signature mismatch; `UserController` mixes class + functions; `CloudinaryOperations` uses undefined `next` and missing `this.`; `MulterServices` dead code | D2 must be resolved before Step 1.4 |
| `src/core/` and `src/infrastructure/` | To be created | `src/core/` exists in the committed WIP (`AppError.js`, `asyncHandler.js`, `index.js`); `src/infrastructure/` is absent | Later steps must start from the committed WIP, not an empty tree |
| Fat controllers in catalog/cart/coupon/order/wishlist/review | Yes | Confirmed: product controller 578 lines, order 507 lines, all with inline DB/infra calls | Phase 5–10 scope accurate |
| Direct model imports in services/controllers | Yes | Confirmed across all modules | DIP violations as documented |
| Hard-coded Cloudinary credentials | Yes | Confirmed in `src/utils/cloudinaryConfigration.js`; `configs/.env` is gitignored | D5 before Step 1.5 |
| JS syntax health | Not stated | **All 66 JS files pass `node --check`** (syntax only, imports not resolved) | Good baseline; note missing `.js` import is a *runtime* failure, not syntax |
| Test / lint / Postman config | Implicit | None in repo: no `test` script, no ESLint/Prettier/Jest/Vitest/Mocha config, no Postman collection file | I cannot run automated API tests; you must supply Postman results |
| Runtime tooling | Not stated | Node `v26.15.0`; `npm` blocked by PowerShell execution policy, but works via `node <path>\npm-cli.js` (npm 11.21.3). `node index.js` works directly | Use `node --check` and `node index.js`; avoid plain `npm` commands unless using the CLI workaround |
| Git state | WIP uncommitted | Current `main` commit `75d71eb` already contains the auth/user/core WIP; working tree has only documentation changes: modified `agents/implementation-roadmap.md`, untracked `description.md` | **Never reset/stash/discard without your explicit approval** |
| `.gitignore` | Not stated | Ignores `node_modules`, `/configs/.env`, `package-lock.json` | `.env` will not be committed; Postman collection snapshots need a safe location |

### 1.2 Additional findings not in the plan (flagged, not changed)

| ID | Finding | Handling |
|---|---|---|
| A1 | `index.js:12` has stray debug `console.log('omar_ashraf'.slice(4,5));` | Cosmetic only; leave untouched (no API behavior change). Remove only with approval. |
| A2 | `auth.setrvice.js` import lacks `.js` → would throw at load time; currently harmless because nothing imports it | Fix in Step 1.4 (D2). |
| A3 | `/user` GET route calls class controller without `asyncHandeller`; `getAllUsers` uses undefined `next` → possible unhandled rejection on empty list | D1 — decide intended behavior before Step 4.2. |
| A4 | `multerCloudinary.js` `fileFilter` calls `cb` twice on invalid MIME type | Plan Step 2.2 says fix it, but fixing may change the invalid-upload error response → **new decision D10**. |
| A5 | `multerFunction` uses `diskStorage({})` (OS temp) while `multerFunction2` writes to `./uploads` with original filename | Must preserve both modes; OCR routes depend on `./uploads/${originalname}`. |
| A6 | Visual search calls a hard-coded ngrok endpoint (`a653-197-121-178-217.ngrok-free.app`) | Preserve verbatim; may be unavailable during testing — note in Postman gate D7. |

---

## 2. Pending decisions

| ID | Decision | Needed before | Status |
|---|---|---|---|
| **D1** | `UserService.getAllUsers` calls undefined `next`. Restore intended `404 "no users found"` or preserve broken behavior? | Step 4.2 | `[!]` Pending |
| **D2** | Fix broken WIP signatures (`deleteMyAccount`), `CloudinaryOperations` `this`/`next`, and `auth.setrvice.js` import | Steps 1.4, 4.5 | `[!]` Pending |
| **D3** | Keep `asyncHandler` generic `500 "request Error"` behavior for unexpected errors | Step 1.1 | Pending (default = keep, per your global preservation rule) |
| **D4** | Legacy bugs and typo messages | Throughout | `[x]` **Confirmed: preserve everything** |
| **D5** | Move hard-coded Cloudinary credentials to env with current fallback | Step 1.5 | `[!]` Pending |
| **D6** | Rename typo filenames with re-export shims at the end | Step 11.3 | `[!]` Pending |
| **D7** | Stripe test keys, ngrok classifier availability, and how to exercise success/cancel callbacks | Step 8.2 | `[!]` Pending |
| **D8** | Git baseline strategy for Step 0.1 | Step 0.1 | **Resolved: no git writes yet.** Stay on `main`; WIP remains untouched and uncommitted. May be revisited before Phase 1 if finer rollback granularity is wanted. |
| **D9** | Who captures Postman baselines? | Step 0.1 onward | **Resolved: you will run Postman yourself** and return the response snapshots. I will not claim API verification I cannot perform. |
| **D10** | Step 2.2 says fix the double `cb()` in `fileFilter`; that may change invalid-file error behavior. Fix or preserve? | Step 2.2 | `[!]` Pending |

---

## 3. Dependency chain

```
0.1 ──> 0.2 ──> 1.1 ──> 1.2 ──> 1.3 ──> 1.4[D2] ──> 1.5[D5]
                                              │
                                              v
2.1 ──> 2.2[D10] ──> 2.3 ──> 2.4 ──> 2.5 ──> 2.6
  │                        │        │        │
  v                        v        v        v
3.1 ──> 3.2 ──> 3.3 ──> 3.4        4.1 ──> 4.2[D1] ──> 4.3 ──> 4.4 ──> 4.5[D2] ──> 4.6
  │
  v
5.1 ──> 5.2 ──> 5.3 ──> 5.4 ──> 5.5 ──> 5.6 ──> 5.7
                          │                        │
                          v                        v
                  6.1 ──> 6.2 ──> 6.3 ──> 6.4   7.1 ──> 7.2 ──> 7.3 ──> 7.4
                          │                        │
                          └──────────┬─────────────┘
                                     v
                      8.1 ──> 8.2[D7] ──> 8.3 ──> 8.4 ──> 8.5 ──> 8.6
                                                            │
                                                            v
                                  9.1 ──> 9.2 ──> 9.3 ──> 9.4
                                                            │
                                                            v
                                 10.1 ──> 10.2 ──> 10.3 ──> 10.4
                                                            │
                                                            v
                     11.1 ──> 11.2 ──> 11.3[D6] ──> 11.4 ──> 11.5
```

Legend: `[D#]` = blocked until that decision is approved. Parallel branches are ordered by phase even where technically independent, to keep review control.

---

## 4. Phase-by-phase execution breakdown

### Phase 0 — Safety net

| Step | Status | Depends on | Files affected | Acceptance criteria | Testing requirements |
|---|---|---|---|---|---|
| 0.1 Freeze baseline | `[x]` Completed and Approved | none | No source files; branch/commit **skipped** per D8; no baseline file archived | Read-only checks passed and user explicitly approved | **Done by me:** git state inspected, `node --check` on 66 files (all pass), full module import smoke test (`index.router.js` loads), `auth.setrvice.js` load failure confirmed. **Note:** user approved without sharing Postman snapshots, so no archived "before" response set exists; see remaining-verification note in Section 6. |
| 0.2 Behavior contract sheet | `[x]` Completed and Approved | 0.1 | Created `agents/behavior-contract.md` (59,908 bytes) | 69 endpoint cards covering method/path/roles/middleware/status/body keys/error messages+cause/side effects, copied verbatim; separate WIP-deviation and quirk registers | Done: 69 cards verified by count; source cross-checked; user explicitly approved |
| 0.3 Business-logic description file | `[~]` In progress — `description.md` created, pending review | 0.2 | Created root `description.md` | Business logic, all flows, exported functions/classes, models, integrations, quirks/WIP caveats, and complete folder/file tree documented from the current checkout | Static/source review only; no source files changed; user must approve before any later step |

### Phase 1 — Core layer + stabilize WIP

| Step | Status | Depends on | Files affected | Acceptance criteria | Testing requirements |
|---|---|---|---|---|---|
| 1.1 Core error primitives | `[~]` In progress — implemented, pending review | 0.2, D3 (default = keep) | Created `src/core/AppError.js`, `src/core/asyncHandler.js`, `src/core/index.js` | `AppError` carries message+cause; wrapper forwards expected errors; unexpected errors still clean `req.imagePath` then return `500 "request Error"` | Done: `node --check` 3/3; import smoke test 6/6; full router graph loads; no existing source changed. Pending user Postman checks: validation error, expected error, forced unexpected error |
| 1.2 BaseRepository | `[ ]` | 1.1 | New `src/core/BaseRepository.js` | Covers create/save/findById/findOne/find/findOneAndUpdate/findByIdAndDelete/findOneAndDelete/deleteOne/deleteMany/countDocuments + select/populate support | `node --check`; import smoke test; read-only endpoint smoke test |
| 1.3 Composition-root convention | `[ ]` | 1.2 | New `src/core/ports.js`, `src/core/createModule.js` (optional) | Documented constructor injection convention; no behavior change | Static review only |
| 1.4 Stabilize WIP | `[!]` D2 | 1.1, 1.3 | `src/modules/auth/auth.setrvice.js`, `src/modules/auth/user/user.service.js`, `src/modules/auth/user/user.controller.js`, `src/services/cloudinaryService.js`, `src/services/multerCloudinary.js` | App boots; no undefined `next`/`this`; no endpoint response change | `node --check`; import all touched modules via `node -e "import(...)"`; Postman `/auth/*` + `/user/*` smoke tests |
| 1.5 Config hardening | `[!]` D5 | 1.4 | `src/utils/cloudinaryConfigration.js`, `configs/.env` | Cloudinary config read from env with current values as fallback; folder behavior identical | `node --check`; one upload endpoint Postman test |

### Phase 2 — Shared infrastructure adapters

| Step | Status | Depends on | Files affected | Acceptance criteria | Testing requirements |
|---|---|---|---|---|---|
| 2.1 CloudinaryStorage | `[ ]` | 1.4 | New `src/infrastructure/cloudinary/CloudinaryStorage.js`; shim `src/services/cloudinaryService.js` | Single upload/uploadMany/destroy/deleteResources/deleteByPrefix/deleteFolder interface; exact folder strings and return shapes; `req.imagePath` cleanup still works | `node --check`; import smoke test; Postman upload/replace/delete + Cloudinary folder inspection |
| 2.2 MulterFactory | `[!]` D10 | 2.1 | New `src/infrastructure/upload/MulterFactory.js`; shim `src/services/multerCloudinary.js` | Same field names, 3-file cap, MIME list, two storage modes; exported legacy signatures unchanged | `node --check`; Postman all upload endpoints incl. invalid-extension case (pending D10) |
| 2.3 TokenService | `[ ]` | 1.3 | New `src/infrastructure/security/TokenService.js` | 24h signIn token, Google token, order token, 23h refresh token; bearer prefix/slice unchanged | `node --check`; Postman signin → protected route → refresh → logout block |
| 2.4 Mailer / OtpGenerator / OAuthVerifier | `[ ]` | 1.3 | New `src/infrastructure/email/Mailer.js`, `otp/OtpGenerator.js`, `auth/OAuthVerifier.js` | Exact subjects/texts, non-awaited email timing, OTP options, Google audience | `node --check`; Postman signup + generateotp email checks, Google login |
| 2.5 Payment / coupon / search / document adapters | `[ ]` | 1.3 | New `src/infrastructure/payment/PaymentGateway.js`, `coupon/CouponValidator.js`, `search/ImagePreprocessor.js`, `search/OcrReader.js`, `search/VisualSearchClient.js`, `documents/InvoiceGenerator.js`, `documents/QrGenerator.js` | Stripe params, ngrok URL, Sharp pipeline, Tesseract query, PDF strings unchanged | `node --check`; import smoke tests; Postman image search + coupon lookup |
| 2.6 Infra regression gate | `[ ]` | 2.1–2.5 | No source files (test gate) | Full Postman snapshots match baseline | User runs full collection; I produce static audit summary |

### Phase 3 — Auth module (8 endpoints)

| Step | Status | Depends on | Files affected | Acceptance criteria | Testing requirements |
|---|---|---|---|---|---|
| 3.1 AuthRepository | `[ ]` | 1.2, 2.6 | New `src/modules/auth/auth.repository.js`; edit `auth.controller.js` | All `userModel.*` calls moved; projection/select and update options identical | `node --check`; all 8 `/auth/*` Postman requests |
| 3.2 AuthService | `[ ]` | 3.1, 2.3, 2.4 | New `src/modules/auth/auth.service.js`; edit `auth.controller.js`; delete typo `auth.setrvice.js` | 8 use cases moved verbatim; `AppError` messages/cause identical; injected deps only | `node --check`; import smoke test; 8 endpoints + all error cases |
| 3.3 Thin controller + router | `[ ]` | 3.2 | `auth.controller.js`, `auth.router.js` | Same routes/middleware order/validation schemas; controller HTTP-only | Full `/auth/*` snapshot diff |
| 3.4 Auth deep gate | `[ ]` | 3.3 | No source files | OTP emails, DB fields, Google branches, reset hash, logout interaction verified | User Postman deep run + DB inspection |

### Phase 4 — User module (7 endpoints)

| Step | Status | Depends on | Files affected | Acceptance criteria | Testing requirements |
|---|---|---|---|---|---|
| 4.1 Complete UserRepository | `[ ]` | 1.2 | `src/modules/auth/user/user.reposatory.js` | findById, findByIdAndDelete, select, findOneAndUpdate added; stray `userModel;` removed | `node --check`; `/user/profile`, `/user/search` |
| 4.2 UserService | `[!]` D1 | 4.1, 2.1 | `user.service.js`, `user.controller.js` | 7 use cases moved; no `res`/`next` in service; inverted delete bug preserved; D1 applied | `node --check`; import smoke test; all 7 `/user/*` |
| 4.3 Thin controller + router | `[ ]` | 4.2 | `user.controller.js`, `user.router.js` | Class controller only; same multer field and role arrays; all routes wrapped appropriately | Full `/user/*` snapshot diff incl. Cloudinary cleanup |
| 4.4 Commit gate | `[ ]` | 4.3 | No source files | Step reviewed and approved | Review + user approval |
| 4.5 D2 alignment | `[!]` D2 | 4.3 | `user.service.js`, `src/services/cloudinaryService.js` | `deleteMyAccount` signature consistent; no route regression | `node --check`; affected routes Postman |
| 4.6 User deep gate | `[ ]` | 4.5 | No source files | snapshots match (except approved D1) | User Postman + DB/Cloudinary checks |

### Phase 5 — Catalog modules (25 endpoints)

| Step | Status | Depends on | Files affected | Acceptance criteria | Testing requirements |
|---|---|---|---|---|---|
| 5.1 Brands | `[ ]` | 2.1, 2.6 | New `src/modules/Brands/brand.repository.js`, `brand.service.js`; edit `brand.controller.js`, `brand.router.js` | Duplicate check, slug, `arName = name` bug, cascade product delete, folder cleanup, populate string preserved | `node --check`; 6 `/brands/*` requests + DB/Cloudinary checks |
| 5.2 Categories | `[ ]` | 5.1 | New `category.repository.js`, `category.service.js`; edit category controller/router | `findByIdAndDelete(...).populate('subCategories')`, cascades, nested populate preserved | 6 `/categories/*` requests + cascade checks |
| 5.3 SubCategories | `[ ]` | 5.2 | New `subCategory.repository.js`, `subCategory.service.js`; edit subCategory controller/router | Nested folder path, category relation, cascade products, populate strings preserved | 6 `/subcategories/*` requests + folder cleanup |
| 5.4 Products A (writes) | `[ ]` | 5.1–5.3 | New `product.repository.js`, `product.service.js`; edit product controller/router | Add/update/delete moved verbatim; price 3-branch logic, 3 images, cleanup, review cascade preserved | 3 write endpoints with 1 and 3 images + DB/Cloudinary/review checks |
| 5.5 Products B (reads) | `[ ]` | 5.4 | `product.service.js`, `product.controller.js`, `product.router.js` | Pagination branch, status 209, coupon lookup, ApiFeatures double query, `productsLength` bug preserved | 4 read endpoints incl. filter operators |
| 5.6 Products C (image search) | `[ ]` | 2.5, 5.5 | `product.service.js` (or new `productSearch.service.js`), `product.controller.js`, `product.router.js` | Sharp/Tesseract/axios flow, `./uploads` paths, regex fields, `numOfPages` preserved | Both `POST /products/search*` with sample images |
| 5.7 Catalog regression | `[ ]` | 5.1–5.6 | No source files | Snapshots for all 4 catalog modules match | User full catalog collection run |

### Phase 6 — Cart module (6 endpoints)

| Step | Status | Depends on | Files affected | Acceptance criteria | Testing requirements |
|---|---|---|---|---|---|
| 6.1 CartRepository | `[ ]` | 5.4 | New `src/modules/cart/cart.repository.js`; edit `cart.controller.js` | No direct `productModel` import in controller | `node --check`; `/cart` read |
| 6.2 CartService | `[ ]` | 6.1 | New `cart.service.js`; edit `cart.controller.js` | All 6 use cases verbatim; lean/forEach quirks, subtotal math, first-add-only stock decrement preserved | `node --check`; all 6 `/cart/*` |
| 6.3 Thin controller + router | `[ ]` | 6.2 | `cart.controller.js`, `cart.router.js` | Same routes and middleware; controller HTTP-only | Full `/cart/*` snapshot diff + stock checks |
| 6.4 Commit gate | `[ ]` | 6.3 | No source files | Reviewed and approved | Review + user approval |

### Phase 7 — Coupon module (5 endpoints)

| Step | Status | Depends on | Files affected | Acceptance criteria | Testing requirements |
|---|---|---|---|---|---|
| 7.1 CouponRepository + validator injection | `[ ]` | 2.5 | New `src/modules/coupon/coupon.repository.js`; edit `coupon.controller.js` | Validator wrapped, not rewritten | `node --check`; `/coupon` read |
| 7.2 CouponService | `[ ]` | 7.1 | New `coupon.service.js`; edit `coupon.controller.js` | All moment branches, `cause: 501`, role/creator checks, usage fields preserved | All 5 `/coupon/*` incl. date edge cases |
| 7.3 Thin controller + router | `[ ]` | 7.2 | `coupon.controller.js`, `coupon.router.js` | Same routes/middleware | Snapshot diff |
| 7.4 Commit gate | `[ ]` | 7.3 | No source files | Reviewed and approved | Review + user approval |

### Phase 8 — Order module (6 endpoints)

| Step | Status | Depends on | Files affected | Acceptance criteria | Testing requirements |
|---|---|---|---|---|---|
| 8.1 OrderRepository + wiring | `[ ]` | 5.4, 6.1, 7.1, 2.3–2.5 | New `src/modules/order/order.repository.js`; edit `order.controller.js` | No Stripe/cloudinary/jwt imports below adapter layer | `node --check`; import smoke test |
| 8.2 createOrder | `[!]` D7 | 8.1 | New `order.service.js`; edit `order.controller.js`, `order.router.js` | Coupon, pricing, status, Stripe, token URLs, usage, stock, cart, email, 201 responses verbatim | Cash + card orders, coupon variants, insufficient stock, cart cleanup |
| 8.3 fromCartToOrder | `[ ]` | 8.2 | `order.service.js`, `order.controller.js` | Cart subtotal flow, deleted-product message, cart reset verbatim | Full-cart cash/card variants |
| 8.4 Payment callbacks + deliver + history | `[ ]` | 8.3 | `order.service.js`, `order.controller.js`, `order.router.js` | Token verify, zero-stock `Brand/` path, confirmed/canceled/deliverd states, delete-on-cancel, history filter preserved | Success/cancel with signed tokens, tampered token, deliver states, history |
| 8.5 Order regression gate | `[ ]` | 8.4 | No source files | All 6 order endpoints match baseline | User order collection + Stripe test dashboard |
| 8.6 Optional pricing/Stripe extraction | `[ ]` | 8.5 | New optional `src/modules/order/orderPricing.service.js`; payment adapter refinement | Only if 8.5 passes; math provably identical | Re-run order pricing cases |

### Phase 9 — Wishlist module (7 endpoints)

| Step | Status | Depends on | Files affected | Acceptance criteria | Testing requirements |
|---|---|---|---|---|---|
| 9.1 WishlistRepository + add/remove service | `[ ]` | 2.6 | New `src/modules/wishlist/wishlist.repository.js`, `wishlist.service.js`; edit `wishlist.controller.js` | create-on-first-use, duplicate checks, full doc saving preserved | `node --check`; add/remove product+brand |
| 9.2 Clear-all + getters | `[ ]` | 9.1 | `wishlist.service.js`, `wishlist.controller.js` | Stale pruning loops, populate strings, messages preserved | 4 remaining endpoints |
| 9.3 Thin controller + router | `[ ]` | 9.2 | `wishlist.controller.js`, `wishlist.router.js` | Same routes/middleware | Full 7-endpoint snapshot diff |
| 9.4 Commit gate | `[ ]` | 9.3 | No source files | Reviewed and approved | Review + user approval |

### Phase 10 — Reviews module (3 endpoints)

| Step | Status | Depends on | Files affected | Acceptance criteria | Testing requirements |
|---|---|---|---|---|---|
| 10.1 ReviewRepository + service | `[ ]` | 8.4, 5.5 | New `src/modules/reviews/review.repository.js`, `review.service.js`; edit `review.controller.js` | Delivered-order check, one-review rule, rating recalc (incl. division-by-zero), SuperAdmin branch, 401/403 messages preserved | `node --check`; all 3 `/review/*` |
| 10.2 Thin controller + router | `[ ]` | 10.1 | `review.controller.js`, `review.router.js` | Same query/param names and middleware | Review before/after delivery, duplicate, update, both delete branches |
| 10.3 Commit gate | `[ ]` | 10.2 | No source files | Reviewed and approved | Review + user approval |
| 10.4 Cross-module rating check | `[ ]` | 10.3 | No source files | Product `rate` changes correctly after review create/update/delete | User verifies product detail after each review change |

### Phase 11 — Cross-cutting finalization

| Step | Status | Depends on | Files affected | Acceptance criteria | Testing requirements |
|---|---|---|---|---|---|
| 11.1 Middleware DIP | `[ ]` | 2.3, 3.1, 4.1 | `src/middleware/authentication.js`, `logOutMiddleware.js`, router wiring | Bearer slice, role arrays, 23h refresh + `200 token refreshed`, logout block identical; debug token/secret logs removed | Auth + protected routes + refresh + logout Postman |
| 11.2 Full static audit | `[ ]` | 11.1 | No source files | Grep proves no model/infra imports in controllers/services, no `req`/`res` in services | `node --check` all files; import smoke test; audit report |
| 11.3 Naming cleanup with shims | `[!]` D6 | 11.2 | Rename `auth.setrvice.js`→`auth.service.js`, `user.reposatory.js`→`user.repository.js`, `subCategory,router.js`→`subCategory.router.js`, `errorHandlig.js`→`errorHandling.js`; add shims | All old import paths still resolve; route strings unchanged | `node --check`; import smoke test; full collection |
| 11.4 Full Postman regression | `[ ]` | 11.3 | No source files | 69-endpoint snapshots match baseline except approved D1/D5/D10 | User runs complete collection |
| 11.5 Documentation | `[ ]` | 11.4 | `README.md`, `agents/behavior-contract.md` | New layer structure, DI map, how to add a module documented | Doc review |

---

## 5. Acceptance and verification rules for every step

1. **Before** implementation: inspect `git status`, list expected files, announce scope, wait for `START`/`NEXT`.
2. **During**: implement only that step; preserve literals and statement order; add `.js` to all relative imports; no behavior fixes unless approved.
3. **After** implementation:
   - `node --check` on every changed JS file.
   - Import smoke test (`node -e "import('./path.js')..."`) for all new modules; watch for circular imports.
   - `git diff --stat` + full diff inspection; confirm no files changed outside scope.
   - Postman checks from the step table — **performed by you** unless you provide a way for me to run them.
   - Compare against the step's acceptance criteria and baseline snapshots.
4. **Status rules**: use `[~]` only while actively working; use `[x]` only after your explicit `APPROVE`; never mark `[x]` on code completion alone.
5. **Stop** after the completion report. Do not start the next step without `NEXT` or explicit approval.

---

## 6. First eligible step and prerequisites

**Step 0.1 — Freeze baseline** is the only eligible step right now.

- **Objective:** make the current dirty WIP reversible and capture the "before" behavior.
- **Scope:** no source-code changes. Git branch/commit-or-stash decision, app startup verification, and Postman baseline export.
- **Prerequisites / blockers:** D8 (git write approval) and D9 (Postman baseline by you). D1/D2/D5/D6/D7/D10 do not block this step.
- **My part:** inspect git state, propose exact commands, run read-only checks (`node --check`, `node index.js` startup), and record results.
- **Your part:** approve the git strategy, run the 69-endpoint Postman collection, and return the response snapshots.
- **I will not implement any code or create any commit until you say `START` and approve the git strategy.**

---

## 7. Command protocol acknowledged

| Command | My action |
|---|---|
| `START` | Begin Step 0.1 only (after confirming git strategy) |
| `APPROVE` | Mark current step `[x]`; stop, no next step |
| `NEXT` | Begin next eligible step only if previous step is `[x]` |
| `START NEXT` | Ask for clarification unless you clearly intend approval + next step |
| `REVIEW` | Re-inspect current step without changing anything |
| `FIX` | Fix issues inside current step only, re-verify, report |
| `STATUS` | Show this roadmap and progress |
| `STOP` | Halt immediately |
| `DECISION` | Discuss a pending decision without implementing |

**Current state: Phase 0 documentation in progress; Steps 0.1 and 0.2 are `[x]` Completed and Approved on the former dirty baseline; Step 0.3 is implemented and awaiting review.** Step 0.3 created root `description.md` (business logic, all 69 endpoints, exported functions/classes, WIP defects, exact tree) and updated this roadmap. No source files were changed in this step and no git writes were performed (D8). **Open verification gap:** no Postman "before" snapshots were shared/archived, so later byte-for-byte response comparisons rely on `agents/behavior-contract.md` plus your retained Postman results. **Risk note:** the current `main` commit already contains partial auth/user/core WIP, so later steps must treat it as the baseline; D1/D2 remain unresolved. **Next action: none automatically — await `REVIEW` / `APPROVE` / `FIX` for Step 0.3, then explicit `NEXT` before any later step.** STOPPED — awaiting your command.
