# Tradly E-Commerce Backend — Business Logic, Flows, Functions, and File Structure

> **Purpose:** a code-level description of the current backend: what it does, how a request travels through it, every domain flow, the functions/classes involved, the data model, external integrations, and the complete folder/file tree.
>
> **Snapshot:** written from the checked-out working tree at `main` / commit `75d71eb` (`apply solid principals in user`). This checkout contains a **partially refactored User/Auth/Cloudinary WIP** that is already committed. The document describes the code **as it exists**, including incomplete or defective WIP paths; it does not silently “repair” them.
>
> **Companion documents:** `README.md` (product-facing overview), `agents/plan.md` (SOLID target and step order), `agents/behavior-contract.md` (verbatim observable behavior used for regression), `agents/implementation-roadmap.md` (execution state).
>
> **Golden rule:** all response strings, status codes, typos, query chains, Cloudinary paths, token payloads, schedules, and known bugs are part of the described behavior. Do not change them during refactors without an explicit approved decision.

---

## Table of contents

1. [System overview](#1-system-overview)
2. [Boot sequence and request pipeline](#2-boot-sequence-and-request-pipeline)
3. [Cross-cutting infrastructure](#3-cross-cutting-infrastructure)
4. [Module-by-module business logic and functions](#4-module-by-module-business-logic-and-functions)
5. [End-to-end lifecycle flows](#5-end-to-end-lifecycle-flows)
6. [Data model](#6-data-model)
7. [External systems and side effects](#7-external-systems-and-side-effects)
8. [Environment variables](#8-environment-variables)
9. [Preserved quirks and WIP caveats](#9-preserved-quirks-and-wip-caveats)
10. [Folder and file structure tree](#10-folder-and-file-structure-tree)
11. [How to use this document during the SOLID refactor](#11-how-to-use-this-document-during-the-solid-refactor)

---

## 1. System overview

Tradly is a bilingual (English + Arabic) e-commerce REST API built with **Node.js ES modules**, **Express 4**, **Mongoose 7**, and MongoDB. It exposes **69 endpoints across 11 domain modules**:

| # | Domain | Mount path | Endpoint count | Main files |
|---:|---|---|---:|---|
| 1 | Auth | `/auth` | 8 | `src/modules/auth/auth.router.js`, `auth.controller.js`, `auth.validationSchema.js`, `auth.setrvice.js` |
| 2 | User | `/user` | 7 | `src/modules/auth/user/user.router.js`, `user.controller.js`, `user.service.js`, `user.reposatory.js`, `user.validationSchema.js` |
| 3 | Products | `/products` | 9 | `src/modules/Products/product.router.js`, `product.controller.js`, `product.validationSchema.js` |
| 4 | Categories | `/categories` | 6 | `src/modules/categories/category.router.js`, `category.controller.js`, `category.validationSchema.js` |
| 5 | SubCategories | `/subcategories` | 6 | `src/modules/subCategories/subCategory.router.js`, `subCategory.controller.js`, `subCategory.validationSchema.js` |
| 6 | Brands | `/brands` | 6 | `src/modules/Brands/brand.router.js`, `brand.controller.js`, `brand.validationSchema.js` |
| 7 | Cart | `/cart` | 6 | `src/modules/cart/cart.router.js`, `cart.controller.js`, `cart.validationSchema.js` |
| 8 | Coupon | `/coupon` | 5 | `src/modules/coupon/coupon.router.js`, `coupon.controller.js`, `coupon.validationSchema.js` |
| 9 | Order | `/order` | 6 | `src/modules/order/order.router.js`, `order.controller.js`, `order.validationSchema.js` |
| 10 | Wishlist | `/wishlist` | 7 | `src/modules/wishlist/wishlist.router.js`, `wishlist.controller.js`, `wishlist.validationSchema.js` |
| 11 | Reviews | `/review` | 3 | `src/modules/reviews/review.router.js`, `review.controller.js`, `review.validationSchema.js` |

### 1.1 Business capabilities

- **Accounts:** registration, OTP email verification, password reset, sign-in, Google ID-token sign-in, access-token refresh, session/login state, logout.
- **Roles:** `User`, `Admin`, `SuperAdmin`; grouped as `available` (User+), `private` (Admin+), and `veryPrivate` (SuperAdmin only).
- **Catalog:** category → subcategory → brand → product hierarchy; bilingual slugs; discounts; virtual populated relations; filtering, sorting, regex search, pagination, OCR search, and visual image search.
- **Media:** Cloudinary upload/replacement/cleanup with custom IDs and nested folder paths.
- **Shopping:** cart with quantity and subtotal math, stock checks, wishlist for products and brands, coupons with validity windows and per-user usage limits.
- **Checkout:** cash-on-delivery or Stripe Checkout, signed success/cancel callback tokens, stock rollback, coupon usage rollback, order delivery lifecycle.
- **Trust:** only users with a `deliverd` order containing a product may review it; product average rating is recalculated after review changes.
- **Operations:** Nodemailer email, PDF invoice/QR helpers, and two `node-schedule` cron jobs.

### 1.2 Current architecture vs target architecture

**Current runtime shape**

```text
index.js
  → dotenv config
  → connectDB()
  → start cron jobs
  → bootstrap(app, express)
      → express.json() + cors()
      → mount 11 module routers
      → wildcard 404-ish handler
      → global error handler
  → app.listen()
```

Inside most modules the effective chain is:

```text
Router
  → authentication(roleSecurity.*)
  → logOutMiddleware
  → multerFunction / multerFunction2 (upload routes only)
  → validationCoreFunction(schema)
  → controller handler (usually asyncHandeller-wrapped)
  → Mongoose model / utils / external APIs
  → res.status(...).json(...)
```

**Target shape from `agents/plan.md`**

```text
router.js → controller.js → service.js → repository.js → DB/models
                 │              │
                 │              └── injected adapters: storage, mailer, token, OTP,
                 │                  OAuth, payment, coupon validator, image search,
                 │                  invoice, QR code
                 └── HTTP/DTO mapping only
```

The checked-out tree is mid-migration: `src/core/` exists; `src/modules/auth/user/` has a `UserController`, `UserService`, and `UserReposatory`; `src/services/cloudinaryService.js` exists; `src/modules/auth/auth.setrvice.js` is an empty/broken service stub. The other ten modules remain legacy controllers with inline business logic and direct model imports.

---

## 2. Boot sequence and request pipeline

### 2.1 `index.js`

1. Loads `dotenv` from `configs/.env` via `path.resolve('./configs/.env')`.
2. Creates the Express app.
3. Calls `changeCouponStatus()` and `removeNonConfirmedAccount()` from `src/utils/cron.js` **before** mounting routes. Starting the app therefore schedules jobs that mutate MongoDB.
4. Calls `bootstrap(app, express)` from `src/index.router.js`.
5. Logs the literal debug expression `console.log('omar_ashraf'.slice(4,5));` — prints `a`.
6. Starts the server on `parseInt(process.env.PORT) || 5000` and logs `running on .... ${parseInt(process.env.PORT)}`.

### 2.2 `src/index.router.js`

- Enables `express.json()` and `cors()`.
- Calls `connectDB()` from `DB/connection.js` during bootstrap.
- Mounts each module router at the paths listed in section 1.
- Registers a wildcard handler for every unmatched route:

```js
app.use('*', (req, res) => res.status(200).json({ message: 'in-valid routing' }));
```

- Registers `glopalErrorHandelling` last as the global error middleware.

> Note: the wildcard route returns **200**, not 404. That is intentional baseline behavior.

### 2.3 Role groups

Defined in `src/utils/systemRoles.js`:

| Group | Constant | Allowed roles |
|---|---|---|
| SuperAdmin only | `roleSecurity.veryPrivate` | `SuperAdmin` |
| Admin+ | `roleSecurity.private` | `Admin`, `SuperAdmin` |
| User+ | `roleSecurity.available` | `User`, `Admin`, `SuperAdmin` |

Public routes have neither `authentication` nor `logOutMiddleware`.

### 2.4 Authentication middleware

`src/middleware/authentication.js` exports `authentication(roles)`.

Request contract:

- Custom header: `bearertoken: <BEARERKEY><JWT>` — **not** `Authorization`.
- `process.env.BEARERKEY.length` determines how many characters are sliced off.
- `jwt.verify(token, process.env.TOKEN_SECRET)` decodes `{ id, ... }`.
- `userModel.findById(decoded.id)` loads the user.

Outcomes:

| Condition | Response |
|---|---|
| Missing `bearertoken` | `400 { message: 'not authenticated user' }` |
| User id not found | `404 { message: 'not founded user' }` |
| Role not in `roles` | `401 { message: 'unAuthorized to access this api' }` |
| `TokenExpiredError` **and** token found in `user.tokens` | Issue a fresh token: `{ email, id, isLoggedIn: true }`, `expiresIn: '23h'` (no `role`); if generation yields nothing → `400 token generation fail, payload canot be empty`; set `findUser.token = refreshedToken`, `await findUser.save()`, then `200 { message: 'token refreshed', refreshedToken }`. The new token is **not** pushed into `tokens`. |
| `TokenExpiredError` **and** token not found in `tokens` | `404 { message: 'wrong token' }` |
| Other verify/decrypt failure | `400 { message: 'invalid Token' }` |
| Outer `catch` | `500 { message: 'error in auth' }` |

The middleware currently logs the bearer token, prefix length, raw token, decoded JWT, user document, and error to the console. Those logs are HTTP-neutral but must be considered before removal.

Additional implementation details: `jwt.verify` is called twice; the expiry branch compares the error by string equality (`error == "TokenExpiredError: jwt expired"`) rather than `error.name`; the refresh token is stored in the singular `findUser.token` field even though the schema defines `tokens[]`; and a refresh response returns directly to the client without calling `next()` for the originally requested route.

### 2.5 Session guard

`src/middleware/logOutMiddleware.js` loads `userModel.findById(req.user._id)` and rejects logged-out/offline sessions:

```text
400 { message: 'this user has been logedOut' }
```

It is wrapped with `asyncHandeller`.

### 2.6 Validation

`src/middleware/validation.js` exports `validationCoreFunction(schema)` and `generalFields`.

- Validates only the request parts present on the schema: `body`, `headers`, `query`, `params`, `file`, `files`.
- Uses `{ abortEarly: false }`.
- Collects `validationResult.error.details` into `req.validationErrors`.
- Calls `next(new Error('', { cause: 400 }))`.
- Global handler then responds:

```json
{ "message": "validation Errors", "Errors": [ [ /* Joi details for body */ ], [ /* ... */ ] ] }
```

`Errors` is an **array of arrays**, one inner array per validated request part.

`generalFields._id` uses:

```js
Types.ObjectId.isValid(value) ? true : helper.message('invalid id')
```

Important exact validation messages include `emaile is required`, `this must be a string`, `enter a valid email structure`, `password is required`, `password must have at least one lowerCase charachter and 1 upperCase charachter and 1 special charachters and 1 number and at least consist of 8 charachters`, `repassword is required`, `password and repassword must be matched`, `at least 4 charachters required`, `at most 20 charachters required`, `phone is required`, `this is not complete or not correct phone number`, `age is required`, `at least 14 years old`, and `invalid id`.

### 2.7 Error handling

`src/utils/errorHandlig.js` exports `asyncHandeller` and `glopalErrorHandelling`.

**`asyncHandeller(fn)`**

```text
fn(req,res,next)
  └─ resolves → normal flow
  └─ rejects/throws
       → console.log(err)
       → if req.imagePath:
           cloudinary.api.delete_resources_by_prefix(req.imagePath)
           cloudinary.api.delete_folder(req.imagePath)
       → next(new Error('request Error', { cause: 500 }))
```

Expected business errors are normally raised **inside** the handler with `next(new Error(msg, { cause }))`; they bypass the wrapper's catch and keep their original message.

**`glopalErrorHandelling(err, req, res, next)`**

- If `req.validationErrors` exists: `res.status(err.cause || 500).json({ message: 'validation Errors', Errors: req.validationErrors })`.
- Otherwise: `res.status(err.cause || 500).json({ message: err.message })`.
- Unexpected failures therefore surface as `500 { message: 'request Error' }`.

### 2.8 Uploads and Cloudinary

`src/utils/allowedExtensions.js` exports `allowedEstensions` with:

- Images: `image/jpg`, `image/png`, `image/jpeg`, `image/gif`, `image/webp`, `image/avif`, `image/svg`, `image/tiff`, `image/bmp`, `image/heic`, `image/heif`, `image/octet-stream`, `application/octet-stream`.
- Videos: `video/mp4`.

`src/services/multerCloudinary.js` exports two factories:

| Factory | Storage | Used by |
|---|---|---|
| `multerFunction(allowed?)` | `multer.diskStorage({})` → OS temp path; `req.file.path` is uploaded to Cloudinary | profile picture, brand, category, subcategory, product writes |
| `multerFunction2(allowed?)` | `multer.diskStorage({ destination: './uploads', filename: file.originalname })` | OCR and visual product search, which read `./uploads/${req.file.originalname}` |

Both use a `fileFilter` that currently calls `cb(new Error('invalid extension', { cause: 400 }), false)` **and then** `cb(null, true)` for a disallowed MIME type (double callback, preserved quirk).

`src/utils/cloudinaryConfigration.js` configures Cloudinary with hard-coded credentials and exports the `v2` client as `cloudinary`. `src/services/cloudinaryService.js` adds `CloudinaryOperations` for custom-ID create/replace logic, but the current User WIP calls it in a broken way (see section 9).

`req.imagePath` is set after successful uploads so a later unexpected error can delete the partially created folder.

---

## 3. Cross-cutting infrastructure

### 3.1 Token payloads

| Issued by | Payload | Expiry | Secret | Notes |
|---|---|---|---|---|
| `signIn` | `{ email, id, isLoggedIn: true, role }` | `24h` | `TOKEN_SECRET` | Returned as `process.env.BEARERKEY + token`; pushed to `user.tokens`. |
| `loginWithGmail` (existing/new) | `{ email, id, isLoggedIn: true }` | `24h` | `TOKEN_SECRET` | No `role`; existing flow writes `user.token`, new flow writes `newUser.token`. |
| `authentication` refresh | `{ email, id, isLoggedIn: true }` | `23h` | `TOKEN_SECRET` | No `role`; replaces `findUser.token`; not pushed into `tokens`. |
| Order success/cancel | `{ orderId }` | none | `ORDER_TOKEN` | Embedded in `success_url` / `cancel_url` as `/${token}`. |

### 3.2 Pagination and filtering

- `paginationFunction({ page = 1, size = 10 })` returns `limit = Math.max(size, 1)` and `skip = (Math.max(page, 1) - 1) * limit`.
- `ApiFeatures` wraps a Mongoose query with `pagination()`, `search()`, `filters()`, and `sort()`.
- `filters()` ignores `sort`, `select`, `searchKey`, `size`, and `page`, then rewrites operator suffixes `gt`, `gte`, `lt`, `lte`, `eq`, `in`, `nin`, `neq`, `regex` into MongoDB `$...` operators.
- `search()` regexes `title`, `desc`, `arTitle`, and `arDesc` with `$options: 'i'`.

### 3.3 Email

`sendEmail({ from = process.env.EMAIL, to, subject, html, text, attachments = [] })` creates a Nodemailer transport:

```text
service: 'gmail'
port: 465
secure: true
auth: { user: process.env.EMAIL, pass: process.env.APPPASSWORD }
```

Call sites:

| Flow | Subject | Body | Awaited? |
|---|---|---|---|
| Signup | `e-commerce` | `success signUp , please virefy your email with otp` | No |
| OTP generation | `e-commerce` | `your OTP code is ${OTP}` | No |
| Order create (both variants) | `Order Confirmation` | `<h1>please find your invoice below</h1>` | Yes |

### 3.4 OTP

`generateOTPFunction()` calls `otp-generator.generate(6, { upperCaseAlphabets: false, specialChars: false })`.

### 3.5 Cron jobs

Started unconditionally from `index.js`.

1. `changeCouponStatus()` — `scheduleJob('* */60 * * * * *', ...)`:
   - Finds `couponModel.find({ couponStatus: 'Valid' })`.
   - For each coupon, if `moment(coupon.toDate).isBefore(moment())`, sets `couponStatus = 'Expired'`.
   - Always calls `await coupon.save()`.
   - Logs `hello`, the coupon list, and a per-coupon moment diagnostic.
2. `removeNonConfirmedAccount()` — `scheduleJob('*/5 * * * *', ...)`:
   - Deletes users where `isConfirmEmail: false` and `createdAt < now - 30 minutes`.

### 3.6 Documents and image utilities

- `qrCodeFunction({ data = '' })` returns `qrCode.toDataURL(JSON.stringify(data), { errorCorrectionLevel: 'H' })`.
- `createInvoice(invoice, pathVar)` builds a PDFKit A4 invoice with header, customer info, table, and footer; its `doc.pipe(fs.createWriteStream(...))` line is commented out, and call sites in order flows are commented out too.
- `preprocessImage` in the product controller uses Sharp; exact pipelines are documented in section 4.3.

### 3.7 Core WIP primitives

`src/core/` exists but is **not yet the dominant runtime path**.

| File | Export | Purpose / current behavior |
|---|---|---|
| `AppError.js` | `AppError` class + default | `constructor(message, cause)` extends `Error` and assigns `this.cause = cause`. |
| `asyncHandler.js` | `asyncHandler` + default | Newer wrapper: forwards `AppError` instances untouched; otherwise performs the same `req.imagePath` Cloudinary cleanup and forwards `500 request Error`. |
| `index.js` | re-exports | Re-exports the core primitives; current module routers still import `asyncHandeller` from `src/utils/errorHandlig.js`. |

---

## 4. Module-by-module business logic and functions

### Reading conventions

- Function and file names are reproduced **exactly**, including misspellings such as `asyncHandeller`, `unsupscribeEmail`, `dicreamentCounter`, `increamentquantity`, `subCategory,router.js`, `user.reposatory.js`, and `auth.setrvice.js`.
- “Wrapped” means the handler is passed through `asyncHandeller`; expected errors raised with `next(new Error(msg, { cause }))` keep their message, while unexpected rejections become `500 request Error`.
- The authoritative verbatim response/query register is `agents/behavior-contract.md`; this section adds the function inventory and explains how each flow is wired.

---

### 4.1 Auth — 8 endpoints

**Files:** `auth.router.js`, `auth.controller.js`, `auth.validationSchema.js`, plus the unused WIP `auth.setrvice.js`.

**Exported controller functions** (`auth.controller.js`): `signUp`, `generateOTP`, `confirmEmail`, `unsupscribeEmail`, `forgetPassword`, `resetPassword`, `signIn`, `loginWithGmail`. All are `asyncHandeller`-wrapped.

**Exported schemas** (`auth.validationSchema.js`): `signUpSchema`, `signInSchema`, `generateOTPSchema`, `confirmOTPSchema`, `resetPasswordSchema`.

**WIP class:** `AuthService` in `auth.setrvice.js` constructs a `UserReposatory` but has no methods; its import omits `.js`, so importing it would fail. It is not wired into `auth.router.js`.

| Endpoint | Chain | Success | Errors / side effects |
|---|---|---|---|
| `POST /auth/signup` | `validationCoreFunction(signUpSchema)` → `signUp` | `200 { message:'success', user }` | `400 password and repassword not matched`; `400 You are so young`; `409 user already exists or have the same phone number`. Checks `findOne({ $or:[{email},{phone}] })`, sets `userName = firstName + ' ' + lastName`, hashes with `bcryptjs.hashSync(password, parseInt(process.env.NUMOFHASH))`, creates user, fires non-awaited email `subject:'e-commerce'`, `text:'success signUp , please virefy your email with otp'`. |
| `POST /auth/signin` | `validationCoreFunction(signInSchema)` → `signIn` | `201 { message:'success', user, bearerToken }` | `404 user dosn’t exists` (curly apostrophe); `400 in-valid user data`; `400 this account has been deleted`; `400 you must confirm new account first`. Runs `findOneAndUpdate({email},{isLoggedIn:true},{new:true})` **before** `compareSync`; signs 24h token `{email,id,isLoggedIn:true,role}`; pushes to `user.tokens`; sets `status='online'`; saves; `bearerToken = process.env.BEARERKEY + token`. |
| `POST /auth/generateotp` | `validationCoreFunction(generateOTPSchema)` → `generateOTP` | `201 { message:'email founded and your OTP is generated', userId }` | `404 this user is not found`. Generates 6-char OTP, saves `user.OTP`, sends non-awaited email `your OTP code is ${OTP}`. |
| `POST /auth/confirmemail` | `validationCoreFunction(confirmOTPSchema)` → `confirmEmail` | `200 { message:'success' }` | `400 OTP is required`; `404 invalid OTP`; `400 you are already confirmed`. `findOne({ _id:id, OTP })`, sets `isConfirmEmail=true`, `OTP=null`, saves. |
| `POST /auth/unsubscribe` | `validationCoreFunction(confirmOTPSchema)` → `unsupscribeEmail` | `200 { message:'success' }` | `400 OTP is required`; `400 you are already confirmed , if you want to delete your account enter to your personal setting`; `404 invalid OTP`. Quirk: `findById(id).isConfirmEmail` without null guard; then `findOneAndDelete({ _id:id, OTP })`. |
| `POST /auth/forgetpassword` | `validationCoreFunction(confirmOTPSchema)` → `forgetPassword` | `200 { message:'success', user }` | `400 OTP is required`; `404 invalid OTP`; `400 you must confirm your email first`. Quirk: `findOne({ _id:id, OTP }).select('OTP')` then checks `isConfirmEmail == false` (undefined passes); saves. |
| `POST /auth/forgetpassword/:id` | `validationCoreFunction(resetPasswordSchema)` → `resetPassword` | `200 { message:'success' }` | `400 password and repassword is not matched` (“is”, unlike signup); `404 this user is not found or not have this OTP Code`. Hashes with `NUMOFHASH`, replaces password, clears OTP, saves. |
| `POST /auth/loginWithGmail` | no validation → `loginWithGmail` | Existing: `201 { message:'login done', userUpdated, bearerToken }`; new: `200 { message:'signed up and verified', newUser, bearerToken }` | `400 invalid email` when `email_verified` falsy. `OAuth2Client.verifyIdToken({ idToken, audience: CLIENT_ID })`; existing user lookup `{ email, provider:'GOOGLE' }`; new user object `{ firstName, lastName, userName:name, email, password:nanoid(6), provider:'GOOGLE', isConfirmEmail:true, phone:' ', role:'User' }`; 24h token without `role`; existing writes `token`, new writes `newUser.token`. |

---

### 4.2 User — 7 endpoints (partial service/repository WIP)

**Files:** `src/modules/auth/user/user.router.js`, `user.controller.js`, `user.service.js`, `user.reposatory.js`, `user.validationSchema.js`; shared `src/services/cloudinaryService.js`.

**Exports:**

- `UserController` class: `addProfilePicture(req,res)`, `getAllUsers(_req,res)`, `deleteMyAccount(req,res)`.
- `UserService` class: `addProfilePicture(req,res)`, `getAllUsers(res)`, `deleteMyAccount(req,res)`.
- `UserReposatory` class: `create`, `update`, `findOne`, `find`, `deleteOne`, `deleteMany`, `save`.
- Function handlers in `user.controller.js`: `deleteUser`, `updateProfile`, `getProfileInfo`, `searchForUsers`, `logOutUser` — all `asyncHandeller`-wrapped.
- `CloudinaryOperations` class: `checkFileUploaded`, `uplaodImages`, `imageCustomIdExist`, `imageCustomIdNotExist`, `deleteImage`.
- Schemas: `deleteUserSchema`, `updateUserSchema`.

| Endpoint | Chain | Success | Errors / side effects |
|---|---|---|---|
| `POST /user/profile_pic` | auth(available) → logout → `multerFunction(Images).single('profile_pic')` → `asyncHandeller(userController.addProfilePicture)` | WIP intent: `200 { message:'done', savedUser }` | `400 you must upload a photo` intended from `checkFileUploaded`. Current WIP: `uplaodImages` calls `imageCustomIdExist(...)` without `this`, so an unexpected error becomes `500 request Error`; `checkFileUploaded` also references undefined `next`. Cloudinary folder `PROJECT_FOLDER/Users/{customId}`; sets `user.customId`, `user.profile_pic`, `req.imagePath`, then saves. |
| `GET /user` | auth(veryPrivate) → logout → `userController.getAllUsers` (not wrapped) | `200 { message:'success', users }` | Source literal `403 no users found`, but `UserService.getAllUsers` calls undefined `next`, so an empty list currently produces an unhandled rejection. `repo.find()` → `userModel.find()` with no projection. |
| `DELETE /user` | auth(available) → logout → `validationCoreFunction(deleteUserSchema)` → `deleteUser` | `200 { message:'deleted success', deletedUser }` | `403 you not have permission to do this` for non-SuperAdmin with `?id=` or when target is SuperAdmin; `404 this user not founded` returned when `deletedUser` is **truthy** (inverted condition). Quirks: `findById(id).role`, then `findByIdAndDelete(id)`, then an unconditional `findByIdAndDelete(req.user._id)`; Cloudinary resources/folder deleted for `Users/{customId}`. |
| `PUT /user` | auth(available) → logout → `validationCoreFunction(updateUserSchema)` → `updateProfile` | `200 { message:'updated done', user }` | In source order: `400 this age not permited in our site`; `400 your age is same with your old one`; `400 this number is already used by you`; `400 this number is already used by another account`; `400 your first name is same with your old one`; `400 your last name is same with your old one`. Loads user, optionally checks `findOne({phone})`, saves. |
| `GET /user/profile` | auth(available) → logout → `getProfileInfo` | `200 { message:'success', profileData }` | Explicit errors: none. Query: `findById(req.user._id, '-password -token -OTP -isConfirmEmail -tokens')`. |
| `GET /user/search` | auth(private) → logout → `searchForUsers` | `200 { message:'success', users }` | `404 no users found`; `403 you not have permission to do this` for any non-SuperAdmin, including Admin. Regex over `email`, `firstName`, `lastName`, `gender` with `$options:'i'`; logs users. |
| `GET /user/logout` | auth(available) → logout → `logOutUser` | `200 { message:'success logging out' }` | Sets `status='offline'`, `isLoggedIn=false`; slices token with hard-coded `'ecommerce__'.length`; `user.tokens.splice(user.tokens.indexOf(token), 1)`; saves. |

**WIP caveats:** `UserController.deleteMyAccount` calls `this.userService.deleteMyAccount(req.user._id, res)` while `UserService.deleteMyAccount(req,res)` expects a request object; `UserService.getAllUsers` uses an undefined `next`; `CloudinaryOperations` has undefined `next` and a missing `this.`. These defects are documented, not fixed, by this description.

---

### 4.3 Products — 9 endpoints

**Files:** `product.router.js`, `product.controller.js`, `product.validationSchema.js`.

**Exported controller functions:** `addProduct`, `updateProduct`, `deleteProduct`, `getAllProducts`, `getOneProduct`, `searchProduct`, `filterProducts`, `searchProductWithTextFromImage`, `searchProductsWithImage` — all wrapped.

**Exported schemas:** `addProductSchema`, `updateProductSchema`, `deleteProductSchema`, `getOneProductSchema`, `searchProductSchema`, `getAllProductsSchema`.

**Internal helpers:** `preprocessImage(inputPath, outputPath, type)` (Sharp preprocessing; `type === 'text'` enables grayscale) and the OCR-local `cutStringAtNewline(text)` (substring before the first newline). **`getAllProductsSchema` is exported but not applied by any route.**

| Endpoint | Chain | Success | Errors / side effects |
|---|---|---|---|
| `POST /products` | auth(private) → logout → `multerFunction(Images).array('image',3)` → validation(`addProductSchema`) → `addProduct` | `201 { message:'product added successfully', product }` | `404 not founded category` / `not founded subcategory` / `not founded brand`; `400 not founded relation between this categories`; `400 please upload pictures`; `400 product not added , try again later`. Uses `slugify`, `priceAfterDiscount = Math.round(price - ((appliedDiscount||0)/100)*price)`, uploads 3 max to `Categories/{cat.customId}/Subcategory/{sub.customId}/Products/{nanoid()}`, sets `req.imagePath`, creates with `createdBy: req.user._id`, deletes uploaded resources on create failure. |
| `PUT /products` | auth(private) → logout → multer array → validation(`updateProductSchema`) → `updateProduct` | `200 { message:'updated success', product }` | `404 not founded product`; `403 you dont have permission to edit this product`; `404 not founded category/subcategory/brand`. Ownership: `createdBy != req.user._id && role != 'SuperAdmin'`. Three discount branches: discount+price, price-only using existing discount, discount-only using existing price. Replaces images with `delete_resources(publicIds)` and sets `updatedBy`. |
| `DELETE /products/:id` | auth(private) → logout → validation(`deleteProductSchema`) → `deleteProduct` | `200 { message:'deleted done', product }` | `404 this product is not founded`; `403 you dont have permission to delete this product`. Deletes with populate of `categoryId.customId`/`subCategoryId.customId`, removes resources + folder, then `reviewModel.deleteMany({productId:id})`. |
| `GET /products` | `getAllProducts` (wrapped, no validation) | `200 { message:'success', products }` | `404 no products founded`. With `page||size`: `.populate(categoryId 'name image', subCategoryId 'name image', brandId 'name logo').limit(limit).skip(skip).select('... appliedDiscount ...')`; otherwise same populate/select **without** `appliedDiscount`. |
| `GET /products/product/:id` | validation(`getOneProductSchema`) → `getOneProduct` | **`209`** `{ message:'success', product, coupons }` | `404 this product is not found`. Logs `process.env.SIGNETURE`; populates `Reviews`, `brandId`, `categoryId`, `subCategoryId`; if `req.user`, finds `couponModel.find({ 'couponAssignedtoUsers.userId': req.user._id })`; otherwise `coupons` is omitted from JSON. |
| `GET /products/search?searchKey=` | validation(`searchProductSchema`) → `searchProduct` | `200 { message:'success', products }` | `404 products not founded`. Regex over `title`/`desc`, same three populates and select string. |
| `POST /products/search` | `multerFunction2(Images).single('image')` → `searchProductWithTextFromImage` | `200 { message:'success', products, text }` | `404 no products founded of ${cutStringAtNewline(text)}`. Reads `./uploads/${originalname}`, writes `./uploads/preprocessed_${originalname}`; Sharp pipeline: `metadata()` → `resize({width: metadata.width > 1000 ? 1000 : metadata.width})` → `grayscale()` → `modulate({contrast:2})` → `median(3)` → `sharpen(2,1,1)` → `toFile`; Tesseract with `?imageLang=`; regex over `title`, `desc`, `arTitle`, `arDesc`; files are not deleted (commented out). |
| `POST /products/search-image` | `multerFunction2(Images).single('image')` → `searchProductsWithImage` | `200 { message:'success', products, text: data.name, numOfPages: Math.ceil(products.length / parseInt(30)) }` | `400 Please upload a photo`; `400 <data.error>` from classifier; `404 no products founded for ${data.name}`. Sharp pipeline: resize + `modulate({contrast:2})` + `median(3)` + `sharpen(4,2,2)` (no grayscale); `FormData` + `Blob` field `image`; `axios.post('https://a653-197-121-178-217.ngrok-free.app/predictTourismAPI', ...)`; maps predicted `data.name` to `subCategoryModel.findOne({ name: {$regex:data.name,$options:'i'} }).populate('Products', ...)`, with regex fallback. No auth/validation on this route. |
| `GET /products/filter` | `filterProducts` (wrapped, no validation) | `200 { message:'success', products, numOfPages: Math.ceil(productsLength.length / parseInt(req.query.size)) }` | `400 no products founded`; with no query keys `productsLength` stays undefined → unexpected `500 request Error`. With keys: two `ApiFeatures` chains (first with `.pagination()`, second only `.sort().filters().search()`); `filters()` maps `gt|gte|lt|lte|eq|in|nin|neq|regex` to `$...` and skips `sort/select/searchKey/size/page`. |

---

### 4.4 Categories — 6 endpoints

**Files:** `category.router.js`, `category.controller.js`, `category.validationSchema.js`.

**Exported controller functions:** `createCategory`, `updateCategory`, `deleteCategory`, `getAllCategories`, `getOneCategory`, `searchCategory` — all wrapped.

**Exported schemas:** `createCategorySchema`, `updateCategorySchema`, `deleteCategorySchema`, `getOneCategorySchema`, `searchCategorySchema`.

| Endpoint | Success | Errors / side effects |
|---|---|---|
| `POST /categories` | `201 { message:'added done', category }` | `400 this name is already exist please enter differnt name`; `400 please upload the category image`; `400 try again later , fail to add your category`. `$or` duplicate check on `name`/`arName`; `slugify`; `nanoid()`; upload to `Categories/{customId}`; sets `req.imagePath`; `destroy(public_id)` on failure. `createdBy` is **not** set here. |
| `GET /categories` | `200 { message:'success', categories }` | `404 not founded categories`; `find()`. |
| `GET /categories/category/:id` | `200 { message:'success', category }` | `404 not founded category`; populates `subCategories` and nested `Products` with `subCategoryId`/`brandId` selects and a long product select string. |
| `PUT /categories/:categoryId` | `200 { message:'updated done', category }` | `404 invalid category id or this category not found`; `403 you dont have permission to edit this category`; `400 please enter different name for this category`; `409 please enter a different category name , it is dublicated name`. Replaces image via `destroy(old public_id)` then upload; sets `updatedBy`; saves. |
| `DELETE /categories/:categoryId` | `200 { message:'deleted success', category }` | `404 this Category Not Found`; `403 you dont have permission to delete this category`. `findByIdAndDelete(...).populate('subCategories')` happens **before** permission check; deletes Cloudinary resources/folder, then `subCategoryModel.deleteMany({categoryId})` and `productModel.deleteMany({categoryId})`. |
| `GET /categories/search?searchKey=` | `200 { message:'success', categories }` | `404 categories not founded`; regex over `name`/`arName`. |

Create and update use auth(private) → logout → `multerFunction(Images).single('image')` → validation; delete uses auth(private) → logout → validation **without** multer; read routes are public.

---

### 4.5 SubCategories — 6 endpoints

**Files:** `subCategory,router.js` (comma in filename), `subCategory.controller.js`, `subCategory.validationSchema.js`.

**Exported controller functions:** `createSubCategory`, `updateSubCategory`, `deleteSubCategory`, `getSubCategories`, `getOneSubCategory`, `searchSubCategory` — all wrapped.

**Exported schemas:** `createSubCategorySchema`, `updateSubCategorySchema`, `deleteSubCategorySchema`, `getOneSubCategorySchema`, `searchSubCategorySchema`.

| Endpoint | Success | Errors / side effects |
|---|---|---|
| `POST /subcategories?categoryId=` | `201 { message:'addad done', subCategory }` | `400 invalid categoryId`; `409 this name is already exist , enter another name ` (trailing space); `400 please upload a category image`; `400 try again later`. Uploads to `Categories/{category.customId}/Subcategory/{customId}`; sets `createdBy`. |
| `PUT /subcategories?subCategoryId=&categoryId=` | `200 { message:'upbated done', subCategory }` | `404 this subCategory is not found`; `403 you dont have permission to edit this subCategory`; `404 this category is not found`; `400 new name is must different to the previuos name`. Can reassign category; replaces image in nested folder; sets `updatedBy`. |
| `DELETE /subcategories/:subCategoryId` | `200 { message:'deleted successfully', subCategory }` | `404 this subcategory Not found`; `403 you dont have permission to delete this subCategory`. Deletes with populate of `categoryId.customId`, `Brands`, nested `Products`; `delete_resources_by_prefix` only (**no `delete_folder`**); `productModel.deleteMany({subCategoryId})`. |
| `GET /subcategories` | `200 { message:'success', subCategories }` | `404 not founded subCategories`; populates `categoryId` with `slug image`. |
| `GET /subcategories/subCategory/:id` | `200 { message:'succeess', subCategory }` | `404 not founded subCategory`; populates `categoryId` and nested `Products` with `brandId`. |
| `GET /subcategories/search?searchKey=` | `200 { message:'success', SubCategories }` | `404 SubCategories not founded`; regex over `name`/`arName`. |

---

### 4.6 Brands — 6 endpoints

**Files:** `brand.router.js`, `brand.controller.js`, `brand.validationSchema.js`.

**Exported controller functions:** `addBrand`, `updateBrand`, `deleteBrand`, `getAllBrands`, `getOneBrand`, `searchBrand` — all wrapped.

**Exported schemas:** `addBrandSchema`, `updateBrandSchema`, `deleteBrandSchema`, `getOneBrandSchema`, `searchBrandSchema`.

| Endpoint | Success | Errors / side effects |
|---|---|---|
| `POST /brands` | `201 { message:'added done', brand }` | `400 this brand has been added before, add new brands`; `400 please upload the logo of the brand`; `400 brand not added , try again later`. `$or` duplicate check; `slugify`; upload to `Brands/{customId}`; `createdBy: req.user._id`; `destroy` on failure. |
| `PUT /brands?brandId=` | `200 { message:'updated done', brand }` | `404 not founded brand`; `403 you dont have permission to edit this brand`; `409 this brand is already founded , please enter new name`. Ownership check; slug updates; **quirk:** `brand.arName = name` (assigns `name`); replaces logo; sets `updatedBy`. |
| `DELETE /brands/:brandId` | `200 { message:'deleted done', brand }` | `404 not founded brand`; `403 you dont have permission to delete this brand`. **Quirk:** `brandModel.findOne(brandId)` with string arg; `deleteOne({_id:brandId})`; `productModel.deleteMany({brandId})`; Cloudinary prefix + folder cleanup. |
| `GET /brands` | `200 { message:'success', brands }` | `404 not founded brands`; `.select('name slug logo subCategoryId categoryId')`. |
| `GET /brands/brand/:id` | `200 { message:'success', brand }` | `404 not founded brand`; populates virtual `Products` with a product select string. |
| `GET /brands/search?searchKey=` | `200 { message:'success', brands }` | `404 brands not founded`; `$or` regex on `name`/`arName`; `.select('name arName slug arSlug logo subCategoryId categoryId')`. |

### 4.6.1 Catalog validation, ordering, and model-specific details

These details qualify the condensed catalog tables and are part of the preserved behavior.

**Route ordering.** `GET /categories/category/:id`, `GET /subcategories/subCategory/:id`, and `GET /brands/brand/:id` are declared before their module's `GET /search`. Therefore `/categories/search`, `/subcategories/search`, and `/brands/search` are captured as `:id = 'search'`, fail the ObjectId validator, and return a `400 validation Errors` response before the intended search controller runs. Product `GET /products/search` is not shadowed because its competing detail route is `/products/product/:id`.

**Joi surface vs controller surface.**

- Category `createCategorySchema` and `updateCategorySchema` define only `name` in `body` with `.options({ presence: 'required' })`. Controllers still read `arName` and call `slugify(arName)`; an image-only or `arName`-only category update cannot pass validation without also sending `name`.
- Subcategory `createSubCategorySchema` requires `name`, `arName`, and query `categoryId`. `updateSubCategorySchema` requires body `name` plus query `subCategoryId` and `categoryId`, so `arName`-only or image-only updates cannot pass validation. Reassigning `categoryId` changes the DB relation but does not migrate existing Cloudinary folders.
- Brand `addBrandSchema`/`updateBrandSchema` define only `name`; controllers still use `arName` for duplicate checks and slugs. Brand `getAllBrands`, `getOneBrand`, and `searchBrand` select `subCategoryId categoryId` even though `brandModel` has neither field.
- Product `addProductSchema` requires `title`, `arTitle`, `desc`, `arDesc`, `price`, `stok`, and query `categoryId`/`subCategoryId`, with optional `brandId`, `appliedDiscount`, `colors`, `sizes`. `updateProductSchema` requires query `productId`, allows the other body fields optionally, and does **not** revalidate the relation between a changed `categoryId` and `subCategoryId`. Product updates set `updatedBy`, replace all images when files are sent, and do not set `req.imagePath`; create/delete do set `req.imagePath` for wrapper cleanup.

**`ApiFeatures` details used by `GET /products/filter`.** `sort()` replaces commas with spaces before calling `.sort()`. `filters()` strips `sort`, `select`, `searchKey`, `size`, and `page`, then rewrites `gt|gte|lt|lte|eq|in|nin|neq|regex` into `$`-prefixed Mongo operators and applies `.find(filters)`; there is no field whitelist. `search()` always builds an `$or` regex over `title`, `desc`, `arTitle`, and `arDesc` using `new String(searchKey)`, so a request with other query keys but no `searchKey` matches the literal `"undefined"`. With keys, the controller executes the query twice (paginated results plus an unpaginated count query); `numOfPages` uses `parseInt(req.query.size)`, which is `NaN` when `size` is absent. The filtered branch's select omits `appliedDiscount`; the no-query branch includes it.

**Catalog model specifics.** `categoryModel` has virtuals `subCategories`, `Products`, and `Brands`. `subCategoryModel` has virtuals `Brands` and `Products` and requires `createdBy`. `brandModel` has virtual `Products` and requires `createdBy`; it has no `categoryId`/`subCategoryId`. `productModel` requires `createdBy`, `categoryId`, and `subCategoryId`; `brandId` is optional, `brandId` removal is not supported by `updateProduct`, and `rate` is an undefaulted `Number`. All four models enable `toJSON.virtuals` and `toObject.virtuals` with `timestamps: true`.

### 4.7 Cart — 6 endpoints

**Files:** `cart.router.js`, `cart.controller.js`, `cart.validationSchema.js`.

**Exported controller functions:** `addToCart`, `removeFromCart`, `increamentCounter`, `dicreamentCounter`, `deleteCart`, `getUserCart` — all wrapped.

**Exported schemas:** `addToCartSchema`, `removeFromCartSchema`, `increamentCounterSchema`, `dicreamentCounterSchema`.

| Endpoint | Success | Errors / side effects |
|---|---|---|
| `POST /cart` | New cart: `200 { message:'done', cart }`; existing: `200 { message:'done', newCart }` | `400 invalid product or not suitable product quantity`; `400 this quantity not available now the available quantity is ${myProduct.stok}` (from a `forEach` callback). Checks `findOne({_id:productId, stok:{$gte:quantity}})` and `cartModel.findOne({userId}).lean()`. Existing cart merges quantity and `totalProductPrice += quantity * priceAfterDiscount`, recomputes `supTotal` by re-fetching every product, then `findOneAndUpdate(...,{new:true})`. New cart `create(...)` and **`stok -= quantity` only here**. |
| `DELETE /cart` | `200 { message:'removed', newCart }` | `404 this product has been removed from data`; `404 this user cart is empty`; `not founded product for remove it` (no cause → 500). `products.forEach(async ...)` splices and subtracts `findProduct.priceAfterDiscount * product.quantity`; saves and `findOneAndUpdate`. |
| `PUT /cart/increamentquantity` | `200 { message:'done', newCart }` | `400 invalid product or not suitable product quantity`; `not founded cart for this user` (no cause → 500); `400 this quantity not available now the available quantity is ${myProduct.stok}`. `quantity || 1`; `forEach(async ...)` increments quantity, `supTotal`, `totalProductPrice`; logs new quantity. |
| `PUT /cart/dicreamentquantity` | `200 { message:'done', newCart }` | `not founded cart for this user` (no cause → 500); `400 invalid product or not suitable product quantity`; `invalid quantity` (no cause → 500); `400 you removed your product from cart`. Looks up cart before product; if new quantity `<0` error, `==0` splice + error, otherwise decrement and subtract totals. |
| `DELETE /cart/deletecart` | `200 { message:'cart deleted success' }` | `404 cart is empty`; `404 this product has been removed from data` (inside `map(async ...)`, may not reach outer response). Removes cart with `findOneAndDelete({userId})`, then restocks each product by `+= product.quantity` and saves. |
| `GET /cart` | Normal: `200 { message:'success', cartProducts, supTotal, _id }`; all refs stale: `200 { message:'your cart is empty' }` | `400 your cart is empty` when no cart document. Prunes stale product refs (`splice`, `supTotal -= totalProductPrice`), saves, then `find({_id:{$in:ids}}).populate(brandId 'name logo').select('title colors sizes price priceAfterDiscount brandId images categoryId subCategoryId')`; builds `{product, quantity, totalProductPrice}` in **product-query order**, not cart order. |

All cart routes use auth(available) → logout; all except `GET /cart` have validation middleware.

---

### 4.8 Coupon — 5 endpoints

**Files:** `coupon.router.js`, `coupon.controller.js`, `coupon.validationSchema.js`, plus `src/utils/couponValidation.js`.

**Exported controller functions:** `createCoupon`, `updateCoupon`, `deleteCoupon`, `getAllAssignedCoupons`, `getAllCoupons` — all wrapped.

**Exported schemas:** `createCouponSchema`, `updateCouponSchema`, `deleteCouponSchema`.

**Validator:** default export `isCouponValid({ couponCode, userId })` returns `true` or `{ msg }`. Messages: `please enter a valid coupon`; `coupon has expired`; `coupon dosn’t started yet` (curly apostrophe); `this user not assigned for this coupon` (also `notAssigned:true`); `exceed the max usage for this coupon`.

| Endpoint | Success | Errors / side effects |
|---|---|---|
| `POST /coupon` | `200 { message:'success', coupon }` | `409 duplicate couponeCode`; `400 select if the coupon is percentage or fixed amount`; `400 please select a valid date range for this coupon`; `400 enter a valid from date and`; `400 the end date should be greater than start date ` (trailing space); `400 coupon not created`. Enforces exactly one of `isFixedAmount`/`isPercentage`, `fromDate > now-24h`, `toDate > fromDate`; creates `couponAssignedtoUsers:[{ userId:req.user._id, maxUsage:3 }]`, `createdBy:req.user._id`. |
| `PUT /coupon/:id` | `200 { message:'success', findCoupon }` | Exact branches: `404 this coupon not founded`; `400 duplicate couponeCode enter a different one`; `400 enter a new coupon Amount`; `400 enter a new or a valid from date and to date`; `400 the end date should be greater than start date `; `400 the end date and start date should be greater than this day`; `400 enter a new from date`; **`501 the end date should be greater than start date and start date from this day`**; `400 enter a new or valid to date`; **`501 the end date should be greater than start date and greater than this day and start date from this day`**; `400 the end date should be greater than this day`. Quirk: duplicate check uses `findOne(couponCode)` (string) rather than an object filter. |
| `DELETE /coupon/:id` | `200 { message:'deleted done' }` | `404 this coupon is not founded`; `400 this coupon do not created by this Admin`. Loads current user and coupon; if `user.role == 'Admin' && user._id.toString() != findCoupon.createdBy.toString()` rejects; SuperAdmin bypasses; `findByIdAndDelete(id)`. |
| `GET /coupon` | `200 { message:'success', coupons }` | `404 this user not have a coupon`; `find({ 'couponAssignedtoUsers.userId': req.user._id })`. |
| `GET /coupon/allcoupons` | `200 { message:'success', coupons }` | `404 no founded coupons for this Admin` (Admin with none); `404 no founded coupons` (SuperAdmin with none). Admin → `find({createdBy:user._id})`; otherwise `find()`. |

Write routes use auth(private) → logout → validation; `GET /coupon` uses auth(available); `GET /coupon/allcoupons` uses auth(private).

---

### 4.9 Order — 6 endpoints

**Files:** `order.router.js`, `order.controller.js`, `order.validationSchema.js`.

**Exported controller functions:** `createOrder`, `fromCartToOrder`, `successPayment`, `cancelPayment`, `deliverOrder`, `getAllUserProducts` — all wrapped.

**Exported schemas:** `orderProductSchema`, `orderCartSchema`, `successPaymentSchema`, `cancelPaymentSchema`, `deliverOrderSchema`.

**Shared helpers:** `isCouponValid`, `paymentCoreFunctions`, `sendEmail`, `jwt.sign/verify`, `Cloudinary`, `nanoid`, `qrCodeFunction`, `createInvoice` (last two commented out at call sites).

| Endpoint | Success | Errors / side effects |
|---|---|---|
| `POST /order/:productId` | `201 { message:'done', order }` cash; card adds `checkOutLink: orderSession.url` | `400 <coupon validation msg>`; `404 invalid product please check your quantity`; `400 please select another product` for discount > price; `400 order not created`. Steps: coupon lookup/select/validate; product `findOne({_id, stok:{$gte:quantity}})`; snapshot `productId, quantity, title, price:priceAfterDiscount, finalPrice:priceAfterDiscount*quantity, images`; `supTotal=finalPrice`; percentage `supTotal - (supTotal*couponAmount)/100`; fixed `supTotal - couponAmount`; status `cash ? 'placed' : 'pending'`; order create; card Stripe coupon creation + signed order token in success/cancel URLs + Checkout Session with EGP `unit_amount: price*100`; `usageCount += 1`; `stok -= quantity` with non-awaited `productExist.save()`; cart item splice; `orderCode = ${userName}_${nanoid(3)}`; awaited email `Order Confirmation`. |
| `POST /order/orderallcartproducts/:cartId` | same `201` shapes as O1 | `400 please fill your cart first`; `400 <coupon validation msg>`; `400 please select another cart or add additional products`; `404 your cart may include deleted products`; `400 order not created`. Loads cart by id; `supTotal = cart.supTotal`; per-product snapshots via `findById`; order object has **no `productId`**; same Stripe/token/URL flow; `usageCount` incremented with `for...of`; each product `stok -= quantity` and awaited `save()`; cart emptied to `[]`/`supTotal=0`; same invoice/email/response. |
| `PATCH /order/successorder?token=` | `200 { message:'confirmed', order }` | `400 invalid orderId`; token failure → `500 request Error`. `jwt.verify(token, ORDER_TOKEN)` → `{orderId}`; finds order with `orderStatus:'pending'`; products with `stok:0` populated by brand/category/subcategory `customId`; deletes those products and Cloudinary resources/folder at `Categories/{cat}/Subcategory/{sub}/**Brand**/{brand}/Products/{customId}`; sets `orderStatus='confirmed'`; saves. |
| `PATCH /order/cancelorder?token=` | `200 { message:'canceled', order }` | `400 invalid orderId`; `404 this coupon is not founded`; token failure → `500 request Error`. Finds any order by id; sets `orderStatus='canceled'` and saves; restocks each product; decrements coupon `usageCount` if `couponId`; **then `orderModel.deleteOne({_id:orderId})`**; returns in-memory order. |
| `PATCH /order/deliverorder?orderId=` | `200 { message:'order deliverd successfully', order }` | `404 invalid order`; unexpected → `500 request Error`. `findOneAndUpdate({_id, orderStatus:{$nin:['deliverd','canceled','pending','rejected']}}, {orderStatus:'deliverd'}, {new:true})`; same zero-stock deletion and `Brand/` Cloudinary path as success. |
| `GET /order` | `200 { message:'success', orders }` | `404 you don’t have orders history` (curly apostrophe). `find({ userId, orderStatus:{$ne:'canceled'} })`. |

Order routes O1/O2 use auth(available) → logout → validation; O3/O4 are public with validation; O5 uses auth(private) → logout → validation; O6 uses auth(available) → logout. Stripe success/cancel URLs are literally:

```text
https://tradly-front.vercel.app/#/payment-success/${token}
https://tradly-front.vercel.app/#/payment-cancel/${token}
```

---

### 4.10 Wishlist — 7 endpoints

**Files:** `wishlist.router.js`, `wishlist.controller.js`, `wishlist.validationSchema.js`.

**Exported controller functions:** `addtoWishlist`, `removeProductFromWishlist`, `removeBrandFromWishlist`, `removeAllWishlistProducts`, `removeAllWishlistBrands`, `getAllWishlistProducts`, `getAllWishlistBrands` — all wrapped.

**Exported schemas:** `addToWishlistSchema`, `removeProductFromWishlistSchema`, `removeBrandFromWishlistSchema`.

| Endpoint | Success | Errors / side effects |
|---|---|---|
| `POST /wishlist?productId=&brandId=` | First: `201 { message:'wishlist created successfully', wishlist }`; existing: `200 { message:'added success', userWishlist }` | `404 this product has been deleted`; `404 this brand has been deleted`; `400 wishlist not created`; `409 this Product already added to wishlist one time` (capital P); `409 this brand already added to wishlist one time`. Pushes **full documents** from `findById`, not bare ids; duplicate check uses `toString()`. |
| `PATCH /wishlist/removeproduct/:productId` | `200 { message:'product removed successfully', userWishlist }` | `404 you do not have a wishlist`; `select product to remove it` (no cause → 500); `404 not founded product to remove it`; `400 invalid product id`. Compares length before/after splice loop; saves. |
| `PATCH /wishlist/removebrand/:brandId` | `200 { message:'brand removed successfully', userWishlist }` | `404 you do not have a wishlist`; `select brand to remove it` (no cause → 500); `404 not founded brands to remove it`; `400 invalid brand id`. Same length-check pattern on `brands`; saves. |
| `PATCH /wishlist/removeallproducts` | `200 { message:'products removed successfully' }` | `404 you do not have a wishlist to remove from it`; `400 no products to remove it`; sets `products=[]`, saves. |
| `PATCH /wishlist/removeallbrands` | `200 { message:'brands removed successfully' }` | `404 you do not have a wishlist to remove from it`; `400 no brands to remove it`; sets `brands=[]`, saves. |
| `GET /wishlist/products` | `200 { message:'success', wishlistProducts }` | `404 you may not have a wishlist or not have products in it`; `400 products may be deleted`. Prunes stale refs with `findById`, saves; `find({_id:{$in:wishlist.products}}).select('title colors sizes price priceAfterDiscount brandId images categoryId subCategoryId').populate(brandId/categoryId/subCategoryId)`. |
| `GET /wishlist/brands` | `200 { message:'success', wishlistBrands }` | `404 you may not have a wishlist or not have brands in it`; `400 brands may be deleted`. Prunes stale refs with `brandModel.findById`, saves; `find({_id:{$in:wishlist.brands}}).select('name logo')`. |

All wishlist routes use auth(available) → logout; mutation routes use the corresponding validation schema.

---

### 4.11 Reviews — 3 endpoints

**Files:** `review.router.js`, `review.controller.js`, `review.validationSchema.js`.

**Exported controller functions:** `addReview`, `updateReview`, `deleteReview` — all wrapped.

**Exported schemas:** `addReviewSchema`, `updateReviewSchema`, `deleteReviewSchema`.

| Endpoint | Success | Errors / side effects |
|---|---|---|
| `POST /review?productId=` | `201 { message:'review done success', review, product }` | `403 you made review in this product`; `400 you should buy product first`; `400 review not created please try again`. Duplicate `findOne({productId,userId})`; required delivered order `orderModel.findOne({ userId, 'products.productId':productId, orderStatus:'deliverd' })`; creates review; recalculates `product.rate = Number(sumOfRates / reviews.length).toFixed(2)`. |
| `PUT /review/:reviewId` | `200 { message:'review updated success', review }` | `404 not founded review`; `404 this product has been removed from data`; `400 enter new comment`; `400 enter new Rate`. Owner-only `findOne({_id:reviewId, userId:req.user._id})`; optional updates; same rating recalculation. |
| `DELETE /review/:reviewId` | `200 { message:'delete successfully' }` for owner and SuperAdmin branches | `404 this review not founded`; `400 this product is deleted`; `401 you not authorized to delete this`. Loads review, product, user; SuperAdmin may delete others; both branches use `findByIdAndDelete(reviewId,{new:true})` and recalc rating. Zero-review division yields `"NaN"`/`"Infinity"` strings, preserved. |

All review routes use auth(available) → logout → validation.

---

## 5. End-to-end lifecycle flows

### 5.1 Account and session lifecycle

```mermaid
flowchart TD
    A[POST /auth/signup] --> B[OTP email, not awaited]
    B --> C[POST /auth/generateotp]
    C --> D[POST /auth/confirmemail]
    D --> E[POST /auth/signin]
    E --> F[bearertoken = BEARERKEY + JWT, 24h, role included]
    F --> G[Protected route: authentication(roles) -> logOutMiddleware]
    G --> H{Token expired?}
    H -- token in user.tokens --> I[200 token refreshed, 23h, no role]
    H -- token not in tokens --> J[404 wrong token]
    G --> K[GET /user/logout]
    K --> L[status=offline, isLoggedIn=false, token removed from tokens]
```

Password reset branches from the same account record:

```text
POST /auth/forgetpassword  → validate OTP → success { message:'success', user }
POST /auth/forgetpassword/:id → OTP + password + repassword → bcrypt hash → password replaced
```

Google sign-in bypasses OTP:

```text
POST /auth/loginWithGmail
  → OAuth2Client.verifyIdToken({ idToken, audience: CLIENT_ID })
  → email_verified false → 400 invalid email
  → existing { email, provider:'GOOGLE' } → 201 login done
  → otherwise create user with password nanoid(6), provider GOOGLE,
    isConfirmEmail true, phone ' ', role User → 200 signed up and verified
```

### 5.2 Catalog and media lifecycle

```text
Admin creates Category (image → Categories/{customId})
  → Admin creates SubCategory with categoryId
      (image → Categories/{category.customId}/Subcategory/{customId})
        → Admin creates Product with categoryId + subCategoryId (+ optional brandId)
            (up to 3 images → Categories/{cat.customId}/Subcategory/{sub.customId}/Products/{customId})
              → Public shopper lists/searches/filters/gets product detail
              → Admin updates product (optional image replacement + discount math)
              → Admin deletes product (images + folder + orphan reviews removed)
          → Admin deletes SubCategory (images removed, products cascade-deleted)
      → Admin deletes Category (folder + subcategories + products removed)

Admin creates Brand (logo → Brands/{customId})
  → Brand can be attached to products
  → Admin deletes Brand (logo/folder removed, products cascade-deleted)
```

Cloudinary cleanup rules differ by operation: product/subcategory deletion uses `delete_resources_by_prefix` without a folder delete for subcategories, while category/brand deletion also calls `delete_folder`. Order zero-stock cleanup uses a distinct path containing `Brand/`.

### 5.3 Cart to order lifecycle

```mermaid
flowchart TD
    A[POST /cart] --> B[find product with stok >= quantity]
    B --> C[create cart: stock decremented]
    B --> D[existing cart: merge line, recompute supTotal, stock NOT decremented]
    C --> E[GET /cart]
    D --> E
    E --> F{checkout choice}
    F -->|POST /order/:productId| G[single-product order]
    F -->|POST /order/orderallcartproducts/:cartId| H[cart order]
    G --> I{coupon?}
    H --> I
    I -->|percentage| J[paidAmount = supTotal - supTotal*percent/100]
    I -->|fixed| K[paidAmount = supTotal - couponAmount]
    I -->|none| L[paidAmount = supTotal]
    J --> M{cash or card}
    K --> M
    L --> M
    M -->|cash| N[orderStatus = placed]
    M -->|card| O[orderStatus = pending + Stripe Checkout URL]
    O --> P[PATCH /order/successorder?token=]
    P --> Q[orderStatus = confirmed; delete zero-stock products]
    O --> R[PATCH /order/cancelorder?token=]
    R --> S[status canceled + restock + coupon rollback + delete order]
    N --> T[PATCH /order/deliverorder?orderId=]
    Q --> T
    T --> U[orderStatus = deliverd; delete zero-stock products]
    U --> V[POST /review?productId= allowed]
```

### 5.4 Coupon lifecycle

```text
Admin POST /coupon
  → exactly one of isPercentage / isFixedAmount
  → fromDate >= now - 24h, toDate > fromDate
  → assign creator with maxUsage 3
  → cron marks Valid coupons Expired after toDate

User GET /coupon → coupons assigned to req.user._id
Admin GET /coupon/allcoupons → own coupons; SuperAdmin → all coupons

Order checkout
  → isCouponValid checks existence, Expired status/date, not-started,
    assignment, and maxUsage <= usageCount
  → paidAmount applies percentage or fixed discount
  → usageCount += 1
Card cancel → usageCount -= 1
```

### 5.5 Review lifecycle

```text
User POST /review?productId=
  → reject if review already exists (403 you made review in this product)
  → require an order with orderStatus 'deliverd' containing product
  → create review with rate 1..5
  → recalc product.rate = Number(sum/length).toFixed(2)

User PUT /review/:reviewId
  → owner-only lookup
  → optional new comment/rate
  → recalc product.rate

User DELETE /review/:reviewId
  → owner OR SuperAdmin
  → delete review
  → recalc product.rate
```

With zero reviews, the current recalculation can produce `"NaN"` or `"Infinity"` strings; this is preserved.

### 5.6 Background maintenance lifecycle

```text
App start
  ├─ changeCouponStatus()   → every 60 seconds → Valid coupons past toDate become Expired
  └─ removeNonConfirmedAccount() → every 5 minutes → stale unconfirmed users deleted
```

---

## 6. Data model

All models live under `DB/models/` and are plain Mongoose schemas unless noted.

| Model | File | Key fields / relationships |
|---|---|---|
| User | `userModel.js` | `firstName`, `lastName`, `userName`, unique `email`/`phone`, `password`, optional `age` (min 14), `gender` enum `male`/`female`/`not selected`, `role`, `OTP`, `isLoggedIn`, `isConfirmEmail`, `profile_pic { secure_url, public_id }`, `customId`, `status` enum `online`/`offline`, `tokens[]`, `provider` enum `GOOGLE`. There is **no** declared singular `token` field, no `isDeleted` field, no pre-save password hook, and no virtual `Orders`. |
| Category | `categoryModel.js` | bilingual `name`/`arName`, `slug`/`arSlug`, `image { secure_url, public_id }`, `customId`, `createdBy`/`updatedBy`/`deletedBy`, virtuals `subCategories`, `Products`, and `Brands`. |
| SubCategory | `subCategoryModel.js` | bilingual name/slug, `image`, `categoryId → Category`, `customId`, required `createdBy`, audit refs, virtuals `Brands` and `Products`. |
| Brand | `brandModel.js` | bilingual name/slug (`arSlug` is not unique), `logo`, `customId`, required `createdBy`, audit refs, virtual `Products`; **no** `categoryId`/`subCategoryId` fields exist even though some selects reference them. |
| Product | `productModel.js` | bilingual title/desc/slug, `colors[]`, `sizes[]`, `price`, `appliedDiscount`, `priceAfterDiscount`, `stok`, `customId`, images `{secure_url, public_id}`, optional `brandId`, required `categoryId`/`subCategoryId`, required `createdBy`, `updatedBy`/`deletedBy`, undefaulted `rate`, virtual `Reviews`. |
| Cart | `cartModel.js` | `userId`, `products[] { productId, quantity, totalProductPrice }`, `supTotal`, timestamps. |
| Coupon | `couponModel.js` | `couponCode`, `couponAmount`, `isPercentage`, `isFixedAmount`, `fromDate`, `toDate`, `couponStatus`, `couponAssignedtoUsers[] { userId, maxUsage, usageCount }`, audit refs. No `customId`; `couponAmount` declares `type` twice (`Number`, then `String`). |
| Order | `orderModel.js` | `userId`, `products[]` snapshots (`productId`, `quantity`, `title`, `price`, `finalPrice`, images), `supTotal`, `couponId`, `paidAmount`, `address`, `phoneNumbers[]`, `orderStatus` enum `pending`/`confirmed`/`placed`/`on way`/`deliverd`/`canceled`/`rejected`, `paymentMethod` enum `cash`/`card`, `updatedBy`/`canceledBy`/`reason`, timestamps. `city` and `state` are validated by Joi but are **not** declared in the schema. |
| Review | `reviewModel.js` | `userId`, `productId`, `reviewRate` (1–5, enum), `reviewComment`, timestamps. |
| Wishlist | `wishlistModel.js` | `userId`, `products[] → Product`, `brands[] → Brand`, timestamps. |

`DB/connection.js` exports `connectDB()`, which awaits `mongoose.connect(process.env.CONNECTION_DBURL_CLOUD)`, logs `DB connected` on success, and logs `error in connect to DB .... ${err}` on failure.

---

## 7. External systems and side effects

| System | Used by | Details |
|---|---|---|
| MongoDB | All modules | Mongoose models; `connectDB()` at startup; cron jobs mutate documents. |
| Cloudinary | Auth/user media and all catalog writes | Hard-coded config; custom-ID folders; upload, destroy, delete by prefix, delete folder; cleanup on unexpected errors. |
| Stripe | Order create flows | `STRIPE_SECRET_KEY`; creates Stripe coupons (`percent_off` or `amount_off` + `currency: 'EGP'`) and Checkout Sessions with EGP line items. |
| Gmail SMTP | Auth + orders | Nodemailer, port 465, secure, `EMAIL`/`APPPASSWORD`. |
| Google Identity | `loginWithGmail` | `OAuth2Client.verifyIdToken` with `CLIENT_ID` audience. |
| Axios / external classifier | `POST /products/search-image` | Hard-coded ngrok endpoint `https://a653-197-121-178-217.ngrok-free.app/predictTourismAPI`. |
| Tesseract.js + Sharp | `POST /products/search` | OCR language from `?imageLang=`; preprocessing pipeline. |
| PDFKit + qrcode | Order invoice helpers | Present but commented out in order flows. |
| node-schedule + moment | Cron | Coupon expiry and unverified-account cleanup. |

---

## 8. Environment variables

Only names are listed here; values remain in the ignored `configs/.env`.

| Variable | Used for |
|---|---|
| `PORT` | HTTP port; default `5000` |
| `CONNECTION_DBURL_CLOUD` | MongoDB connection string |
| `TOKEN_SECRET` | Access/refresh JWT signing and verification |
| `BEARERKEY` | Prefix length sliced by `authentication` |
| `ORDER_TOKEN` | Signed success/cancel order JWT |
| `NUMOFHASH` | bcrypt hash rounds |
| `CLIENT_ID` | Google OAuth audience |
| `EMAIL` | Nodemailer user and default sender |
| `APPPASSWORD` | Nodemailer password |
| `PROJECT_FOLDER` | Root of all Cloudinary folder paths |
| `STRIPE_SECRET_KEY` | Stripe client |
| `SIGNETURE` | Logged in product detail flow |

Cloudinary API key/secret/cloud name are currently hard-coded in `src/utils/cloudinaryConfigration.js`, not read from env. `DBCONNECTIONLINK` exists in `configs/.env` but is not referenced by code; `SIGNETURE` is referenced in `product.controller.js` but is absent from the current `.env`.

---

## 9. Preserved quirks and WIP caveats

### 9.1 Preserved legacy quirks (D4)

| # | Quirk | Location |
|---:|---|---|
| 1 | `GET /products/product/:id` returns status **209** | Products |
| 2 | Typos: `added done`, `addad done`, `upbated done`, `succeess`, `deliverd`, `coupon`, `suTotal` | Catalog/order |
| 3 | `brand.arName = name` during update | Brands |
| 4 | `findOne(brandId)` / `findOne(couponCode)` instead of `findById` / object filter | Brands, Coupon |
| 5 | Inverted `if (deletedUser)` returns `404 this user not founded` on a successful delete | User |
| 6 | Logout slices with hard-coded `'ecommerce__'.length` while auth uses `BEARERKEY.length` | User |
| 7 | `forgetPassword` selects only `OTP` but checks `isConfirmEmail` | Auth |
| 8 | `unsupscribeEmail` reads `findById(id).isConfirmEmail` with no null guard | Auth |
| 9 | Stock is decremented only when a cart is first created | Cart |
| 10 | `forEach(async ...)` / `map(async ...)` callbacks call `next()` but the outer handler still responds | Cart, Order |
| 11 | `GET /products/filter` with no query keys leaves `productsLength` undefined → 500 | Products |
| 12 | Hard-coded ngrok classifier URL and `parseInt(30)` for `numOfPages` | Products |
| 13 | Order zero-stock Cloudinary path includes an extra `Brand/` segment | Order |
| 14 | Cancel order both marks `canceled` and deletes the document | Order |
| 15 | `sendEmail` is not awaited in signup/OTP, awaited in orders | Auth/Order |
| 16 | `productExist.save()` is not awaited in single-product order | Order |
| 17 | Review average `toFixed(2)` with zero reviews yields `"NaN"`/`"Infinity"` | Reviews |
| 18 | Coupon update branches with `cause: 501` | Coupon |
| 19 | Multer `fileFilter` double `cb()` and debug logs | Uploads |
| 20 | Debug `console.log` of tokens, secrets, users, and query diagnostics | Global |
| 21 | Order history excludes `orderStatus: 'canceled'` | Order |
| 22 | Admin-only coupon deletion by `createdBy`; Admin user search restricted to SuperAdmin in controller | Coupon/User |
| 23 | `GET /categories/search`, `/subcategories/search`, and `/brands/search` are shadowed by earlier `/:id` routes and fail ObjectId validation | Catalog routers |
| 24 | `ApiFeatures.search()` matches the literal `"undefined"` when other filter keys are present without `searchKey` | Product filter |
| 25 | `city`/`state` are accepted by order Joi schemas but absent from `orderModel`; singular `user.token` and `user.isDeleted` are used by code but absent from `userModel` | Order/User models vs code |

### 9.2 WIP-specific caveats on this checkout

These files are part of the committed partial refactor and contain defects that are **not** the intended clean baseline:

| File | Current issue | Practical effect |
|---|---|---|
| `src/modules/auth/auth.setrvice.js` | Empty `AuthService`; import `"./user/user.reposatory"` lacks `.js` | Load-time `ERR_MODULE_NOT_FOUND` if imported; currently not imported by the router. |
| `src/modules/auth/user/user.service.js` | `getAllUsers` calls undefined `next` with `403 no users found`; `deleteMyAccount(req, res)` signature does not match controller call `deleteMyAccount(req.user._id, res)` | Empty user list or delete-my-account path can fail. |
| `src/services/cloudinaryService.js` | `checkFileUploaded` uses undefined `next`; `uplaodImages` calls `imageCustomIdExist` without `this` | Profile picture upload reaches `500 request Error`. |
| `src/services/multerCloudinary.js` | Dead `MulterServices` class remains | No runtime effect. |
| `src/index.router.js` | Imports `./modules/auth/user/user.router.js`; original `src/modules/user/*` files are absent on this commit | `/user` behavior comes from the WIP module. |
| `src/modules/auth/user/user.router.js` | Passes `userController.addProfilePicture` and `userController.getAllUsers` as unbound methods | The `this.userService` access inside those methods can lose its receiver. |
| `DB/models/userModel.js` vs auth code | Code reads/writes singular `user.token` and checks `user.isDeleted`; schema defines `tokens[]` and has no `isDeleted` field | Refresh/Google flows and deleted-account checks operate on fields outside the declared schema. |
| `src/modules/auth/user/user.controller.js` | `logOutUser` uses `user.tokens.splice(user.tokens.indexOf(token), 1)` with no `-1` guard | If the token is absent from `tokens`, the last token is removed. |

These are tracked by decisions D1/D2 in `agents/implementation-roadmap.md`; they must not be silently treated as desired behavior during a behavior-preserving refactor.

---

## 10. Folder and file structure tree

### 10.1 Exact tree

Excludes `node_modules`, `.git`, and the contents of `uploads/`; secret values in `configs/.env` are intentionally not shown.

```text
.
├── .gitignore
├── README.md
├── description.md
├── agents/
│   ├── behavior-contract.md
│   ├── implementation-roadmap.md
│   └── plan.md
├── cld-sample-4.jpeg
├── configs/
│   └── .env                         (exists; values redacted)
├── DB/
│   ├── connection.js
│   └── models/
│       ├── brandModel.js
│       ├── cartModel.js
│       ├── categoryModel.js
│       ├── couponModel.js
│       ├── orderModel.js
│       ├── productModel.js
│       ├── reviewModel.js
│       ├── subCategoryModel.js
│       ├── userModel.js
│       └── wishlistModel.js
├── eng.traineddata
├── index.js
├── package.json
├── package-lock.json                (present; ignored by .gitignore)
├── src/
│   ├── core/
│   │   ├── AppError.js
│   │   ├── asyncHandler.js
│   │   └── index.js
│   ├── index.router.js
│   ├── middleware/
│   │   ├── authentication.js
│   │   ├── logOutMiddleware.js
│   │   └── validation.js
│   ├── modules/
│   │   ├── auth/
│   │   │   ├── auth.controller.js
│   │   │   ├── auth.router.js
│   │   │   ├── auth.setrvice.js     (typo filename, WIP stub)
│   │   │   ├── auth.validationSchema.js
│   │   │   └── user/
│   │   │       ├── user.controller.js
│   │   │       ├── user.reposatory.js (typo filename)
│   │   │       ├── user.router.js
│   │   │       ├── user.service.js
│   │   │       └── user.validationSchema.js
│   │   ├── Brands/
│   │   │   ├── brand.controller.js
│   │   │   ├── brand.router.js
│   │   │   └── brand.validationSchema.js
│   │   ├── Products/
│   │   │   ├── product.controller.js
│   │   │   ├── product.router.js
│   │   │   └── product.validationSchema.js
│   │   ├── cart/
│   │   │   ├── cart.controller.js
│   │   │   ├── cart.router.js
│   │   │   └── cart.validationSchema.js
│   │   ├── categories/
│   │   │   ├── category.controller.js
│   │   │   ├── category.router.js
│   │   │   └── category.validationSchema.js
│   │   ├── coupon/
│   │   │   ├── coupon.controller.js
│   │   │   ├── coupon.router.js
│   │   │   └── coupon.validationSchema.js
│   │   ├── order/
│   │   │   ├── order.controller.js
│   │   │   ├── order.router.js
│   │   │   └── order.validationSchema.js
│   │   ├── reviews/
│   │   │   ├── review.controller.js
│   │   │   ├── review.router.js
│   │   │   └── review.validationSchema.js
│   │   ├── subCategories/
│   │   │   ├── subCategory,router.js (comma in real filename)
│   │   │   ├── subCategory.controller.js
│   │   │   └── subCategory.validationSchema.js
│   │   └── wishlist/
│   │       ├── wishlist.controller.js
│   │       ├── wishlist.router.js
│   │       └── wishlist.validationSchema.js
│   ├── services/
│   │   ├── cloudinaryService.js
│   │   └── multerCloudinary.js
│   └── utils/
│       ├── allowedExtensions.js
│       ├── apiFeatures.js
│       ├── cloudinaryConfigration.js
│       ├── couponValidation.js
│       ├── cron.js
│       ├── email.js
│       ├── errorHandlig.js
│       ├── generateOTP.js
│       ├── pagination.js
│       ├── payment.js
│       ├── pdfKit.js
│       ├── qrCode.js
│       └── systemRoles.js
├── uploads/                         (folder exists; contents omitted)
└── vercel.json
```

### 10.2 Root configuration files

| File | Purpose |
|---|---|
| `package.json` | ESM project `graduationproject@1.0.0`; `start` = `nodemon index.js`; `postinstall` installs Linux x64 Sharp; Node engine `26.15.0`; dependencies listed in section 7. |
| `vercel.json` | Vercel v2 config: builds `./index.js` with `@vercel/node`; routes `/(.*)` to `/`. |
| `.gitignore` | Ignores `node_modules`, `/configs/.env`, `package-lock.json`. |
| `configs/.env` | Runtime secrets; names documented in section 8. |
| `cld-sample-4.jpeg` | Header logo used by the commented PDF invoice helper. |
| `eng.traineddata` | Tesseract trained-data asset present at repo root. |
| `uploads/` | Destination for `multerFunction2`; OCR/visual search writes original and `preprocessed_` copies here. |
| `agents/` | Refactoring plan, behavior contract, and implementation roadmap. |

`package.json` dependencies: `axios`, `bcryptjs`, `cloudinary`, `cors`, `dotenv`, `express`, `google-auth-library`, `joi`, `jsonwebtoken`, `moment`, `mongoose`, `multer`, `nanoid`, `node-schedule`, `nodemailer`, `nodemon`, `otp-generator`, `pdfkit`, `qrcode`, `sharp`, `slugify`, `stripe`, `tesseract.js`.

### 10.3 Router inventory

| Mount | Router file | Routes |
|---|---|---:|
| `/auth` | `src/modules/auth/auth.router.js` | 8 |
| `/user` | `src/modules/auth/user/user.router.js` | 7 |
| `/products` | `src/modules/Products/product.router.js` | 9 |
| `/categories` | `src/modules/categories/category.router.js` | 6 |
| `/subcategories` | `src/modules/subCategories/subCategory,router.js` | 6 |
| `/brands` | `src/modules/Brands/brand.router.js` | 6 |
| `/cart` | `src/modules/cart/cart.router.js` | 6 |
| `/wishlist` | `src/modules/wishlist/wishlist.router.js` | 7 |
| `/order` | `src/modules/order/order.router.js` | 6 |
| `/coupon` | `src/modules/coupon/coupon.router.js` | 5 |
| `/review` | `src/modules/reviews/review.router.js` | 3 |
| **Total** | 11 module routers | **69** |

The global wildcard `app.use('*', ...)` is not counted in the 69.

---

## 11. How to use this document during the SOLID refactor

1. **Before touching a module**, read its section in `agents/behavior-contract.md` together with section 4 here.
2. **Move code verbatim first** into `service.js` / `repository.js`; only structure should change.
3. Keep routers at their existing paths with the exact middleware order.
4. Keep every string, status code, query chain, Cloudinary path, token payload, and side-effect timing from this document.
5. Use `node --check` and import smoke tests for static verification.
6. The user runs Postman; never claim API verification that you did not perform.
7. Update `agents/implementation-roadmap.md` only with the approved status protocol; do not mark a step `[x]` without explicit `APPROVE`.

---

**End of document.**
