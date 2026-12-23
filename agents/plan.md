# Refactoring Plan — OOP + SOLID (Repository → Service → Controller)

> Scope: structural refactor only. **Business logic, validation schemas, routes, status codes, messages and response shapes stay identical.** The only defaults changed are naming/wiring. Flagged bugs (section 9) are NOT fixed unless explicitly approved.

## 0. Rules of the target architecture

- **Repository** (one per model, in its module folder): the only layer that touches Mongoose. Extends a shared `BaseRepository` for CRUD; domain queries (populate/select/filter) live as named methods on the specific repository so Mongoose details never leak into services.
- **Service** (class per module): all business logic. Dependencies injected through the constructor (repositories + shared services). Never touches `req`, `res` or `next`. Returns plain result objects (e.g. `{ message, user }`), throws `new AppError(message, statusCode)`.
- **Controller** (class per module): thin. Reads inputs (`req.body`, `req.query`, `req.params`, `req.user`, `req.file(s)`), calls one service method, and **returns the HTTP response** (`return res.status(code).json(result)`). Methods written as async arrow class fields so routers can pass them without losing `this`.
- **Router**: instantiates the controller, keeps the exact existing middleware chain (authentication → logOutMiddleware → multer → validation). Validation schemas untouched.
- **Shared services** live in `src/services/<concern>/<concern>.service.js`.
- **Constants** live in `src/constants/`.
- **Errors**: `src/core/AppError.js` + `src/core/asyncHandler.js` + `src/middleware/globalErrorHandler.js`. Nothing else.
- **API contract frozen**: same paths, methods, middleware, status codes (including `209` in `getOneProduct` and `501` in `updateCoupon`), messages and response field names.
- Naming standardized while rewiring imports:
  - `auth.setrvice.js` → `auth.service.js`
  - `user.reposatory.js` → `user.repository.js`
  - `subCategory,router.js` → `subCategory.router.js`

## 1. Current state audit

### Reference pattern (intended)
- `src/core`: `AppError`, `asyncHandler`.
- `src/services`: `CloudinaryOperations`, `MulterServices`, `PaymentService`/`StripePayment`, `Invoice`, `ApiFeatures`.
- `src/modules/auth/user`: `UserReposatory` + `UserService` + `UserController`.

### Half-finished / broken reference files (fix first)
- `auth.controller.js` still fully procedural; `auth.setrvice.js` is an empty class; `auth.router.js` imports old controller.
- `user.controller.js` mixes a partial class with old exported functions of the same names. `user.router.js` uses both. `user.service.js` calls undefined `next` in `getAllUsers`; `deleteMyAccount` returns nothing; services still call `res.status().json()` instead of returning results.
- `CloudinaryOperations`: `checkFileUploaded` calls undefined `next`; `uplaodImages` calls `imageCustomIdExist`/`imageCustomIdNotExist` without `this`; returns user-specific `profile_pic` key (not reuseable); `deleteImage` takes `req` only to set `req.imagePath`.
- `MulterServices`: `multerLocal` uses undefined `this.fileFilter`; `createFileUpload` passes `{ filter, storage }` instead of `{ fileFilter, storage }`; `createFileFilter` calls `cb` twice on error.
- `services/api/apiFeature.service.js` imports non-existent `./pagination.js` and exposes `.ORMQuery` while `product.controller` reads `.mongooseQuery`; the working one is `utils/apiFeatures.js`.
- `services/Invoice/invoice.service.js` is a broken partial port of `utils/pdfKit.js` (`generateTableRow` called without `this`, wrong arguments, wrong signatures).
- `core/asyncHandler.js` imports `utils/cloudinaryConfigration.js`; `utils/errorHandlig.js` is the duplicate it was meant to replace.

### Untouched procedural controllers (rewrite all)
`auth`, `auth/user` (half), `categories`, `subCategories`, `Brands`, `Products`, `coupon`, `cart`, `order`, `reviews`, `wishlist`. They import models and `cloudinary` directly, contain all business logic, call `next(new Error(...))` and write responses themselves.
Also procedural: `middleware/authentication.js`, `middleware/logOutMiddleware.js` (query `userModel` directly).

