# Tradly E-Commerce — SOLID Refactoring Plan

> Project: `D:\OMAR-IMPORTANT-FILES\Full-Stack-Projects\Back-End projects\museum\OurEcommerce\e-commerce1`
> Stack: Node 26 + ESM (`"type": "module"`), Express 4, Mongoose 7, Joi, JWT, Cloudinary, Multer, Stripe, Nodemailer, Sharp/Tesseract, node-schedule.
> API surface: **69 endpoints / 11 modules** (see `README.md`).

---

## 1. Goal and non-negotiable constraints

**Goal:** make every module and service in the application satisfy SOLID, continuing the class/service/repository direction already started in `auth`, `user`, and `cloudinary`, and extending it to **all** modules and shared services.

**Hard constraint — no business logic changes.** A refactor step is accepted only when, for every endpoint touched:

| Must stay identical | Examples from the current code |
|---|---|
| URL, HTTP method, middleware order | `POST /products` = auth → logout guard → multer → validation → controller |
| Status codes, including unusual ones | `GET /products/product/:id` → **209**; `signIn`/`loginWithGmail` → **201**; `cause: 501` in coupon update |
| Response message strings, including typos | `"addad done"`, `"upbated done"`, `"deliverd"`, `"coupon"`, `"suTotal"` in the invoice |
| Response body keys and shapes | `{ message, user, bearerToken }`, `{ message, products, numOfPages }`, virtuals `Reviews`/`Products` |
| Error messages + `cause` codes | `"user already exists or have the same phone number"` → 409; `"this user not have a coupon"` → 404 |
| Role arrays and permission checks | `roleSecurity.available/private/veryPrivate`; `createdBy != req.user._id && role != SUPER_ADMIN` |
| Cloudinary folder paths / customId logic | `PROJECT_FOLDER/Categories/{cat}/Subcategory/{sub}/Products/{customId}`, `Users/{customId}`, `Brands/{customId}`, and the different `Brand/...` path in order deletion |
| Pricing / stock / coupon math | `Math.round(price - (discount/100)*price)`, `usageCount += 1`, stock decrement/restock rules |
| Token payloads and expiry | `signIn` 24h with `role`; refresh flow 23h without `role`; `BEARERKEY + token`; `user.tokens.push(...)` vs Google flow `user.token = ...` |
| Cron schedules | coupon expiry job and 30-minute unconfirmed-account cleanup |
| Async side-effect timing | `sendEmail(...)` is **not awaited** in `signUp` / `generateOTP`; keep as-is |
| Known legacy bugs | See **Decision Gate D4** — preserve by default, fix only with explicit approval |

**Workflow constraint:** implement **one step at a time**. After each step: review the diff together → run the Postman checks listed for that step → only then start the next step. Each step = one commit (easy rollback).

---

## 2. Current-state audit (why SOLID is not achieved)

| File / area | Violation | Concrete evidence |
|---|---|---|
| `auth.controller.js` (187 lines) | SRP, DIP | Owns validation of business rules, DB access (`userModel`), bcrypt, JWT, Google OAuth, OTP, mail, and HTTP responses for 8 use cases. |
| `auth.setrvice.js` | LSP, ISP | Empty `AuthService`; instantiates an unused `UserReposatory`; import `"./user/user.reposatory"` has **no `.js`** → ESM load error. |
| `user.controller.js` | SRP | Class `UserController` (3 methods) plus 6 function-based handlers in the same file — two competing styles. `deleteUser` duplicates Cloudinary cleanup instead of using `CloudinaryOperations`. |
| `user.service.js` | SRP, LSP | Service writes `res.status().json()` and calls undefined `next`; signature mismatch (`deleteMyAccount(req.user._id, res)` vs `deleteMyAccount(req, res)`); not used by most routes. |
| `user.reposatory.js` | LSP | Only partial contract (`create/update/findOne/find/deleteOne/deleteMany/save`); controllers still call `findById`, `findByIdAndDelete`, `select` directly. |
| `cloudinaryService.js` | LSP, SRP, DIP | `checkFileUploaded` calls undefined `next`; `uplaodImages` calls `imageCustomIdExist(...)` without `this`; returns `profile_pic`-shaped objects for every module; other 8 modules import `cloudinary` directly. |
| `multerCloudinary.js` | ISP, LSP | `MulterServices` class is dead code; two duplicated upload factories; `fileFilter` calls `cb` twice; console logs; `multerFunction2` hardcodes `./uploads`. |
| Catalog controllers (brand/category/subCategory/product) | SRP, OCP, DIP | Each creates slugs, checks duplicates/ownership, does Cloudinary upload/destroy/delete, cascades deletes to other models, computes discounts, and formats responses. Product controller is **578 lines** with OCR, Sharp, Tesseract, Axios calls inline. |
| `cart.controller.js` | SRP, DIP | Cart math, stock checks, product fetch and subtotal recalculation inline; uses `forEach(async ...)`; stock decremented only on first add. |
| `coupon.controller.js` | SRP, DIP | 100+ lines of moment date rules and duplicate checks inline; role check in `deleteCoupon`. |
| `order.controller.js` (507 lines) | SRP, DIP, OCP | Coupon validation, price math, Stripe coupon creation + checkout session, JWT, stock, cart cleanup, Cloudinary deletion, email — duplicated twice (single product and full cart). |
| `wishlist` / `review` controllers | SRP, DIP | Entity validation, stale-reference cleanup, rating recalculation, role checks inline. |
| `middleware/authentication.js` | DIP | Imports `userModel`, `jwt`, and does token refresh + DB write + HTTP response itself; debug `console.log` of token/user/secret. |
| `utils/*` | ISP, DIP | Mix of genuine adapters (`payment.js`, `email.js`) and hard-wired globals (`cloudinaryConfigration.js` has **hard-coded credentials**). |
| Routers | DIP (composition) | Some routes use class instances, some raw functions; no single place wires dependencies. |