### `utils` inventory (13 files, 53 imports across `src`)
- Services in disguise: `email`, `generateOTP`, `qrCode`, `payment`, `couponValidation`, `cron`, `pdfKit`, `apiFeatures`, `pagination`.
- Infrastructure/config: `cloudinaryConfigration` (hardcoded credentials — security issue), `allowedExtensions`, `systemRoles`.
- Already replaced by core: `errorHandlig`.
- Also `DB/models/userModel.js` imports `src/utils/systemRoles.js` — update after moving constants.

## 2. Target folder structure

```
src/
  core/
    AppError.js
    asyncHandler.js
    index.js
  constants/
    systemRoles.js
    allowedExtensions.js
  middleware/
    authentication.js
    logOutMiddleware.js
    validation.js              (unchanged)
    globalErrorHandler.js      (from utils/errorHandlig.js)
  repositories/
    base.repository.js
  services/
    api/apiFeature.service.js
    cloudinary/cloudinary.config.js
    cloudinary/cloudinary.service.js
    email/email.service.js
    fileUpload/multer.service.js
    invoice/invoice.service.js
    otp/otp.service.js
    payment/payment.service.js
    qrCode/qrCode.service.js
    cron/cron.service.js
    coupon/couponValidation.service.js
    image/imageProcessing.service.js
    image/imageRecognition.service.js
    auth/hashing.service.js
    auth/token.service.js
    auth/googleAuth.service.js
  modules/
    auth/
      auth.repository?           → NOT needed (UserRepository is in auth/user)
      auth.service.js
      auth.controller.js
      auth.router.js
      auth.validationSchema.js   (unchanged)
      user/
        user.repository.js
        user.service.js
        user.controller.js
        user.router.js
        user.validationSchema.js (unchanged)
    categories/  category.repository.js, category.service.js, category.controller.js, category.router.js, schema
    subCategories/ subCategory.repository.js, subCategory.service.js, subCategory.controller.js, subCategory.router.js, schema
    Brands/      brand.repository.js, brand.service.js, brand.controller.js, brand.router.js, schema
    Products/    product.repository.js, product.service.js, product.controller.js, product.router.js, schema
    coupon/      coupon.repository.js, coupon.service.js, coupon.controller.js, coupon.router.js, schema
    cart/        cart.repository.js, cart.service.js, cart.controller.js, cart.router.js, schema
    wishlist/    wishlist.repository.js, wishlist.service.js, wishlist.controller.js, wishlist.router.js, schema
    reviews/     review.repository.js, review.service.js, review.controller.js, review.router.js, schema
    order/       order.repository.js, order.service.js, order.controller.js, order.router.js, schema
```

`DB/models/*` untouched except `userModel.js` constant import. `uploads/`, `configs/` untouched.

## 3. Shared foundation (Phase 0)

### 3.1 Core
- `src/core/AppError.js`: keep `class AppError extends Error { constructor(message, cause) { super(message); this.cause = cause; } }`; export named + default.
- `src/core/asyncHandler.js`: remove `utils/cloudinaryConfigration.js` import; inject/import new `cloudinary.config.js` (or a small cleanup helper). Keep behavior: `AppError` forwarded untouched; unexpected errors logged, `req.imagePath` cleaned from Cloudinary, generic 500 `Error('request Error', { cause: 500 })`. Keep both named and default export.
- `src/middleware/globalErrorHandler.js`: move `glopalErrorHandelling` from `utils/errorHandlig.js` verbatim (validation errors branch + `err.cause || 500`).

### 3.2 Constants
- `src/constants/systemRoles.js`: move `systemRoles` + `roleSecurity` unchanged; update `DB/models/userModel.js` import and all routers.
- `src/constants/allowedExtensions.js`: move `allowedEstensions` map unchanged.

### 3.3 Base repository
- `src/repositories/base.repository.js`: `class BaseRepository { constructor(model) { this.model = model; } create(data), find(filter), findOne(validator), findById(id), update(validator, data), findByIdAndUpdate(id, data, opts), findOneAndUpdate(validator, data, opts), findOneAndDelete(validator), findByIdAndDelete(id), deleteOne(validator), deleteMany(validator), save(doc), countDocuments(filter), aggregate(...) }`. Generic only; no business logic.