### Target architecture (per module)

```
router.js  →  controller.js  →  service.js  →  repository.js  →  DB/models
                 │                │                │
                 └── DTO mapping  └── use cases    └── Mongoose only
                                       │
                                       └── injected adapters (interfaces):
                                           ICloudinaryStorage, IMailer, ITokenService,
                                           IOtpGenerator, IOAuthVerifier, IPaymentGateway,
                                           ICouponValidator, IImageSearch, IInvoice, IQrCode
```

- **SRP**: controllers = HTTP only; services = business rules; repositories = persistence; adapters = one external system each.
- **OCP**: behavior variations (storage provider, mailer, payment, search provider) added by injecting a new adapter, not by editing services.
- **LSP**: every repository implements one `BaseRepository` contract; every storage adapter implements one `upload/uploadMany/destroy/deleteByPrefix/deleteFolder` contract; services are interchangeable behind that contract.
- **ISP**: narrow per-capability interfaces instead of one giant "utils" object or an unused `MulterServices` class.
- **DIP**: no `import userModel` / `import cloudinary` / `import Stripe` inside services or controllers — only in the module composition root (`<module>.module.js`) that builds the router.

---

## 3. Behavior-preserving method (mandatory for every step)

1. **Strangler, not big bang.** Keep the exact router file path, route paths, middleware chains, and exported router shape. Replace handlers behind the same routes.
2. **Move code verbatim first.** Copy the existing statements into the new service/repository unchanged (including odd status codes and typos). Refactor structure only; change no literals.
3. **Errors.** Controllers currently do `return next(new Error(msg, { cause: code }))`. Services will `throw new AppError(msg, code)` and a behavior-compatible wrapper forwards it to `glopalErrorHandelling`, producing the **same** `res.status(cause).json({ message })`. Unexpected errors must still be turned into `request Error` / 500 **after** deleting `req.imagePath` from Cloudinary (current `asyncHandeller` behavior).
4. **No `req`/`res` in services.** Controllers extract `{ body, query, params, user, file(s) }` into plain args/DTOs and map service results back to the same `res.status(...).json(...)` call.
5. **Postman gate.** For each step: happy path + every error path + side-effect verification (DB document changes, Cloudinary folders, email/Stripe test events). Export and diff the collection responses before vs after.
6. **One commit per step**, named `refactor(<module>): <step>`; review before continuing.

### Postman setup (one-time, Step 0.1)

- Base URL `http://localhost:5000`, header `bearertoken: <BEARERKEY><JWT>`.
- Collections grouped per module; save response bodies/statuses as snapshots for the "before" run.
- Need: 3 users (User / Admin / SuperAdmin), a confirmed+logged-in account, a coupon assigned to that user, a delivered order for review tests, test product/category/subcategory/brand with uploaded images, Stripe **test** keys, two small images (one with readable text for OCR).
- Side-effect checks via direct Mongo queries and Cloudinary folder listing; Stripe test dashboard for checkout sessions/coupons.

---

## 4. Arrangement of work (ordered by dependency, not by convenience)

| Phase | Steps | Why this order |
|---|---|---|
| 0 | 0.1–0.2 Safety net & baseline | Need a trustworthy "before" snapshot and rollback point. |
| 1 | 1.1–1.5 Core layer + stabilize WIP | Everything depends on `AppError`, wrapper, `BaseRepository`, and a booting app. |
| 2 | 2.1–2.6 Shared infrastructure adapters | Auth needs token/mail/OTP/OAuth; user + catalog need Cloudinary/Multer; order needs payment. |
| 3 | 3.1–3.6 Auth module | First real module; continues work the user already started. |
| 4 | 4.1–4.6 User module | Depends on Auth + Cloudinary storage. |
| 5 | 5.1–5.7 Catalog: Brands → Categories → SubCategories → Products (A/B/C) | Product depends on all three; read/OCR split keeps the 578-line file reviewable. |
| 6 | 6.1–6.4 Cart | Depends on Product repository. |
| 7 | 7.1–7.4 Coupon | Independent; Order depends on it. |
| 8 | 8.1–8.6 Order (split by use case) | Most complex; depends on Cart, Coupon, Product, Payment, Token, Mail, Cloudinary. |
| 9 | 9.1–9.4 Wishlist | Independent. |
| 10 | 10.1–10.4 Reviews | Depends on Order (delivered purchase check) + Product rating. |
| 11 | 11.1–11.5 Middleware, cleanup, full regression | Cross-cutting changes last so earlier Postman gates stay meaningful. |

---

## 5. Detailed steps

Each step card: **Goal → Files → Actions → Preserve → Postman gate → Commit**.

---

### Phase 0 — Safety net

#### Step 0.1 — Freeze baseline
- **Goal:** make the current (uncommitted) state reversible and capture observable behavior.
- **Actions:** commit or stash the current WIP on a new branch `refactor/solid`; run the app; execute the full Postman collection; export snapshots (status + body) for all 69 endpoints, including error cases; record DB counts and Cloudinary folder list.
- **Postman gate:** baseline collection passes as-is. Note every endpoint that is currently broken so it can be compared later.
- **Commit:** `chore: baseline before SOLID refactor`.

#### Step 0.2 — Behavior contract sheet
- **Goal:** one write-only reference for implementers.
- **Actions:** produce `agents/behavior-contract.md` (from Section 1 + README endpoint table): per endpoint → method, path, roles, middleware chain, success status/body keys, every error message + cause, side effects. Copy literals exactly; do not "correct" spelling.
- **Postman gate:** none (documentation step).

---

### Phase 1 — Core layer + stabilize WIP

#### Step 1.1 — Core error primitives
- **Files (new):** `src/core/AppError.js`, `src/core/asyncHandler.js`, `src/core/index.js`.
- **Actions:** `AppError(message, cause)`; `asyncHandler(fn)` replicates today's `asyncHandeller` semantics exactly: forward `AppError` to `next`, otherwise cleanup `req.imagePath` in Cloudinary and forward `new Error('request Error', { cause: 500 })`. Keep `glopalErrorHandelling` output unchanged (including `req.validationErrors` shape).
- **Preserve:** validation errors → `{ message: "validation Errors", Errors: [...] }`; generic unexpected error → `500 { message: "request Error" }`.
- **Postman gate:** hit one validation failure, one expected error, one forced unexpected error; compare to baseline.
- **Commit:** `refactor(core): add AppError and behavior-compatible asyncHandler`.

#### Step 1.2 — BaseRepository
- **Files (new):** `src/core/BaseRepository.js`.
- **Actions:** generic Mongoose repository with `create, save, findById, findOne, find, findOneAndUpdate, findByIdAndDelete, findOneAndDelete, deleteOne, deleteMany, countDocuments`; support projection/select and populate through explicit methods where current controllers rely on chaining (e.g. `findOne(...).select('OTP')`).
- **Preserve:** every query used by controllers, including `findOne({ $or: [...] })`, `select('-password -token -OTP -isConfirmEmail -tokens')`, and `findOneAndUpdate(..., { new: true })`.
- **Postman gate:** re-run read-only endpoints after swapping **one** model access as a smoke test (or defer to first module step).
- **Commit:** `refactor(core): add BaseRepository contract`.

#### Step 1.3 — Composition-root convention + interfaces
- **Files (new):** `src/core/ports.js` (JSDoc interfaces / abstract base classes for the adapters), `src/core/createModule.js` (optional helper that builds a Router from controller method bindings).
- **Actions:** document constructor injection convention: `new XService({ repo, storage, mailer, ... })`, `new XController(service)`, `createXRouter(controller)`. Concrete wiring lives only in `<module>.module.js`.
- **Postman gate:** none (structure only).

#### Step 1.4 — Stabilize the existing half-finished WIP (no new behavior)
- **Files:** `src/modules/auth/auth.setrvice.js`, `src/modules/auth/user/user.service.js`, `src/modules/auth/user/user.controller.js`, `src/services/cloudinaryService.js`, `src/services/multerCloudinary.js`.
- **Actions (minimal, to make the app boot and avoid half-refactor confusion):**
  - Add missing `.js` to the import in `auth.setrvice.js` (ESM requirement).
  - Replace undefined `next` in `CloudinaryOperations.checkFileUploaded` with a thrown `AppError`.
  - Add `this.` to `imageCustomIdExist`.
  - Align `deleteMyAccount(req, res)` signature with its caller (temporarily pass `req`), or route that handler back to the old function until Step 4.3.
  - Remove the dead `MulterServices` class body or mark it deprecated; keep exported `multerFunction`/`multerFunction2` signatures untouched.