### 3.4 Shared services (replace `utils`)
- **Cloudinary** `services/cloudinary/cloudinary.config.js`: reads `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET` from env with `v2 as cloudinary` config. Flag old hardcoded keys as a security fix (no logic change).
- **CloudinaryOperations** `services/cloudinary/cloudinary.service.js`:
  - `assertFileUploaded(file)` throws `new AppError('you must upload a photo', 400)` (not `next`).
  - `uploadImage(data, file, folderPath)` → if `data.customId` exists delete old prefix and upload into existing folder, else generate `nanoid` customId; returns `{ secure_url, public_id, customId }` (generic, not `profile_pic`); sets `req.imagePath` equivalent via returned `folder` path or an explicit argument (controller/asyncHandler concern) — keep `req.imagePath` contract by returning `folderPath` and letting the controller/service set it only if needed.
  - `uploadImages(data, files, folderPath)` for product arrays; returns array of `{ secure_url, public_id }` plus `customId`/folder.
  - `deleteByPublicIds(publicIds)`, `deleteResourcesByPrefix(prefix)`, `deleteFolder(prefix)`, `deleteFolderAndResources(prefix)`.
  - `deleteImage(data, folderPath)` uses `data.customId` and the fixed folder logic.
  - Keep exact folder paths per module (`PROJECT_FOLDER/Users/<customId>`, `.../Brands/<customId>`, `.../Categories/<customId>`, `.../Categories/<catCustomId>/Subcategory/<subCustomId>`, `.../Products/<customId>`).
- **MulterServices** `services/fileUpload/multer.service.js`: fix `multerLocal` (use the generated `fileFilter`), fix `createFileUpload` to `multer({ fileFilter, storage })`, fix `createFileFilter` to `return cb(new Error(...), false)` on reject and `cb(null, true)` on accept (no double callback), use `AppError` for failures. API stays `multerCloudinary(allowed).single/array(...)` and `multerLocal(allowed)`.
- **EmailService** `services/email/email.service.js`: from `utils/email.js`; `class EmailService { constructor() { this.transporter = nodemailer.createTransport({...same gmail options}); } async sendEmail({from, to, subject, html, text, attachments = []} = {}) { ... } }`. Same defaults/env.
- **OtpService** `services/otp/otp.service.js`: `generate()` from `utils/generateOTP.js` (same options: 6 digits, no upperCase, no special chars).
- **QrCodeService** `services/qrCode/qrCode.service.js`: `generate({ data = '' } = {})` from `utils/qrCode.js` (same `errorCorrectionLevel: 'H'`, JSON.stringify). Keep even if currently unused.
- **Payment** `services/payment/payment.service.js`:
  - Add coupon helpers to `StripePayment`: `createCoupon({ isPercentage, couponAmount })` → `stripe.coupons.create({ percent_off })` or `{ amount_off: amount * 100, currency: 'EGP' }` (exact current logic), and `createCheckoutSession({ ... })` / `processPayment` preserving the current data mapping. Expose `createOrderSession(...)` helpers via `PaymentService`.
  - Do NOT use `utils/payment.js` anywhere. Order passes its already-built fields; payment service performs the call.