- **Preserve:** no endpoint changes; this step only removes runtime crashes in WIP code.
- **Postman gate:** `/auth/*` and `/user/*` smoke tests.
- **Decision D1/D2:** confirm the *intended* behavior for `getAllUsers` (undefined `next`) and `deleteMyAccount` before Step 4 — see Section 6.
- **Commit:** `fix: stabilize partial service refactor`.

#### Step 1.5 — Config hardening (optional, safe)
- **Files:** `src/utils/cloudinaryConfigration.js`, `configs/.env`.
- **Actions:** read `CLOUDINARY_*` from env with today's values as fallback so runtime is unchanged; add keys to `.env` (never commit real secrets long-term).
- **Preserve:** same cloud name / folder behavior.
- **Postman gate:** one upload endpoint.
- **Commit:** `refactor(config): externalize cloudinary credentials`.

---

### Phase 2 — Shared infrastructure adapters

#### Step 2.1 — CloudinaryStorage
- **Files (new):** `src/infrastructure/cloudinary/CloudinaryStorage.js`; keep `src/services/cloudinaryService.js` as a re-export shim until Phase 5.
- **Actions:** one interface: `upload(file, folderPath)`, `uploadMany(files, folderPath)`, `destroy(publicId)`, `deleteResources(publicIds)`, `deleteByPrefix(folderPath)`, `deleteFolder(folderPath)`. Move the `customId` create/replace logic from `CloudinaryOperations` here; always set `req.imagePath`-equivalent path on the request context so `asyncHandler` cleanup still works (pass a `context` object or keep signature `upload(data, req, folderPath)` — decide in review).
- **Preserve:** exact folder strings, return shapes (`{ secure_url, public_id }`, `{ ..., customId }`), order of delete-then-upload on replace, and `delete_resources` vs `delete_folder` calls.
- **Postman gate:** upload + replace + delete for profile picture; verify Cloudinary folder state matches baseline.
- **Commit:** `refactor(infra): introduce CloudinaryStorage adapter`.

#### Step 2.2 — MulterFactory
- **Files (new):** `src/infrastructure/upload/MulterFactory.js`; shim old `multerCloudinary.js`.
- **Actions:** `single(field, allowed)` and `array(field, max, allowed)`; fix double-`cb` in `fileFilter`; keep two storage modes: **memory/temp default** for Cloudinary routes and **`./uploads` with original filename** for OCR/visual search routes.
- **Preserve:** field names (`image`, `profile_pic`), max 3 files, allowed MIME list, and `req.file.originalname` paths used by `product.controller.js`.
- **Postman gate:** every upload endpoint (profile, brand, category, subcategory, product, OCR, visual search). Compare saved file locations and responses.
- **Commit:** `refactor(infra): introduce MulterFactory`.

#### Step 2.3 — TokenService
- **Files (new):** `src/infrastructure/security/TokenService.js`.
- **Actions:** wrap `jwt.sign`/`jwt.verify` for: signIn token (24h, `{email,id,isLoggedIn,role}`), Google token, order token (`ORDER_TOKEN`), and refresh token (23h, no `role`). Bearer prefix/slice stays in a `bearerCodec` helper.
- **Preserve:** exact payloads, `expiresIn`, `BEARERKEY` concat/slice, and refresh detection via `userModel.findOne({ tokens: { $in: [token] } })`.
- **Postman gate:** signin → protected route → expired-token refresh (can force by editing token expiry in DB/test env) → logout block.
- **Commit:** `refactor(infra): add TokenService`.

#### Step 2.4 — Mailer, OtpGenerator, OAuthVerifier
- **Files (new):** `src/infrastructure/email/Mailer.js`, `src/infrastructure/otp/OtpGenerator.js`, `src/infrastructure/auth/OAuthVerifier.js` wrapping existing utils.
- **Preserve:** Gmail transport options, `from = process.env.EMAIL`, exact email subjects/texts, non-awaited `sendEmail` call sites, OTP length/options, `CLIENT_ID` audience.
- **Postman gate:** signup email, generateotp email, Google login with a valid test ID token.
- **Commit:** `refactor(infra): add mailer, OTP, OAuth adapters`.

#### Step 2.5 — PaymentGateway, CouponValidator, and utility adapters
- **Files (new):** `src/infrastructure/payment/PaymentGateway.js` (Stripe session + coupon create), `src/infrastructure/coupon/CouponValidator.js` (wrap `utils/couponValidation.js`), `src/infrastructure/search/{ImagePreprocessor,OcrReader,VisualSearchClient}.js`, `src/infrastructure/documents/{InvoiceGenerator,QrGenerator}.js`.
- **Preserve:** Stripe currency `EGP`, `unit_amount: price * 100`, coupon mapping, ngrok endpoint URL, Sharp pipeline parameters, Tesseract language query `imageLang`, `cutStringAtNewline` behavior, PDFKit layout strings.
- **Postman gate:** `GET /products/product/:id` (coupon lookup), both image-search endpoints, Stripe checkout creation in Step 8.
- **Commit:** `refactor(infra): add payment, coupon, search, document adapters`.

#### Step 2.6 — Infra regression gate
- **Goal:** confirm adapters alone changed nothing.
- **Actions:** full Postman collection run; diff snapshots; fix any drift before touching module code.
- **Commit:** `test: infra adapter regression baseline`.

---

### Phase 3 — Auth module (8 endpoints)

#### Step 3.1 — AuthRepository
- **New:** `src/modules/auth/auth.repository.js` extending `BaseRepository` over `userModel`.
- **Actions:** move all `userModel.*` calls out of `auth.controller.js`; expose `findOneWithOtp(id, otp)`, `findOneByEmailOrPhone(email, phone)`, `selectOtp(...)` etc. so projection chains stay identical.
- **Preserve:** `findOneAndUpdate({ email }, { isLoggedIn: true }, { new: true })` in signIn (token generated *after* this), `findOne({ _id: id, OTP })`, `findOneAndDelete({ _id, OTP })`.
- **Postman gate:** all 8 `/auth/*` endpoints, especially signIn's user object (it returns the updated doc before token push).
- **Commit:** `refactor(auth): add AuthRepository`.

#### Step 3.2 — AuthService (use cases)
- **New:** `src/modules/auth/auth.service.js` (replace the empty `auth.setrvice.js`; delete the typo file after the import is updated).
- **Actions:** move the 8 bodies verbatim; `throw new AppError(message, cause)` in place of `return next(new Error(message, { cause }))`; inject `{ users: AuthRepository, mailer, otp, oauth, tokens }`.
- **Preserve:** password mismatch check, `age < 14`, bcrypt rounds `process.env.NUMOFHASH`, `userName = firstName + ' ' + lastName`, duplicate email/phone → 409, all OTP checks, `isConfirmEmail` guards, `user.tokens.push(token)` + `status='online'`, Google user object (`password: nanoid(6)`, `provider:'GOOGLE'`, `phone:' '`, `role:'User'`), all status codes (200 vs 201).
- **Postman gate:** all 8 endpoints + every error case listed in the contract. Delete `auth.setrvice.js` only after router passes.
- **Commit:** `refactor(auth): move business logic into AuthService`.

#### Step 3.3 — AuthController (thin) + router rewiring
- **Actions:** `AuthController` methods delegate to service and issue the same `res.status(...).json(...)`; `auth.router.js` builds `const controller = new AuthController(service)` and keeps the same middleware chain and `validationCoreFunction(...)` calls. Keep exporting named functions too if any external code imports them (check with grep first).
- **Postman gate:** full `/auth/*` collection diff.
- **Commit:** `refactor(auth): thin controller and composition root`.

#### Step 3.4 — Auth Postman deep gate
- Verify: OTP email content, user doc fields (`OTP`, `isConfirmEmail`, tokens array), Google signup vs signin branches, unsubscribe deletion, password reset hash changes, logout block interaction.
- **Commit:** `test(auth): postman verification`.

---

### Phase 4 — User module (7 endpoints)

#### Step 4.1 — Complete UserRepository
- **Actions:** extend `user.reposatory.js` with `findById`, `findByIdAndDelete`, `select` support, and `findOneAndUpdate`; remove the stray `userModel;` statement; fix typo filename only if no importers remain (keep shim otherwise).
- **Postman gate:** `/user/profile`, `/user/search`.

#### Step 4.2 — UserService
- **Actions:** move logic from `user.controller.js` into `UserService`: `addProfilePicture`, `getAllUsers`, `deleteUser` (own + SuperAdmin `?id=`), `updateProfile`, `getProfileInfo`, `searchForUsers`, `logOutUser`. Inject `{ users: UserRepository, storage: CloudinaryStorage }`. Return data/DTOs; **no `res`/`next` inside service**.
- **Preserve:** profile select string, age/phone/firstName/lastName validation order and messages, regex search fields, logout token slicing (`req.headers.bearertoken.slice('ecommerce__'.length)`), `user.tokens.splice(...)`, Cloudinary delete in delete flows, and the current `deleteUser` inverted `if (deletedUser)` behavior (D4).
- **Decision D1:** `getAllUsers` currently calls undefined `next` → choose intended `404 "no users found"` and document the deviation from the broken baseline.