- **Invoice** `services/Invoice/invoice.service.js`: merge `utils/pdfKit.js` + existing partial class into one correct `Invoice` class. Methods: `generateHeader()`, `generateCustomerInformation()`, `generateInvoiceTable()`, `generateFooter()`, `generateTableRow(y, item, description, unitCost, quantity, lineTotal)` with `this.`, `generateHr(y)`, `formatCurrency()`, `formatDate()`, `createInvoice()` returning the doc/stream. Keep layout/coordinates/text verbatim. (Used in order once uncommented; keep commented usage untouched.)
- **CouponValidator** `services/coupon/couponValidation.service.js`: `class CouponValidator { constructor(couponRepository = new CouponRepository()) } async validate({ couponCode, userId }) { ...same logic returning true | { msg, notAssigned? }... } }`. Services in order translate non-true result into `AppError(result.msg, 400)` exactly as before.
- **CronService** `services/cron/cron.service.js`: `class CronService { constructor(couponRepository = new CouponRepository(), userRepository = new UserRepository()) {} changeCouponStatus() {...} removeNonConfirmedAccount() {...} }` with exact same schedules/strings/logic. Update root `index.js` to instantiate and call both.
- **ApiFeatures** `services/api/apiFeature.service.js`: single canonical class. Fix import; either internal pagination calculation or `services/api/pagination.service.js` — fold `pagination.js` logic (`limit = Math.max(size,1)`, `skip = (Math.max(page,1)-1)*limit`) directly into `pagination()`. Expose read-only getter `mongooseQuery` (alias to internal query) so `product.controller`-style code works, and update service usage to one consistent name. `search()` keeps `title/desc/arTitle/arDesc` regex `$options:'i'`; `sort()`; `filters()` with excluded keys and `$` replacement exactly as before. Delete `utils/apiFeatures.js`, `utils/pagination.js`, broken `ORMQuery` variant.
- **ImageProcessingService** `services/image/imageProcessing.service.js`: move `preprocessImage(inputPath, outputPath, type)` (sharp logic: metadata width >1000 ? 1000 : width, grayscale for `text`, modulate contrast 2, median 3, sharpen(2,1,1) vs sharpen(4,2,2)) and `cutStringAtNewline(inputString)` from `product.controller`. Also can wrap `Tesseract.recognize`.
- **ImageRecognitionService** `services/image/imageRecognition.service.js`: move axios POST to the ngrok `/predictTourismAPI` endpoint + FormData/Blob construction + error extraction `data.error`.
- **Auth helpers**:
  - `services/auth/hashing.service.js`: `hash(password)`, `compare(password, hash)` wrapping bcryptjs with `parseInt(process.env.NUMOFHASH)`.
  - `services/auth/token.service.js`: `sign(payload, secret, options)`, `verify(token, secret)` wrapping `jsonwebtoken`, used by auth, user, authentication middleware, and order (ORDER_TOKEN).
  - `services/auth/googleAuth.service.js`: `verifyIdToken(idToken)` with `OAuth2Client` and `audience: process.env.CLIENT_ID` returning payload.

## 4. Shared module refactor pattern (example)

```js
// modules/example/example.repository.js
import BaseRepository from "../../repositories/base.repository.js";
import exampleModel from "../../../DB/models/exampleModel.js";

export class ExampleRepository extends BaseRepository {
  constructor() { super(exampleModel); }
  async findWithRelations(id) { return this.model.findById(id).populate([...]); } // domain query only
}

// modules/example/example.service.js
import { AppError } from "../../core/index.js";
import { ExampleRepository } from "./example.repository.js";

export class ExampleService {
  constructor() { this.repo = new ExampleRepository(); this.cloud = new CloudinaryOperations(); }
  async getOne(id) {
    const item = await this.repo.findById(id);
    if (!item) throw new AppError("not found", 404);
    return { message: "success", item };
  }
}

// modules/example/example.controller.js
import { asyncHandler } from "../../core/index.js";
import { ExampleService } from "./example.service.js";

export class ExampleController {
  constructor() { this.exampleService = new ExampleService(); }
  getOne = asyncHandler(async (req, res) => {
    const result = await this.exampleService.getOne(req.params.id);
    return res.status(200).json(result);
  });
}

// modules/example/example.router.js
const controller = new ExampleController();
router.get("/:id", authentication(roleSecurity.available), validationCoreFunction(schema), controller.getOne);
```

Every module follows this exact shape: repository → service (returns result / throws `AppError`) → controller (returns the response) → router.

## 5. Module-by-module steps

Each module: create repository → create service (move handler logic verbatim, replace `next(new Error(msg,{cause:code}))` with `throw new AppError(msg, code)`, replace direct model calls with repo methods, replace cloudinary/utils with injected services) → create controller class (one method per handler, service call + `res.status(code).json(result)`) → update router (instantiate controller, use bound methods, same chain) → delete old controller exports.