#### Step 4.3 — UserController thin + router
- **Actions:** class controller only (remove the function-based duplicates after all handlers are migrated), all routes use `asyncHandler(controller.method)` where needed, same `multerFunction(...).single('profile_pic')`, same role arrays.
- **Postman gate:** all 7 `/user/*` endpoints, including profile picture replace/delete cleanup and SuperAdmin delete of another user.

#### Step 4.4 — Commit `refactor(user): complete service/repository split`
#### Step 4.5 — Decision D2 applied: align `deleteMyAccount` with caller and confirm no route regresses.
#### Step 4.6 — Postman deep gate + snapshot diff.

---

### Phase 5 — Catalog modules

> Repeat the same 4-step pattern per module: **Repository → Service → thin Controller + router → Postman gate**.
> Preserve slug generation, duplicate checks, `createdBy`/`SUPER_ADMIN` checks, Cloudinary cleanup, cascade deletes, populate/select strings, and all message/status literals verbatim.

#### Step 5.1 — Brands (6 endpoints)
- `brand.repository.js`, `brand.service.js`, thin `brand.controller.js`.
- Preserve: `$or: [{name},{arName}]` duplicate check, `slugify(name)`/`slugify(arName)`, `destroy(public_id)` before re-upload, deletion cascade `productModel.deleteMany({ brandId })`, folder cleanup, virtual `Products` populate/select.
- **Note:** `updateBrand` sets `brand.arName = name` (not `arName`) — preserve per D4.
- **Postman gate:** create/update (with and without new logo)/delete/getAll/getOne/search; verify deleted brand's products and Cloudinary folder.

#### Step 5.2 — Categories (6 endpoints)
- Same pattern. Preserve `findByIdAndDelete(...).populate('subCategories')`, cascade deletes of subcategories + products, folder cleanup, nested populate in `getOneCategory`.
- **Postman gate:** all 6 endpoints + cascade checks.

#### Step 5.3 — SubCategories (6 endpoints)
- Same pattern. Preserve nested folder path `Categories/{cat.customId}/Subcategory/{customId}`, category relation check, cascade `productModel.deleteMany({ subCategoryId })`, populate strings.
- **Postman gate:** all 6 endpoints + nested folder cleanup.

#### Step 5.4 — Products part A: write use cases
- `product.repository.js`, `product.service.js` (start with `addProduct`, `updateProduct`, `deleteProduct`).
- Preserve: category/subcategory/brand existence + relation check, `priceAfterDiscount` formula and its 3-branch update logic, up to 3 images, `delete_resources`/`delete_folder`, cascade `reviewModel.deleteMany`, ownership checks.
- **Postman gate:** add (1 and 3 images), update (each price branch), delete; DB + Cloudinary + orphan reviews checked.

#### Step 5.5 — Products part B: read use cases
- Move `getAllProducts` (pagination branch), `getOneProduct` (**status 209**, assigned-coupon lookup), `searchProduct`, `filterProducts` (two `ApiFeatures` instances, `numOfPages` calc; note current `productsLength` is undefined when no query keys — preserve per D4).
- **Postman gate:** all 4 read endpoints incl. filter operators and pagination.

#### Step 5.6 — Products part C: image search use cases
- Move `searchProductWithTextFromImage` (`preprocessImage` + Tesseract + `cutStringAtNewline`) and `searchProductsWithImage` (Sharp → FormData → axios → subcategory/product fallback) into injected `ImagePreprocessor`, `OcrReader`, `VisualSearchClient`, and a `ProductSearchService`.
- Preserve: `./uploads/${originalname}` input/output paths, `imageLang` query, exact regex fields, error messages, `numOfPages` math.
- **Postman gate:** both `POST /products/search` variants with the same sample images.

#### Step 5.7 — Catalog regression gate
- Full `/products`, `/categories`, `/subcategories`, `/brands` collection; diff snapshots.

---

### Phase 6 — Cart module (6 endpoints)

#### Step 6.1 — CartRepository + injected ProductRepository
- `cart.repository.js`; remove direct `productModel` imports from controller.

#### Step 6.2 — CartService
- Move all 6 use cases. Preserve exactly: stock check `stok: { $gte: quantity }`, `.lean()` usage, product merge logic, subtotal recomputation loop, `totalProductPrice` math, stock decrement **only when cart is newly created**, `forEach(async ...)` semantics, stale-product removal in `getUserCart`, restock in `deleteCart`, all messages/statuses including errors without a `cause`.
- **Decision D4:** do **not** fix the stock/forEach bugs in this refactor; log them in a separate bug backlog.