### 5.1 auth/user
- `UserRepository` (from `UserReposatory`): `create`, `update`, `findOne`, `find`, `deleteOne`, `deleteMany`, `save`, plus `findByEmail`, `findByEmailOrPhone`, `findByEmailAndProvider`, `findByEmailAndUpdate`, `findByToken`, `findByIdWithProjection`, `findBySearchRegex`, `deleteById` etc. — only what handlers need.
- `UserService` methods (8): `addProfilePicture`, `getAllUsers`, `deleteMyAccount`, `deleteUser`, `updateProfile`, `getProfileInfo`, `searchForUsers`, `logOutUser`. Fix missing `next` (throw `AppError`), return data from `deleteMyAccount`/`deleteUser`, funnel cloudinary through `CloudinaryOperations` (no direct `cloudinary` import). Keep exact filter/projection strings and messages.
- `UserController`: 8 bound methods returning responses; remove all old exported procedural handlers.
- `user.router.js`: bind everything to controller; replace `utils` imports with `constants` + `core`; audit `deleteUser` route stays `router.delete('/', authentication, logOutMiddleware, validationCoreFunction(deleteUserSchema), controller.deleteUser)` and check it currently passes query id (keep route as-is).

### 5.2 auth
- `AuthService` (8): `signUp`, `generateOTP`, `confirmEmail`, `unsubscribeEmail` (route path unchanged), `forgetPassword`, `resetPassword`, `signIn`, `loginWithGmail`. Deps: `UserRepository`, `EmailService`, `OtpService`, `HashingService`, `TokenService`, `GoogleAuthService`.
- Move each function body verbatim; `next(new Error(...))` → `throw new AppError(...)`; keep exact status codes (200/201/404/409/400), messages, payload keys (`bearerToken`, `userId`, etc.), token expiry `'24h'`, `process.env.BEARERKEY + token`, `nanoid(6)` password for Google signup, provider `'GOOGLE'`. Keep `sendEmail` calls as-is (same content); awaiting or not is behavior-relevant — default: keep the existing no-await fire-and-forget.
- `auth.controller.js`: `AuthController` with 8 bound methods returning responses.
- `auth.router.js`: instantiate controller, point routes to it. Rename `auth.setrvice.js` → `auth.service.js`.

### 5.3 categories
- `CategoryRepository` (extends base): queries for add/update/delete (findByIdAndDelete with `subCategories` populate in delete), getAll, getOne (subCategories + Products populate with nested subCategory/brand select), search regex, duplicate checks.
- `CategoryService` (6): `createCategory`, `updateCategory`, `deleteCategory`, `getAllCategories`, `getOneCategory`, `searchCategory`. Deps: `CategoryRepository`, `SubCategoryRepository`, `ProductRepository`, `CloudinaryOperations`. Remove unused `brandModel` import. Keep permission checks (`createdBy != req.user._id && role != SUPER_ADMIN`), slugify, folder paths, status messages.

### 5.4 subCategories
- `SubCategoryRepository`, `CategoryRepository`, `ProductRepository`.
- `SubCategoryService` (6): `createSubCategory`, `updateSubCategory`, `deleteSubCategory`, `getSubCategories`, `getOneSubCategory`, `searchSubCategory`. Deps: `SubCategoryRepository`, `CategoryRepository`, `ProductRepository`, `CloudinaryOperations`. Keep all populate shapes and folder path `${PROJECT_FOLDER}/Categories/${cat.customId}/Subcategory/${sub.customId}`.

### 5.5 Brands
- `BrandRepository`, `ProductRepository`.
- `BrandService` (6): `addBrand`, `updateBrand`, `deleteBrand`, `getAllBrands`, `getOneBrand`, `searchBrand`. Deps: `BrandRepository`, `ProductRepository`, `CloudinaryOperations`; drop unused `categoryModel`/`subCategoryModel`/`productModel` direct imports (use repos). Preserve existing logic exactly (including the known `findOne(brandId)` and `arName = name` quirks).

### 5.6 coupon
- `CouponRepository`, `UserRepository`.
- `CouponService` (5): `createCoupon`, `updateCoupon`, `deleteCoupon`, `getAllAssignedCoupons`, `getAllCoupons`. Deps: `CouponRepository`, `UserRepository`. Keep moment date checks and status codes `400/501/404/409` verbatim.

### 5.7 cart
- `CartRepository`, `ProductRepository`.
- `CartService` (6): `addToCart`, `removeFromCart`, `increamentCounter`, `dicreamentCounter`, `deleteCart`, `getUserCart`. Deps: `CartRepository`, `ProductRepository`. Move bodies verbatim (including `lean()`, supTotal recalculation, splice-in-forEach behavior). Repositories expose `findOne({userId})`, `findOneAndUpdate`, `create`, `findOneAndDelete`, product lookups.

### 5.8 wishlist
- `WishlistRepository`, `ProductRepository`, `BrandRepository`.
- `WishlistService` (7): `addtoWishlist`, `removeProductFromWishlist`, `removeBrandFromWishlist`, `removeAllWishlistProducts`, `removeAllWishlistBrands`, `getAllWishlistProducts`, `getAllWishlistBrands`. Keep populate/select strings and messages.

### 5.9 reviews
- `ReviewRepository`, `OrderRepository`, `ProductRepository`, `UserRepository`.
- `ReviewService` (3): `addReview`, `updateReview`, `deleteReview`. Keep the rate-average calculation (sum / count → `Number(...).toFixed(2)`), permissions, exact messages/status codes.

### 5.10 Products
- `ProductRepository` (+ `CategoryRepository`, `SubCategoryRepository`, `BrandRepository`, `CouponRepository`, `ReviewRepository`, `CartRepository`, `WishlistRepository` as needed):
  - product lookup/populate queries for add/update/delete/getOne/search/filter, including the exact populate trees and `select` strings.
- `ProductService` (9): `addProduct`, `updateProduct`, `deleteProduct`, `getAllProducts`, `getOneProduct`, `searchProduct`, `filterProducts`, `searchProductWithTextFromImage`, `searchProductsWithImage`. Deps: repositories, `CloudinaryOperations`, `ApiFeatures`, `ImageProcessingService`, `ImageRecognitionService`.
- Keep price math, status codes (`201`, `200`, `209` for `getOneProduct`), `numOfPages` calculations, and Mongoose operations exactly. Remove unused imports (`cartModel`, `wishlistModel`, `couponModel` used only in getOneProduct — actually keep coupon lookup for getOneProduct with auth user). Remove `console.log` debug noise only where safe? Default: remove leftover debug logs as part of cleanup (they do not affect responses); flag in report.
- OCR/recognition helpers leave the controller into image services; product service still builds searches and populates.

### 5.11 order
- `OrderRepository`, `CartRepository`, `CouponRepository`, `ProductRepository`; shared services: `CouponValidator`, `EmailService`, `PaymentService`, `CloudinaryOperations`, `TokenService`.
- `OrderService` (6 public): `createOrder`, `fromCartToOrder`, `successPayment`, `cancelPayment`, `deliverOrder`, `getAllUserProducts`. Private helpers extracted without behavior change: coupon lookup + validation block, discount/paidAmount calculation for single product vs cart, Stripe session creation (delegate to `PaymentService`/`StripePayment`, including coupon creation + `token = jwt.sign({ orderId }, ORDER_TOKEN)` via `TokenService` and the exact success/cancel URLs, `line_items`, `discounts`), coupon usage increment, stock decrement, cart cleanup, invoice/email stub, product cleanup in success/deliver (including exact Cloudinary prefix paths).
- `successPayment`/`cancelPayment` use `TokenService.verify(token, process.env.ORDER_TOKEN)`.
- Keep the exact current behavior, including non-awaited `productExist.save()` and duplicate flows; move uncommented invoice/QR email blocks intact (they are currently commented in the code and stay that way).