#### Step 6.3 — Thin controller + router + Postman gate
- Test: add new/existing product, quantity over stock, increment/decrement to zero, clear cart (restock), get cart with a deleted product reference.

#### Step 6.4 — Commit `refactor(cart): service/repository split`.

---

### Phase 7 — Coupon module (5 endpoints)

#### Step 7.1 — CouponRepository + injected CouponValidator
- `coupon.repository.js`; inject the `CouponValidator` adapter (which may keep using `couponModel` internally for now — wrap, don't rewrite).

#### Step 7.2 — CouponService
- Move `createCoupon`, `updateCoupon`, `deleteCoupon`, `getAllAssignedCoupons`, `getAllCoupons` verbatim. Preserve: `(!isFixedAmount && !isPercentage) || (both)` check, moment comparisons (`isAfter`, `isSameOrBefore`, `isSame`, `isBefore`), `cause: 501` branches, `couponAssignedtoUsers: [{ userId, maxUsage: 3 }]`, `usageCount` handling, Admin-only-created coupon check, Admin vs SuperAdmin listing difference.
- **Postman gate:** create valid/invalid date ranges, duplicate code, update each branch, delete as Admin vs SuperAdmin, assigned vs all listing.

#### Step 7.3 — Thin controller + router + Postman gate.
#### Step 7.4 — Commit `refactor(coupon): service/repository split`.

---

### Phase 8 — Order module (6 endpoints) — split by use case

#### Step 8.1 — OrderRepository + wiring
- `order.repository.js`; inject `{ products, carts, coupons, couponValidator, payment, tokens, mailer, storage }`. No `Stripe`/`cloudinary`/`jwt` imports in service.

#### Step 8.2 — `createOrder` (single product)
- Move verbatim: coupon lookup + `isCouponValid`, product stock check, snapshot fields, `paidAmount` percentage/fixed branches and their "please select another product" guards, `orderStatus = cash ? placed : pending`, order create, Stripe coupon creation for card orders, JWT order token + success/cancel URLs, `usageCount += 1`, stock decrement, cart item removal, `orderCode = userName_nanoid(3)`, non-awaited email, response with/without `checkOutLink` (201).
- **Postman gate:** cash order, card order (Stripe test), no coupon / percentage / fixed coupon, coupon exceeding price, insufficient stock, cart cleanup check.

#### Step 8.3 — `fromCartToOrder`
- Same rules with cart subtotal, per-product snapshot loop, "your cart may include deleted products", cart cleared to `[]` + `supTotal = 0`.
- **Postman gate:** full-cart cash/card orders, mixed coupon types, stock and coupon usage checks.

#### Step 8.4 — `successPayment`, `cancelPayment`, `deliverOrder`, `getAllUserProducts`
- Preserve: `jwt.verify` token flow, `orderStatus: 'pending'` filter, zero-stock product deletion with the **`Brand/`** Cloudinary path (different from product controller), `confirmed` status; cancel → `canceled` + restock + coupon usage rollback + **delete order** (both actions); deliver status filter `$nin: ['deliverd','canceled','pending','rejected']`; history excludes canceled orders.
- **Postman gate:** success/cancel with signed tokens, tampered/expired token, deliver eligibility states, order history.

#### Step 8.5 — Order regression gate + commit `refactor(order): use-case services`.

#### Step 8.6 — Optional extraction: `OrderPricingService` (pure function for `paidAmount`) and `StripeCheckoutService` — only after 8.4 passes, so math remains provably identical.

---

### Phase 9 — Wishlist module (7 endpoints)

#### Step 9.1 — WishlistRepository + service for add/remove product/remove brand
- Preserve: create-on-first-use, duplicate detection by `toString()`, 404 messages, and saving full product/brand docs (not just ids).

#### Step 9.2 — Service for clear-all + getters
- Preserve: stale-reference pruning loops, populate/select strings, empty-list messages.

#### Step 9.3 — Thin controller + router + full Postman gate (7 endpoints).
#### Step 9.4 — Commit `refactor(wishlist): service/repository split`.

---

### Phase 10 — Reviews module (3 endpoints)

#### Step 10.1 — ReviewRepository + service
- Preserve: "you made review in this product" 403, delivered-order check (`orderStatus: 'deliverd'`, typo intentional), one review per user/product, rating average recalculation after create/update/delete (including `toFixed(2)` and current divide-by-zero behavior per D4), SuperAdmin delete-any branch, 401 unauthorized branch.

#### Step 10.2 — Thin controller + router + Postman gate
- Test: review before purchase (reject), after delivery (accept), duplicate, update, owner delete, SuperAdmin delete, average rating after each.

#### Step 10.3 — Commit `refactor(review): service/repository split`.
#### Step 10.4 — Cross-module check: product `rate` field after review changes (links Phase 5 + 10).

---

### Phase 11 — Cross-cutting finalization

#### Step 11.1 — Middleware DIP
- `authentication.js`: inject `TokenService` + `UserRepository`; keep bearer slicing, role check, refresh flow and its `200 { message: 'token refreshed', refreshedToken }` response; remove debug logs of token/secret/user (no API behavior change).
- `logOutMiddleware.js`: use injected `UserRepository`.
- `validation.js` / validation schemas: no behavior change; optionally re-export from `src/core/validation` via shims.

#### Step 11.2 — Full static audit
- Grep: no controller/service imports `DB/models` or `cloudinary`/`stripe`/`nodemailer` directly; services contain no `req`/`res`; every module has router/controller/service/repository; no duplicate Cloudinary code left; no unused imports (e.g. `subCategoryModel`/`brandModel` in `brand.controller.js`).

#### Step 11.3 — Naming cleanup (with shims)
- Fix typo filenames (`auth.setrvice.js` → `auth.service.js`, `user.reposatory.js` → `user.repository.js`, `subCategory,router.js` → `subCategory.router.js`) **only at the end**, keeping re-export shims at old paths so nothing external breaks. Same for `errorHandlig.js` → `errorHandling.js`, `handeller` → `handler`, `uplaod` → `upload`, `dicreament`/`increament` (keep route strings unchanged!).

#### Step 11.4 — Full Postman regression
- Run the complete 69-endpoint collection + snapshots from Step 0.1. Zero diffs except explicitly approved Decisions D1/D5.

#### Step 11.5 — Documentation
- Update `README.md` with the new layer structure, dependency injection map, and how to add a new module; archive `agents/behavior-contract.md` as the regression reference.

---

## 6. Decision gates (need your call before the relevant step)

**Confirmed so far:** D4 = preserve all legacy behavior; implementation order = follow this plan from Step 0.1. D1, D2, D5, D6, D7 still need your call when reached.

| ID | Issue | Current behavior | Recommendation | Needed before |
|---|---|---|---|---|
| **D1** | `UserService.getAllUsers` calls undefined `next` | WIP crashes/500 on empty user list | Restore intended `404 "no users found"` (documented deviation from broken baseline) | Step 4.2 |
| **D2** | `deleteMyAccount(req, res)` signature vs controller passing `req.user._id`; `CloudinaryOperations` `this`/`next` bugs | WIP crashes | Fix signatures/`this` to intended behavior | Step 1.4 / 4.5 |
| **D3** | `asyncHandler` converts unexpected errors to generic `500 "request Error"` | Genuine messages lost | Keep identical (do not "improve") | Step 1.1 |
| **D4** | Legacy bugs: inverted `if (deletedUser)` in `deleteUser`; cart stock decremented only on first add; `forEach(async ...)`; `arName = name` in `updateBrand`; `productsLength` undefined with empty filter query; review average division by zero; hard-coded `'ecommerce__'.length` vs `BEARERKEY` in logout | All part of current business behavior | **CONFIRMED BY USER: preserve everything.** Pure behavior-preserving refactor; bugs go to a separate future project. | Throughout |
| **D5** | Hard-coded Cloudinary credentials in `cloudinaryConfigration.js` | Works, but secrets in source | Move to env with current values as fallback | Step 1.5 |
| **D6** | Typo filenames/identifiers | Everything imports the typo names | Rename only at the end with shims; never rename route strings | Step 11.3 |
| **D7** | Card payment needs Stripe test mode / webhook simulation | Checkout links generated live | Confirm test keys and how to exercise success/cancel callbacks in Postman | Step 8.2 |

---

## 7. Definition of done (per step and overall)

- [ ] Postman snapshot for every touched endpoint matches baseline byte-for-byte in status + body (except approved decisions).
- [ ] Side effects verified: DB documents, Cloudinary folders, emails, Stripe test events, cron jobs.
- [ ] Controller contains no business rules; service contains no `req`/`res`; repository contains only persistence.
- [ ] All external dependencies injected via module composition root; no direct infra imports below the adapter layer.
- [ ] One commit per step; reviewed before the next step starts.
- [ ] Final full 69-endpoint regression passes and README documents the new architecture.

---

## 8. Implementation protocol for our working sessions

1. You say "start step X" (or approve a decision) — I implement **only** that step.
2. I show you the diff and list exactly which files changed/added/deleted.
3. You review and run the Postman checks listed in that step.
4. You say "approved, next step" — then, and only then, I start the following step.
5. If Postman drift appears, we stop, fix within the same step, and re-verify before moving on.