### 5.12 Middleware and bootstrap
- `middleware/authentication.js`: use `UserRepository` + `TokenService`; keep exact log/verify flow and error messages/statuses. Token-refresh branches keep same behavior as current code (don't fix the expiry comparison by default).
- `middleware/logOutMiddleware.js`: use `UserRepository`, `asyncHandler`, `AppError`, same message/status.
- `middleware/validation.js`: unchanged.
- `src/index.router.js`: import `globalErrorHandler` from new middleware; all routers unchanged.
- Root `index.js`: import `CronService`, instantiate, call `changeCouponStatus()` and `removeNonConfirmedAccount()`.

## 6. Cleanup phase

- Delete entire `src/utils/` after confirming via grep that no file imports from it (including `DB` and root `index.js`).
- Remove old duplicate/broken files: `services/api` broken import fixed, old `utils/apiFeatures.js`, old `utils/payment.js`, old `utils/pdfKit.js`, old `utils/errorHandlig.js`.
- Rename reference files as listed in section 0.
- Ensure no controller or service imports a Mongoose model directly or `cloudinary` directly; only repositories/`cloudinary.config`/services do.
- Remove dead imports left behind in rewritten controllers/services.
- Keep commented-out blocks (order invoice/QR) where they were.

## 7. Behavior-preservation checklist (verify per handler)

For every handler, confirm before/after:
- same HTTP method + path + middleware order;
- same status code;
- same error message + `cause`/status;
- same response body keys and value shapes;
- same Mongoose query filters/projections/populate paths/select strings across repos;
- same Cloudinary folder paths and delete prefixes;
- no service touches `res`; controllers don't contain business logic.

## 8. Execution order

1. Foundation: core, constants, error middleware, base repository.
2. Shared services: cloudinary config + service, multer, email, otp, qr, payment, invoice, coupon validator, cron, api features, image services, auth helpers.
3. Finish reference module: `auth/user` then `auth` (service/controller/router wired to new services).
4. Refactor modules in order: categories → subCategories → Brands → coupon → cart → wishlist → reviews → Products → order.
5. Middleware + bootstrap (`authentication`, `logOutMiddleware`, `index.router.js`, root `index.js`, `userModel` import).
6. Delete `src/utils`, verify no stale imports.
7. Verification: static import/syntax check over `src` + `DB`, boot the app (`node index.js` or `npm start`) and ensure it starts; smoke-check route wiring.

## 9. Flagged bugs (preserve unless approved — out of scope)

These are real logic bugs found in the existing code; **do not fix during refactor** (behavior must stay identical). Report and optionally fix in a separate pass:

- `auth.signIn`: updates `isLoggedIn`/fetches user before password check.
- `user.deleteUser`: `findById(id).role` checks a query object; not-found check inverted (`if (deletedUser) return notFound`); logout route is `GET`.
- `Brands`: `deleteBrand` uses `findOne(brandId)` instead of `_id`; `updateBrand` sets `brand.arName = name`.
- categories/subCategories/Products: document deleted before permission check in some delete handlers.
- `Products`: `getOneProduct` returns `209`, has no authentication middleware but reads `req.user`; filter `numOfPages` divides by `req.query.size`.
- cart: mutations inside `forEach(async ...)` / `find(async ...)` callbacks; stock decremented only when creating a new cart.
- order: non-awaited `save()`, side-effect mutation inside `cart.products.find`, duplicated createOrder/fromCartToOrder flow, Cloudinary cleanup path includes `Brand/` segment.
- reviews.deleteReview permission condition (`!=` with role `== SUPER_ADMIN`) looks inverted.
- authentication middleware compares Error object to string for `TokenExpiredError`; refresh stores `findUser.token` while schema has `tokens`.
- hardcoded Cloudinary credentials in old `utils/cloudinaryConfigration.js` (moved to env in new config — this is a security/config change, not business logic).

## 10. Verification commands (after implementation)

- `rg "utils/" src DB index.js` → expect no matches.
- `rg "from .*DB/models" src/modules src/services src/middleware` → expect only repository files (and config-free places).
- Node syntax/import check: run `node --check` on changed files or `node -e "import('./src/index.router.js')"`; start app briefly with `node index.js` (requires env/db; if unavailable, do static checks).
- Optional smoke check of routers and server boot.
