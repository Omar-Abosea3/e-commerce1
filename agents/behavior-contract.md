# Behavior Contract — Tradly E-Commerce (Baseline, Pre-Refactor)

> Companion to `agents/plan.md` and `agents/implementation-roadmap.md`.
> **Purpose:** the write-only reference for the SOLID refactor. Every string, status code, query, folder path and side effect below is copied verbatim from the source as of the initial audit. Do **not** correct spelling, casing, or odd status codes.
> **Source of truth:** the actual files in `src/`; `README.md` is only a cross-check (69 endpoints / 11 modules).
> **Rule:** a step passes only when the observable behavior listed here is unchanged, except for decisions explicitly approved by the user (D1, D5, D10).

---

## 0. Global conventions

### 0.1 Base URL and authentication header

- Base URL: `http://localhost:5000` (`process.env.PORT`, default `5000`).
- Protected routes expect `bearertoken: <BEARERKEY><JWT>` (custom header, **not** `Authorization`).
- Example prefix in source/logout code: `ecommerce__` — `authentication` uses `process.env.BEARERKEY.length`; `user.logOutUser` uses the hard-coded `'ecommerce__'.length`.
- Token payloads:
  - `signIn`: `{ email, id, isLoggedIn: true, role }`, `expiresIn: '24h'`, secret `TOKEN_SECRET`.
  - `loginWithGmail`: `{ email, id, isLoggedIn: true }` (no `role`), `expiresIn: '24h'`.
  - Refresh: `{ email, id, isLoggedIn: true }` (no `role`), `expiresIn: '23h'`.
  - Order success/cancel: `{ orderId }`, secret `ORDER_TOKEN`, no expiry option.

### 0.2 Role groups (`src/utils/systemRoles.js`)

| Group | Constant | Roles |
|---|---|---|
| SuperAdmin only | `roleSecurity.veryPrivate` | `SuperAdmin` |
| Admin+ | `roleSecurity.private` | `Admin`, `SuperAdmin` |
| User+ | `roleSecurity.available` | `User`, `Admin`, `SuperAdmin` |

Public endpoints have no `authentication` / `logOutMiddleware`.

### 0.3 Shared middleware outcomes

**`authentication(roles)`** (`src/middleware/authentication.js`):
- Missing `bearertoken` → `400 { message: 'not authenticated user' }`.
- User id from decoded token not found → `404 { message: 'not founded user' }`.
- Role not in allowed array → `401 { message: 'unAuthorized to access this api' }`.
- Expired token found in `user.tokens` → `200 { message: 'token refreshed', refreshedToken }`; sets `findUser.token = refreshedToken` and saves (does **not** push into `tokens`).
- Expired token not found in `tokens` → `404 { message: 'wrong token' }`.
- Any other verify/decrypt failure → `400 { message: 'invalid Token' }`.
- Outer catch → `500 { message: 'error in auth' }`.
- Debug `console.log` of bearer token, prefix length, token, decoded payload, user, error and `TOKEN_SECRET` exists today. Removing those logs is behavior-neutral for HTTP; keep for now unless approved.

**`logOutMiddleware`** (`src/middleware/logOutMiddleware.js`):
- `!user.isLoggedIn || user.status == 'offline'` → `400 { message: 'this user has been logedOut' }`.

**`validationCoreFunction(schema)`** (`src/middleware/validation.js`):
- Iterates `['body', 'headers', 'query', 'params', 'file', 'files']`; validates keys present in the schema with `{ abortEarly: false }`.
- On failure sets `req.validationErrors = validationErrors` and calls `next(new Error('', { cause: 400 }))`.
- Global handler responds `400 { message: 'validation Errors', Errors: req.validationErrors }`. `Errors` is an **array of arrays** of Joi detail objects, one inner array per validated request part.
- `generalFields._id` uses `Types.ObjectId.isValid(value) ? true : helper.message('invalid id')`.
- Exact Joi messages to preserve: `emaile is required`, `this must be a string`, `enter a valid email structure`, `password is required`, `password must have at least one lowerCase charachter and 1 upperCase charachter and 1 special charachters and 1 number and at least consist of 8 charachters`, `repassword is required`, `password and repassword must be matched`, `at least 4 charachters required`, `at most 20 charachters required`, `phone is required`, `this is not complete or not correct phone number`, `age is required`, `at least 14 years old`, `invalid id`.

**`asyncHandeller`** (`src/utils/errorHandlig.js`):
- Intended business errors call `next(new Error(message, { cause }))` **inside** the handler; they skip the wrapper's catch and reach `glopalErrorHandelling` with their original message.
- Any rejected promise / thrown error is converted to `500 { message: 'request Error' }` **after** `cloudinary.api.delete_resources_by_prefix(req.imagePath)` and `cloudinary.api.delete_folder(req.imagePath)` when `req.imagePath` is set.
- `glopalErrorHandelling`: `res.status(err.cause || 500).json({ message: err.message })`, or the validation shape above.

**Unmatched route** (`src/index.router.js`): `app.use('*', ...)` → `200 { message: 'in-valid routing' }` (no `next`, no error).

**Multer** (`src/services/multerCloudinary.js`):
- `multerFunction(...)`: `diskStorage({})` → OS temp directory; `req.file.path` is what gets uploaded to Cloudinary.
- `multerFunction2(...)`: `diskStorage({ destination: './uploads', filename: file.originalname })` → required by OCR/visual search (`./uploads/${req.file.originalname}`).
- Allowed MIME list (`allowedEstensions.Images`): `image/jpg`, `image/png`, `image/jpeg`, `image/gif`, `image/webp`, `image/avif`, `image/svg`, `image/tiff`, `image/bmp`, `image/heic`, `image/heif`, `image/octet-stream`, `application/octet-stream`.
- Invalid MIME currently calls `cb(new Error('invalid extension', { cause: 400 }), false)` **and then** `cb(null, true)` (double callback). Result may vary; flagged as D10 — do not silently "fix" during a step.

### 0.4 Notational rules used below

- `→` means "runs next in the chain".
- Every error line is written as `<status> <exact message>`; a cause shown in parentheses means the source explicitly passes `{ cause }`.
- Body keys are listed in the exact order/casing returned by `res.json`, but JSON key order is not semantically significant.
- `select(...)` and `populate(...)` strings are quoted exactly; changing them changes response shape.
- Where a handler is "wrapped", it uses `asyncHandeller`; where it is not, Express 4 does not catch thrown async errors (relevant to WIP `GET /user`).

---

## 1. Auth — 8 endpoints (`src/modules/auth/`)

### A1 — `POST /auth/signup` · Public
- Chain: `validationCoreFunction(signUpSchema)` → `signUp` (wrapped).
- Validation: `body` required — `firstName`, `lastName`, `email`, `password`, `repassword`, `gender`, `phone`, `age`; `role` optional `joi.string().max(15)`.
- Success: `200 { message: 'success', user }`.
- Errors: `400 password and repassword not matched` · `400 You are so young` · `409 user already exists or have the same phone number`.
- Side effects: `userModel.findOne({ $or: [{ email }, { phone }] })`; `userName = firstName + ' ' + lastName`; `bcryptjs.hashSync(password, parseInt(process.env.NUMOFHASH))`; `userModel.create({ firstName, lastName, userName, email, password: hashPassword, phone, age, gender, role })`; `sendEmail({ to: user.email, subject: 'e-commerce', text: 'success signUp , please virefy your email with otp' })` **not awaited**.

### A2 — `POST /auth/signin` · Public
- Chain: `validationCoreFunction(signInSchema)` → `signIn` (wrapped).
- Validation: `body` required — `email`, `password`.
- Success: `201 { message: 'success', user, bearerToken }` where `bearerToken = process.env.BEARERKEY + token`.
- Errors: `404 user dosn’t exists` (curly apostrophe) · `400 in-valid user data` · `400 this account has been deleted` · `400 you must confirm new account first`.
- Side effects / order: `findOneAndUpdate({ email }, { isLoggedIn: true }, { new: true })` happens **before** password check; `bcryptjs.compareSync`; token 24h with `role`; `user.tokens.push(token)`; `user.status = 'online'`; `await user.save()`. Returned `user` is the doc from `findOneAndUpdate` (saved after token push).

### A3 — `POST /auth/generateotp` · Public
- Chain: `validationCoreFunction(generateOTPSchema)` → `generateOTP` (wrapped).
- Success: `201 { message: 'email founded and your OTP is generated', userId: user._id }`.
- Errors: `404 this user is not found`.
- Side effects: `generateOTPFunction()`; `user.OTP = OTP`; `await user.save()`; non-awaited `sendEmail({ to: user.email, subject: 'e-commerce', text: \`your OTP code is ${OTP}\` })`.

### A4 — `POST /auth/confirmemail` · Public
- Chain: `validationCoreFunction(confirmOTPSchema)` → `confirmEmail` (wrapped).
- Validation: `body` required — `OTP` (`string().max(10)`), `id` (valid ObjectId).
- Success: `200 { message: 'success' }`.
- Errors: `400 OTP is required` · `404 invalid OTP` · `400 you are already confirmed`.
- Side effects: `findOne({ _id: id, OTP })`; `isConfirmEmail = true`; `OTP = null`; `save()`.

### A5 — `POST /auth/unsubscribe` · Public
- Route string is exactly `/unsubscribe`; handler name is `unsupscribeEmail`.
- Chain: `validationCoreFunction(confirmOTPSchema)` → `unsupscribeEmail` (wrapped).
- Success: `200 { message: 'success' }`.
- Errors: `400 OTP is required` · `400 you are already confirmed , if you want to delete your account enter to your personal setting` · `404 invalid OTP`.
- Side effects / quirks: `findById(id).isConfirmEmail` with **no null guard** (missing id → unexpected error → `500 request Error`); `findOneAndDelete({ _id: id, OTP })`.

### A6 — `POST /auth/forgetpassword` · Public
- Chain: `validationCoreFunction(confirmOTPSchema)` → `forgetPassword` (wrapped).
- Success: `200 { message: 'success', user }`.
- Errors: `400 OTP is required` · `404 invalid OTP` · `400 you must confirm your email first`.
- Side effects / quirk: `findOne({ _id: id, OTP }).select('OTP')` then checks `user.isConfirmEmail == false` (field not selected, so undefined == false passes); `await user.save()`.

### A7 — `POST /auth/forgetpassword/:id` · Public
- Chain: `validationCoreFunction(resetPasswordSchema)` → `resetPassword` (wrapped).
- Validation: `params.id` required ObjectId; `body` required — `OTP`, `password`, `repassword`.
- Success: `200 { message: 'success' }`.
- Errors: `400 password and repassword is not matched` (note "is", different from signup) · `404 this user is not found or not have this OTP Code`.
- Side effects: `bcryptjs.hashSync` with `NUMOFHASH`; `user.password = hashPassword`; `user.OTP = null`; `save()`.

### A8 — `POST /auth/loginWithGmail` · Public
- Chain: no validation middleware → `loginWithGmail` (wrapped).
- Success (existing Google user): `201 { message: 'login done', userUpdated, bearerToken }`.
- Success (new Google user): `200 { message: 'signed up and verified', newUser, bearerToken }`.
- Errors: `400 invalid email` (when `email_verified` falsy).
- Side effects: `new OAuth2Client()`; `verifyIdToken({ idToken, audience: process.env.CLIENT_ID })`; destructure `{ email_verified, name, lastName, firstName, email }`.
  - Existing: `findOne({ email, provider: 'GOOGLE' })`; 24h token without `role`; `findOneAndUpdate({ email }, { token, status: 'online', isLoggedIn: true }, { new: true })`.
  - New: `userObject = { firstName, lastName, userName: name, email, password: nanoid(6), provider: 'GOOGLE', isConfirmEmail: true, phone: ' ', role: 'User' }`; 24h token without `role`; `newUser.token = token`; `newUser.isLoggedIn = true`; `newUser.status = 'online'` (comma expression); `save()`.

---

## 2. User — 7 endpoints (`src/modules/auth/user/`)

> This module is mid-refactor. See section 12 for the WIP deviations; the rows below describe both the intended endpoint and the currently observable broken behavior.

### U1 — `POST /user/profile_pic` · User+
- Chain: `authentication(roleSecurity.available)` → `logOutMiddleware` → `multerFunction(allowedEstensions.Images).single('profile_pic')` → `asyncHandeller(userController.addProfilePicture)`.
- Intended success: `200 { message: 'done', savedUser }`.
- Intended errors: `400 you must upload a photo` (from `CloudinaryOperations.checkFileUploaded`).
- Side effects: `userModel.findOne({ _id: req.user._id })`; `upload` into `PROJECT_FOLDER/Users/{customId}`; on replace, `delete_resources_by_prefix` first; `req.imagePath` set for cleanup; `user.customId` set on first upload; `user.profile_pic = { secure_url, public_id }`; `save()`.
- **Currently broken:** `uplaodImages` calls `imageCustomIdExist(...)` without `this` → `ReferenceError` → `500 { message: 'request Error' }`. Also `checkFileUploaded` uses undefined `next`. Fix is D2 / Step 1.4.

### U2 — `GET /user` · SuperAdmin only in router (`roleSecurity.veryPrivate`)
- Chain: `authentication(roleSecurity.veryPrivate)` → `logOutMiddleware` → `userController.getAllUsers` (**not** wrapped in `asyncHandeller`).
- Success: `200 { message: 'success', users }`.
- Errors (source): `403 no users found` in `UserService.getAllUsers` — but it calls undefined `next`, so an empty list currently produces an unhandled rejection, not this response. Decision D1 (plan text mentions 404; source literal is `403`).
- Side effects: `userModel.find()` (no projection).

### U3 — `DELETE /user` · User+ (`?id=` allowed for SuperAdmin)
- Chain: `authentication(roleSecurity.available)` → `logOutMiddleware` → `validationCoreFunction(deleteUserSchema)` → `deleteUser` (wrapped).
- Validation: `query.id` optional valid ObjectId.
- Success: `200 { message: 'deleted success', deletedUser }` (the **own-account** delete document).
- Errors: `403 you not have permission to do this` (non-SuperAdmin with `?id=`) · `403 you not have permission to do this` (target is SuperAdmin) · `404 this user not founded` (returned when `deletedUser` is **truthy** — inverted condition, preserved).
- Side effects: `findById(id).role` check; `findByIdAndDelete(id)`; `findByIdAndDelete(req.user._id)` unconditionally afterwards; `delete_resources_by_prefix` + `delete_folder` on `PROJECT_FOLDER/Users/{customId}`; `req.imagePath` set.

### U4 — `PUT /user` · User+
- Chain: `authentication(roleSecurity.available)` → `logOutMiddleware` → `validationCoreFunction(updateUserSchema)` → `updateProfile` (wrapped).
- Validation: `body` optional `age` (number ≥ 14), `phone`, `firstName` (4–20), `lastName` (4–20).
- Success: `200 { message: 'updated done', user }`.
- Errors (in source order): `400 this age not permited in our site` · `400 your age is same with your old one` · `400 this number is already used by you` · `400 this number is already used by another account` · `400 your first name is same with your old one` · `400 your last name is same with your old one`.
- Side effects: `findById(req.user._id)`; `findOne({ phone })`; `save()`.

### U5 — `GET /user/profile` · User+
- Chain: `authentication(roleSecurity.available)` → `logOutMiddleware` → `getProfileInfo` (wrapped).
- Success: `200 { message: 'success', profileData }`.
- Errors: none explicitly (unexpected → `500 request Error`).
- Side effects: `findById(req.user._id, '-password -token -OTP -isConfirmEmail -tokens')`.

### U6 — `GET /user/search` · Router Admin+, controller SuperAdmin only
- Chain: `authentication(roleSecurity.private)` → `logOutMiddleware` → `searchForUsers` (wrapped).
- Validation: none on route (no schema passed).
- Success: `200 { message: 'success', users }`.
- Errors: `404 no users found` · `403 you not have permission to do this` (any non-SuperAdmin, including Admin).
- Side effects: `find({ $or: [{ email: { $regex: searchKey, $options: 'i' } }, { firstName: ... }, { lastName: ... }, { gender: ... }] })`; `console.log(users)`.

### U7 — `GET /user/logout` · User+
- Chain: `authentication(roleSecurity.available)` → `logOutMiddleware` → `logOutUser` (wrapped).
- Success: `200 { message: 'success logging out' }`.
- Errors: none explicitly.
- Side effects: `findOne({ _id: req.user._id })`; `status = 'offline'`; `isLoggedIn = false`; `token = req.headers.bearertoken.slice('ecommerce__'.length)` (**hard-coded prefix length**); `user.tokens.splice(user.tokens.indexOf(token), 1)`; `save()`.

---

## 3. Products — 9 endpoints (`src/modules/Products/`)

### P1 — `POST /products` · Admin+
- Chain: `authentication(roleSecurity.private)` → `logOutMiddleware` → `multerFunction(Images).array('image', 3)` → `validationCoreFunction(addProductSchema)` → `addProduct` (wrapped).
- Validation: `body` required `title`, `arTitle`, `desc`, `arDesc`, `price`, `stok`; optional `appliedDiscount`, `colors`, `sizes`; `query` required `categoryId`, `subCategoryId`, optional `brandId` (all ObjectIds).
- Success: `201 { message: 'product added successfully', product }`.
- Errors: `404 not founded category` · `404 not founded subcategory` · `404 not founded brand` · `400 not founded relation between this categories` · `400 please upload pictures` · `400 product not added , try again later`.
- Side effects: `categoryModel.findById`, `subCategoryModel.findById`, `brandModel.findById` (only if `brandId`); check `subCategory.categoryId != categoryId`; `slugify(title)` / `slugify(arTitle)`; `priceAfterDiscount = Math.round(price - ((appliedDiscount || 0) / 100) * price)`; upload up to 3 files to `PROJECT_FOLDER/Categories/{category.customId}/Subcategory/{subCategory.customId}/Products/{customId}` with `nanoid()`; `req.imagePath` set; `productModel.create(productObject)` with `createdBy: req.user._id`; on create failure `cloudinary.api.delete_resources(publicIds)`.

### P2 — `PUT /products` · Admin+
- Chain: `authentication(roleSecurity.private)` → `logOutMiddleware` → `multerFunction(Images).array('image', 3)` → `validationCoreFunction(updateProductSchema)` → `updateProduct` (wrapped).
- Validation: `query.productId` required; `categoryId`, `subCategoryId`, `brandId` optional; body all optional.
- Success: `200 { message: 'updated success', product }`.
- Errors: `404 not founded product` · `403 you dont have permission to edit this product` · `404 not founded category` · `404 not founded subcategory` · `404 not founded brand`.
- Side effects: ownership `product.createdBy != req.user._id && req.user.role != 'SuperAdmin'`; `slugify` on title/arTitle updates; `priceAfterDiscount` **three branches**:
  1. `appliedDiscount && price` → `Math.round(price - ((appliedDiscount || 0) / 100) * price)`, sets `price`, `appliedDiscount`.
  2. `price` only → uses existing `product.appliedDiscount`, sets `price`.
  3. `appliedDiscount` only → uses existing `product.price`, sets `appliedDiscount`.
  - If `req.files?.length`: upload new images under `.../Products/${product.customId}`, collect old `public_id`s, `delete_resources(publicIds)`, replace `product.images`; `updatedBy = req.user._id`; `save()`.

### P3 — `DELETE /products/:id` · Admin+
- Chain: `authentication(roleSecurity.private)` → `logOutMiddleware` → `validationCoreFunction(deleteProductSchema)` → `deleteProduct` (wrapped).
- Success: `200 { message: 'deleted done', product }`.
- Errors: `404 this product is not founded` · `403 you dont have permission to delete this product`.
- Side effects: `findByIdAndDelete(id).populate([{ path: 'categoryId', select: 'customId' }, { path: 'subCategoryId', select: 'customId' }])`; `delete_resources(publicIds)`; `delete_folder(PROJECT_FOLDER/Categories/{categoryId.customId}/Subcategory/{subCategoryId.customId}/Products/{customId})`; `reviewModel.deleteMany({ productId: id })`.

### P4 — `GET /products` · Public
- Chain: `product.getAllProducts` (wrapped). No validation middleware on this route.
- Success: `200 { message: 'success', products }`.
- Errors: `404 no products founded`.
- Side effects / quirks: `paginationFunction({ page, size })` → `limit = Math.max(size, 1)`, `skip = (Math.max(page, 1) - 1) * limit`. When `page || size` truthy: `.find().populate(categoryId 'name image', subCategoryId 'name image', brandId 'name logo').limit(limit).skip(skip).select('title arTitle desc arDesc slug arSlug colors sizes price priceAfterDiscount appliedDiscount brandId rate images categoryId subCategoryId')`. Otherwise same populate/select **without** `appliedDiscount`.

### P5 — `GET /products/product/:id` · Public
- Chain: `validationCoreFunction(getOneProductSchema)` → `getOneProduct` (wrapped).
- Success: `209 { message: 'success', product, coupons }` (**status 209 — preserve**). `coupons` is `undefined` when `req.user` is absent (JSON omits it).
- Errors: `404 this product is not found`.
- Side effects: `console.log(process.env.SIGNETURE)`; `findById(id).populate('Reviews', brandId 'name logo', categoryId 'name image', subCategoryId 'name image').select('title arTitle desc arDesc slug arSlug colors sizes price appliedDiscount stok priceAfterDiscount brandId rate images categoryId subCategoryId Reviews')`; if `req.user`, `couponModel.find({ 'couponAssignedtoUsers.userId': req.user._id })`.

### P6 — `GET /products/search?searchKey=` · Public
- Chain: `validationCoreFunction(searchProductSchema)` → `searchProduct` (wrapped).
- Success: `200 { message: 'success', products }`.
- Errors: `404 products not founded`.
- Side effects: regex over `title` and `desc` with `$options: 'i'`; same three populates; select `'title arTitle desc arDesc slug arSlug colors sizes price appliedDiscount priceAfterDiscount brandId rate images categoryId subCategoryId'`.

### P7 — `POST /products/search` · Public (OCR)
- Chain: `multerFunction2(Images).single('image')` → `searchProductWithTextFromImage` (wrapped).
- Query: `imageLang` passed to Tesseract.
- Success: `200 { message: 'success', products, text: text }`.
- Errors: `404 \`no products founded of ${cutStringAtNewline(text)}\``.
- Side effects: `inputPath = './uploads/${req.file.originalname}'`; `outputPath = './uploads/preprocessed_${req.file.originalname}'`; `preprocessImage(inputPath, outputPath, 'text')` = Sharp `metadata()` → `resize({ width: targetWidth })` where `targetWidth = metadata.width > 1000 ? 1000 : metadata.width` → `grayscale()` → `modulate({ contrast: 2 })` → `median(3)` → `sharpen(2, 1, 1)` → `toFile`; `fs.readFileSync(outputPath, { encoding: null })`; `Tesseract.recognize(image2, imageLang, { logger: ... })`; `cutStringAtNewline` takes substring before first `\n`; regex over `title`, `desc`, `arTitle`, `arDesc`; same populates as P6 select; no file deletion (commented out).

### P8 — `POST /products/search-image` · Public (visual search)
- Chain: `multerFunction2(Images).single('image')` → `searchProductsWithImage` (wrapped).
- Success: `200 { message: 'success', products, text: data.name, numOfPages: Math.ceil(products.length / parseInt(30)) }`.
- Errors: `400 Please upload a photo` · `400 <data.error>` (message comes from classifier response) · `404 \`no products founded for ${data.name}\``.
- Side effects: same `./uploads` paths; `preprocessImage(..., 'image')` = resize + `modulate({ contrast: 2 })` + `median(3)` + `sharpen(4, 2, 2)` (no grayscale); `FormData` + `Blob([image], { type: req.file.mimetype })`, field name `image`, filename `req.file.originalname`; `axios.post('https://a653-197-121-178-217.ngrok-free.app/predictTourismAPI', formData, { headers: { 'Content-Type': 'multipart/form-data' } })` (**hard-coded ngrok URL**); `subCategoryModel.findOne({ name: { $regex: data.name, $options: 'i' } }).populate('Products', ...)`; fallback regex over title/desc/arTitle/arDesc; `numOfPages` uses `parseInt(30)` (always 30).
- Note: this route has **no authentication** and no validation middleware.

### P9 — `GET /products/filter` · Public
- Chain: `product.filterProducts` (wrapped). No validation middleware.
- Success: `200 { message: 'success', products, numOfPages: Math.ceil(productsLength.length / parseInt(req.query.size)) }`.
- Errors: `400 no products founded` (note 400, unlike P4's 404).
- Side effects / quirks: `hasKeys = !!Object.keys(req.query).length`.
  - With keys: two `ApiFeatures` instances over `productModel.find({}).populate(brandId 'name logo', categoryId 'name image', subCategoryId 'name image').select('title arTitle desc arDesc slug arSlug colors sizes price priceAfterDiscount brandId rate images categoryId subCategoryId')`; first `.sort().filters().search().pagination()`, second `.sort().filters().search()` → `productsLength`.
  - Without keys: plain `.find({})...select(... appliedDiscount ...)` and **`productsLength` remains `undefined`**; `console.log(productsLength.length, req.query.size)` then throws → `500 request Error`. Preserve until separately approved.
  - `ApiFeatures`: `filters()` excludes `sort`, `select`, `searchKey`, `size`, `page` and rewrites `gt|gte|lt|lte|eq|in|nin|neq|regex` → `$...`; `search()` regexes title/desc/arTitle/arDesc; `pagination()` uses `paginationFunction`.

---

## 4. Categories — 6 endpoints (`src/modules/categories/`)

### C1 — `POST /categories` · Admin+
- Chain: auth(private) → logout → `multerFunction(Images).single('image')` → `validationCoreFunction(createCategorySchema)` → `createCategory` (wrapped).
- Validation: `body.name` required (`string().max(100)`).
- Success: `201 { message: 'added done', category }`.
- Errors: `400 this name is already exist please enter differnt name` · `400 please upload the category image` · `400 try again later , fail to add your category`.
- Side effects: `$or: [{ name }, { arName }]` duplicate check; `slugify(name)`/`slugify(arName)`; `nanoid()`; upload to `PROJECT_FOLDER/Categories/{customId}`; `req.imagePath`; `categoryModel.create({ name, arName, slug, arSlug, image: { secure_url, public_id }, customId })` (no `createdBy` set here); on failure `destroy(public_id)`.

### C2 — `GET /categories` · Public
- `200 { message: 'success', categories }`; errors: `404 not founded categories`; side effect `categoryModel.find()`.

### C3 — `GET /categories/category/:id` · Public
- `200 { message: 'success', category }`; errors: `404 not founded category`.
- Side effects: `findById(id).populate([{ path: 'subCategories' }, { path: 'Products', populate: [{ path: 'subCategoryId', select: 'slug image' }, { path: 'brandId', select: 'slug logo' }], select: 'title arTitle appliedDiscount desc arDesc slug arSlug colors sizes price priceAfterDiscount brandId rate images categoryId subCategoryId' }])`.

### C4 — `PUT /categories/:categoryId` · Admin+
- Chain: auth(private) → logout → multer single `image` → validation `updateCategorySchema` → `updateCategory` (wrapped).
- Success: `200 { message: 'updated done', category }`.
- Errors: `404 invalid category id or this category not found` · `403 you dont have permission to edit this category` · `400 please enter different name for this category` (same-name, for both `name` and `arName`) · `409 please enter a different category name , it is dublicated name` (duplicate, for both).
- Side effects: `slugify` updates; on new file `destroy(category.image.public_id)` then upload to `PROJECT_FOLDER/Categories/{category.customId}`; `updatedBy = req.user._id`; `save()`.

### C5 — `DELETE /categories/:categoryId` · Admin+
- Success: `200 { message: 'deleted success', category }`.
- Errors: `404 this Category Not Found` · `403 you dont have permission to delete this category`.
- Side effects: `findByIdAndDelete(categoryId).populate([{ path: 'subCategories' }])` (**delete happens before permission check**); `delete_resources_by_prefix` + `delete_folder` on `PROJECT_FOLDER/Categories/{customId}`; `subCategoryModel.deleteMany({ categoryId })`; `productModel.deleteMany({ categoryId })`.

### C6 — `GET /categories/search?searchKey=` · Public
- `200 { message: 'success', categories }`; errors: `404 categories not founded`; regex over `name`/`arName` (`$options: 'i'`), no select/populate.

---

## 5. SubCategories — 6 endpoints (`src/modules/subCategories/`)

### S1 — `POST /subcategories?categoryId=` · Admin+
- Chain: auth(private) → logout → multer single `image` → `validationCoreFunction(createSubCategorySchema)` → `createSubCategory` (wrapped).
- Validation: `body.name` and `body.arName` required; `query.categoryId` required ObjectId.
- Success: `201 { message: 'addad done', subCategory }`.
- Errors: `400 invalid categoryId` · `409 this name is already exist , enter another name ` (trailing space) · `400 please upload a category image` · `400 try again later`.
- Side effects: `categoryModel.findById(categoryId)`; `$or: [{ name }, { arName }]` duplicate check; `nanoid()`; upload to `PROJECT_FOLDER/Categories/{category.customId}/Subcategory/{customId}`; `req.imagePath`; create with `createdBy: req.user._id`; on failure `destroy(public_id)`.

### S2 — `PUT /subcategories?subCategoryId=&categoryId=` · Admin+
- Chain: auth(private) → logout → multer single `image` → validation `updateSubCategorySchema` → `updateSubCategory` (wrapped).
- Success: `200 { message: 'upbated done', subCategory }`.
- Errors: `404 this subCategory is not found` · `403 you dont have permission to edit this subCategory` · `404 this category is not found` · `400 new name is must different to the previuos name` (both name and arName branches).
- Side effects: `categoryModel.findById(categoryId || subCategory.categoryId)`; if `categoryId` provided, reassign and fetch new category for folder path; `slugify`; on file `destroy(old public_id)` then upload to `PROJECT_FOLDER/Categories/{category.customId}/Subcategory/{subCategory.customId}`; `updatedBy`; `save()`.

### S3 — `DELETE /subcategories/:subCategoryId` · Admin+
- Success: `200 { message: 'deleted successfully', subCategory }`.
- Errors: `404 this subcategory Not found` · `403 you dont have permission to delete this subCategory`.
- Side effects: `findByIdAndDelete(subCategoryId).populate([{ path: 'categoryId', select: 'customId' }, { path: 'Brands' }, { path: 'Products', populate: [categoryId 'slug image', subCategoryId 'slug image', brandId 'slug logo'] }])`; `delete_resources_by_prefix(PROJECT_FOLDER/Categories/{categoryId.customId}/Subcategory/{customId})` (**no `delete_folder`**); `productModel.deleteMany({ subCategoryId })`.

### S4 — `GET /subcategories` · Public
- `200 { message: 'success', subCategories }`; errors: `404 not founded subCategories`; `find().populate([{ path: 'categoryId', select: 'slug image' }])`.

### S5 — `GET /subcategories/subCategory/:id` · Public
- `200 { message: 'succeess', subCategory }` (double "c"); errors: `404 not founded subCategory`.
- Side effects: `findById(id).populate([{ path: 'categoryId', select: 'slug image' }, { path: 'Products', populate: [{ path: 'brandId', select: 'name logo' }], select: 'title arTitle desc arDesc slug arSlug colors sizes price priceAfterDiscount brandId appliedDiscount rate images categoryId subCategoryId' }])`.

### S6 — `GET /subcategories/search?searchKey=` · Public
- `200 { message: 'success', SubCategories }` (capital S key); errors: `404 SubCategories not founded`; regex over `name`/`arName`.

---

## 6. Brands — 6 endpoints (`src/modules/Brands/`)

### B1 — `POST /brands` · Admin+
- Chain: auth(private) → logout → multer single `image` → `validationCoreFunction(addBrandSchema)` → `addBrand` (wrapped).
- Validation: `body.name` required.
- Success: `201 { message: 'added done', brand }`.
- Errors: `400 this brand has been added before, add new brands` · `400 please upload the logo of the brand` · `400 brand not added , try again later`.
- Side effects: `$or: [{ name }, { arName }]`; `slugify(name)`/`slugify(arName)`; `nanoid()`; upload to `PROJECT_FOLDER/Brands/{customId}`; `req.imagePath`; `brandModel.create({ name, arName, slug, arSlug, logo: { secure_url, public_id }, customId, createdBy: req.user._id })`; on failure `destroy(public_id)`.

### B2 — `PUT /brands?brandId=` · Admin+
- Success: `200 { message: 'updated done', brand }`.
- Errors: `404 not founded brand` · `403 you dont have permission to edit this brand` · `409 this brand is already founded , please enter new name` (both `name` and `arName` checks, identical message).
- Side effects / **quirk**: `brandModel.findById(brandId)`; ownership `createdBy != req.user._id && role != 'SuperAdmin'`; `slugify`; `brand.arName = name` (**assigns `name`, not `arName` — preserve**); `brand.arSlug = slugify(arName)`; on new file `destroy(brand.logo.public_id)` then upload to `PROJECT_FOLDER/Brands/{brand.customId}`; `updatedBy`; `save()`.

### B3 — `DELETE /brands/:brandId` · Admin+
- Success: `200 { message: 'deleted done', brand }`.
- Errors: `404 not founded brand` · `403 you dont have permission to delete this brand`.
- Side effects / quirk: `brandModel.findOne(brandId)` (string arg, not `findById`); ownership check; `brandModel.deleteOne({ _id: brandId })`; `productModel.deleteMany({ brandId })`; `delete_resources_by_prefix` + `delete_folder` on `PROJECT_FOLDER/Brands/{brand.customId}`. Response still returns the deleted `brand` (populated virtual `Products` may no longer resolve).

### B4 — `GET /brands` · Public
- `200 { message: 'success', brands }`; errors: `404 not founded brands`; `find().select('name slug logo subCategoryId categoryId')`.

### B5 — `GET /brands/brand/:id` · Public
- `200 { message: 'success', brand }`; errors: `404 not founded brand`.
- Side effects: `findById(id).populate([{ path: 'Products', select: 'title desc arTitle arDesc colors appliedDiscount sizes price priceAfterDiscount brandId rate images categoryId subCategoryId' }]).select('name slug logo subCategoryId categoryId')`.

### B6 — `GET /brands/search?searchKey=` · Public
- `200 { message: 'success', brands }`; errors: `404 brands not founded`; `$or` regex on `name`/`arName`; `.select('name arName slug arSlug logo subCategoryId categoryId')`.

---

## 7. Cart — 6 endpoints (`src/modules/cart/`)

### T1 — `POST /cart` · User+
- Chain: auth(available) → logout → `validationCoreFunction(addToCartSchema)` → `addToCart` (wrapped).
- Validation: `body.productId` required ObjectId; `quantity` optional positive number.
- Success: `200 { message: 'done', cart }` (new cart) or `200 { message: 'done', newCart }` (existing cart).
- Errors: `400 invalid product or not suitable product quantity` · `400 \`this quantity not available now the available quantity is ${myProduct.stok}\`` (from a `forEach` callback).
- Side effects / **quirks**:
  - `findOne({ _id: productId, stok: { $gte: quantity } })`; `cartModel.findOne({ userId }).lean()`.
  - Existing cart: `products.find(...)` merges quantity and `totalProductPrice += quantity * priceAfterDiscount`; if absent pushes `{ productId, quantity, totalProductPrice: quantity * priceAfterDiscount }`; recomputes `supTotal` by re-fetching **every** product with `findById` (`+= (priceAfterDiscount * quantity) || 0`); `findOneAndUpdate({ userId }, { products, supTotal }, { new: true })`.
  - New cart: creates `{ userId, products: [...], supTotal: priceAfterDiscount * quantity }`; `myProduct.stok -= quantity` and `save()` — **stock is decremented only when the cart is first created**.

### T2 — `DELETE /cart` · User+
- Validation: `body.productId` required.
- Success: `200 { message: 'removed', newCart }`.
- Errors: `404 this product has been removed from data` · `404 this user cart is empty` · `not founded product for remove it` (**no cause → 500**).
- Side effects / quirk: `let supTotal = userCart.supTotal`; `products.forEach(async ...)` splices matching item and subtracts `findProduct.priceAfterDiscount * product.quantity`; `await userCart.save()` then `findOneAndUpdate({ userId }, { products, supTotal }, { new: true })`.

### T3 — `PUT /cart/increamentquantity` · User+
- Validation: `body.productId` required; `quantity` optional; `defaultQuantity = 1`.
- Success: `200 { message: 'done', newCart }`.
- Errors: `400 invalid product or not suitable product quantity` · `not founded cart for this user` (no cause → 500) · `400 \`this quantity not available now the available quantity is ${myProduct.stok}\``.
- Side effects / quirk: `findOne({ _id, stok: { $gte: quantity || 1 } })`; `findOne({ userId }).lean()`; `products.forEach(async ...)` increments quantity, `supTotal += priceAfterDiscount * (quantity || 1)`, `totalProductPrice += ...`; `console.log(product.quantity + (quantity || 1))`; `findOneAndUpdate`.

### T4 — `PUT /cart/dicreamentquantity` · User+
- Success: `200 { message: 'done', newCart }`.
- Errors: `not founded cart for this user` (no cause → 500) · `400 invalid product or not suitable product quantity` · `invalid quantity` (no cause → 500) · `400 you removed your product from cart`.
- Side effects / quirk: cart lookup before product lookup; `findOne({ _id, stok: { $gte: quantity || 1 } })`; if new quantity `< 0` error, if `== 0` splice + error, else decrement and subtract from `supTotal` and `totalProductPrice`; `console.log(quantity || 1)`; `findOneAndUpdate`.

### T5 — `DELETE /cart/deletecart` · User+
- Success: `200 { message: 'cart deleted success' }`.
- Errors: `404 cart is empty` · `404 this product has been removed from data` (inside `map(async ...)`, so may not reach the handler's response).
- Side effects: `findOneAndDelete({ userId })` removes cart first; `userCart.products.map(async ...)` restocks each `findById` product by `+= product.quantity` and saves.

### T6 — `GET /cart` · User+
- Success: `200 { message: 'success', cartProducts, supTotal: userCart.supTotal, _id: userCart._id }`; or `200 { message: 'your cart is empty' }` when all references were stale.
- Errors: `400 your cart is empty` (no cart document).
- Side effects: prune products whose `findById` returns falsy (`splice`, `supTotal -= totalProductPrice`), `save()`; collect ids, `find({ _id: { $in: ids } }).populate({ path: 'brandId', select: 'name logo' }).select('title colors sizes price priceAfterDiscount brandId images categoryId subCategoryId')`; nested loop builds `cartProducts` entries `{ product, quantity, totalProductPrice }` in **product-query order**, not cart order.

---

## 8. Coupon — 5 endpoints (`src/modules/coupon/`)

### CO1 — `POST /coupon` · Admin+
- Chain: auth(private) → logout → `validationCoreFunction(createCouponSchema)` → `createCoupon` (wrapped).
- Validation: `body.couponCode` (5–55 chars) required, `couponAmount` (1–100) required, `fromDate` required (greater than `Date.now() - 24h`), `toDate` required (`joi.date().greater(joi.ref('fromDate'))`), `isPercentage`, `isFixedAmount` optional booleans.
- Success: `200 { message: 'success', coupon }`.
- Errors: `409 duplicate couponeCode` · `400 select if the coupon is percentage or fixed amount` · `400 please select a valid date range for this coupon` · `400 enter a valid from date and` · `400 the end date should be greater than start date ` (trailing space) · `400 coupon not created`.
- Side effects: `findOne({ couponCode })`; `(!isFixedAmount && !isPercentage) || (isFixedAmount && isPercentage)` check; `moment().isAfter(fromDate)`; `moment(toDate).isSameOrBefore(fromDate)`; create with `couponAssignedtoUsers: [{ userId: req.user._id, maxUsage: 3 }]`, `createdBy: req.user._id`.

### CO2 — `PUT /coupon/:id` · Admin+
- Validation: `params.id` required; body optional `couponCode`, `couponAmount`, `fromDate`, `toDate` (`joi.date().greater(Date.now())`).
- Success: `200 { message: 'success', findCoupon }`.
- Errors (exact branches, in source order):
  - `404 this coupon not founded`
  - `400 duplicate couponeCode enter a different one`
  - `400 enter a new coupon Amount`
  - `400 enter a new or a valid from date and to date`
  - `400 the end date should be greater than start date `
  - `400 the end date and start date should be greater than this day`
  - `400 enter a new from date`
  - `501 the end date should be greater than start date and start date from this day` (**cause 501**)
  - `400 enter a new or valid to date`
  - `501 the end date should be greater than start date and greater than this day and start date from this day` (**cause 501**)
  - `400 the end date should be greater than this day`
- Side effects / quirk: `findOne(couponCode)` (string arg, not `{ couponCode }`) in the duplicate check; `moment(...).isSame/isBefore/isAfter/isSameOrAfter`; branches for `fromDate && toDate`, `fromDate` only, `toDate` only; `save()`.

### CO3 — `DELETE /coupon/:id` · Admin+
- Validation: `params.id` required.
- Success: `200 { message: 'deleted done' }`.
- Errors: `404 this coupon is not founded` · `400 this coupon do not created by this Admin`.
- Side effects: `userModel.findById(req.user._id)`; `couponModel.findById(id)`; Admin-only ownership check `user.role == 'Admin' && user._id.toString() != findCoupon.createdBy.toString()`; `findByIdAndDelete(id)`. SuperAdmin bypasses the check.

### CO4 — `GET /coupon` · User+
- Success: `200 { message: 'success', coupons }`.
- Errors: `404 this user not have a coupon`.
- Side effects: `find({ 'couponAssignedtoUsers.userId': req.user._id })`.

### CO5 — `GET /coupon/allcoupons` · Admin+
- Success: `200 { message: 'success', coupons }`.
- Errors: `404 no founded coupons for this Admin` (Admin with none) · `404 no founded coupons` (SuperAdmin with none).
- Side effects: `userModel.findById(req.user._id)`; Admin → `find({ createdBy: user._id })`; otherwise `find()`.

**Coupon validator used by orders** (`src/utils/couponValidation.js`) — returns `true` or `{ msg }`, wrapped by orders as `400 <msg>`:
- `please enter a valid coupon` (no coupon doc)
- `coupon has expired` (`couponStatus == 'Expired'` or `moment(toDate).isBefore(moment())`)
- `coupon dosn’t started yet` (curly apostrophe; `couponStatus == 'Valid'` and `moment().isBefore(moment(fromDate))`)
- `this user not assigned for this coupon` (also `notAssigned: true`)
- `exceed the max usage for this coupon` (`maxUsage <= usageCount`)

---

## 9. Order — 6 endpoints (`src/modules/order/`)

### O1 — `POST /order/:productId` · User+
- Chain: auth(available) → logout → `validationCoreFunction(orderProductSchema)` → `createOrder` (wrapped).
- Validation: `params.productId` required; `body` required `quantity`, `address`, `phoneNumbers`, `paymentMethod`, `city`, `state`; `couponCode` optional.
- Success: `201 { message: 'done', order }` (cash) or `201 { message: 'done', order, checkOutLink: orderSession.url }` (card).
- Errors: `400 <coupon validation msg>` · `404 invalid product please check your quantity` · `400 please select another product` (coupon too large, percentage and fixed branches) · `400 order not created`.
- Side effects (exact order):
  1. If `couponCode`: `findOne({ couponCode }).select('isPercentage isFixedAmount couponAmount couponAssignedtoUsers')`; `isCouponValid({ couponCode, userId })`; `req.coupon = coupon`.
  2. `findOne({ _id: productId, stok: { $gte: quantity } })`; snapshot `{ productId, quantity, title, price: priceAfterDiscount, finalPrice: priceAfterDiscount * quantity, images }`; `supTotal = finalPrice`.
  3. `paidAmount`: percentage → `supTotal - (supTotal * (couponAmount || 0)) / 100` (guard `(couponAmount/100) * priceAfterDiscount > priceAfterDiscount`); fixed → `supTotal - couponAmount` (guard `couponAmount > priceAfterDiscount`); else `supTotal`.
  4. `orderStatus = paymentMethod == 'cash' ? 'placed' : 'pending'`; create `{ userId, productId, address, phoneNumbers, orderStatus, paymentMethod, supTotal, products, paidAmount, couponId: req.coupon?._id }`.
  5. Card only: `new Stripe(STRIPE_SECRET_KEY)`; coupon create `percent_off: couponAmount` or `amount_off: couponAmount * 100, currency: 'EGP'`; `req.couponId = coupon.id`; `jwt.sign({ orderId }, ORDER_TOKEN)`; `paymentCoreFunctions({ payment_method_types: [order.paymentMethod], mode: 'payment', customer_email: req.user.email, metadata: { orderId: order._id.toString() }, success_url: 'https://tradly-front.vercel.app/#/payment-success/${token}', cancel_url: 'https://tradly-front.vercel.app/#/payment-cancel/${token}', line_items: [{ price_data: { currency: 'EGP', product_data: { name: product.title }, unit_amount: product.price * 100 }, quantity: product.quantity }], discounts: req.couponId ? [{ coupon: req.couponId }] : [] })`.
  6. Coupon `couponAssignedtoUsers.map(...)` increments `usageCount` for the user, then `save()`.
  7. `findById(productId)`, `stok -= quantity`, `productExist.save()` (**not awaited**).
  8. `findOne({ userId })` cart; `products.find(async ...)` splices matching item and `supTotal -= quantity * priceAfterDiscount`; `save()`.
  9. `orderCode = \`${req.user.userName}_${nanoid(3)}\``; build `orderInvoice { items, supTotal, paidAmount, orderCode, date: order.createdAt, shipping: { name, address, city, state, country: 'Egypt' } }`; PDF/QR calls are commented out.
  10. `await sendEmail({ to: req.user.email, subject: 'Order Confirmation', html: '<h1>please find your invoice below</h1>' })` — **awaited here** (unlike auth); attachments commented out. `console.log(orderSession)`.

### O2 — `POST /order/orderallcartproducts/:cartId` · User+
- Validation: `params.cartId` required; body required `address`, `phoneNumbers`, `paymentMethod`, `city`, `state`; `couponCode` optional.
- Success: `201 { message: 'done', order }` or `201 { message: 'done', order, checkOutLink: orderSession.url }`.
- Errors: `400 please fill your cart first` · `400 <coupon validation msg>` · `400 please select another cart or add additional products` (percentage/fixed guard) · `404 your cart may include deleted products` · `400 order not created`.
- Side effects: `cartModel.findById(cartId)`; `supTotal = cart.supTotal`; coupon logic as O1 but guard compares against `cart.supTotal`; per-product snapshot loop with `findById` and `finalPrice = priceAfterDiscount * product.quantity`; order object has **no `productId`**; same Stripe/token/URL/line_items logic; coupon increment uses `for...of`; for each cart product `stok -= product.quantity` + `await save()`; `cart.products = []`, `cart.supTotal = 0`, `await cart.save()`; same `orderCode`/invoice/email/response as O1.

### O3 — `PATCH /order/successorder?token=` · Public
- Chain: `validationCoreFunction(successPaymentSchema)` → `successPayment` (wrapped). `query.token` required.
- Success: `200 { message: 'confirmed', order }`.
- Errors: `400 invalid orderId` · unexpected token verify failure → `500 request Error`.
- Side effects: `jwt.verify(token, ORDER_TOKEN)`; `findOne({ _id: decodedData.orderId, orderStatus: 'pending' })`; collect product ids; `find({ $and: [{ _id: { $in: productIds } }, { stok: 0 }] }).populate(brandId/categoryId/subCategoryId 'customId')`; if any, `deleteMany` with same filter and for each: `delete_resources_by_prefix` + `delete_folder` on `PROJECT_FOLDER/Categories/{categoryId.customId}/Subcategory/{subCategoryId.customId}/**Brand**/{brandId.customId}/Products/{customId}` (**`Brand/` segment — different from product controller**); `order.orderStatus = 'confirmed'`; `save()`.

### O4 — `PATCH /order/cancelorder?token=` · Public
- Validation: `query.token` required.
- Success: `200 { message: 'canceled', order }`.
- Errors: `400 invalid orderId` · `404 this coupon is not founded` · unexpected token failure → `500 request Error`.
- Side effects: `findOne({ _id: decodedData.orderId })` (any status); `orderStatus = 'canceled'` + `save()`; for each product `findById` → `stok += product.quantity` + `save()`; if `order.couponId`: `findById`, decrement `usageCount` for the user, `save()`; then `orderModel.deleteOne({ _id: decodedData.orderId })` (**both status change and deletion — preserve**). Response returns the in-memory `order` object.

### O5 — `PATCH /order/deliverorder?orderId=` · Admin+
- Validation: `query.orderId` required ObjectId.
- Success: `200 { message: 'order deliverd successfully', order }`.
- Errors: `404 invalid order` · unexpected → `500 request Error`.
- Side effects: `findOneAndUpdate({ _id: orderId, orderStatus: { $nin: ['deliverd', 'canceled', 'pending', 'rejected'] } }, { orderStatus: 'deliverd' }, { new: true })`; same zero-stock deletion and `Brand/` Cloudinary path as O3; returns updated order.

### O6 — `GET /order` · User+
- Success: `200 { message: 'success', orders }`.
- Errors: `404 you don’t have orders history` (curly apostrophe).
- Side effects: `find({ userId, orderStatus: { $ne: 'canceled' } })` — canceled orders are excluded from history.

---

## 10. Wishlist — 7 endpoints (`src/modules/wishlist/`)

### W1 — `POST /wishlist?productId=&brandId=` · User+
- Chain: auth(available) → logout → `validationCoreFunction(addToWishlistSchema)` → `addtoWishlist` (wrapped).
- Validation: `query.productId`, `query.brandId` optional ObjectIds.
- Success (first wishlist): `201 { message: 'wishlist created successfully', wishlist }`.
- Success (existing): `200 { message: 'added success', userWishlist }`.
- Errors: `404 this product has been deleted` · `404 this brand has been deleted` · `400 wishlist not created` · `409 this Product already added to wishlist one time` (capital P) · `409 this brand already added to wishlist one time`.
- Side effects: `findOne({ userId })`; on create pushes **full documents** from `findById` into `products`/`brands`; on existing, duplicate check via `item.toString() == id.toString()` then `push(fullDoc)`; `save()`.

### W2 — `PATCH /wishlist/removeproduct/:productId` · User+
- Success: `200 { message: 'product removed successfully', userWishlist }`.
- Errors: `404 you do not have a wishlist` · `select product to remove it` (no cause → 500; unreachable via validated route) · `404 not founded product to remove it` · `400 invalid product id`.
- Side effects: compare `products.length` before/after splice loop; `save()`.

### W3 — `PATCH /wishlist/removebrand/:brandId` · User+
- Success: `200 { message: 'brand removed successfully', userWishlist }`.
- Errors: `404 you do not have a wishlist` · `select brand to remove it` (no cause → 500) · `404 not founded brands to remove it` · `400 invalid brand id`.
- Side effects: same before/after length check on `brands`; `save()`.

### W4 — `PATCH /wishlist/removeallproducts` · User+
- Success: `200 { message: 'products removed successfully' }`.
- Errors: `404 you do not have a wishlist to remove from it` · `400 no products to remove it`.
- Side effects: `products = []`; `save()`.

### W5 — `PATCH /wishlist/removeallbrands` · User+
- Success: `200 { message: 'brands removed successfully' }`.
- Errors: `404 you do not have a wishlist to remove from it` · `400 no brands to remove it`.
- Side effects: `brands = []`; `save()`.

### W6 — `GET /wishlist/products` · User+
- Success: `200 { message: 'success', wishlistProducts: products }`.
- Errors: `404 you may not have a wishlist or not have products in it` · `400 products may be deleted`.
- Side effects: prune refs with `findById`, `save()`; `find({ _id: { $in: wishlist.products } }).select('title colors sizes price priceAfterDiscount brandId images categoryId subCategoryId').populate([brandId 'name logo', categoryId 'name image', subCategoryId 'name image'])`.

### W7 — `GET /wishlist/brands` · User+
- Success: `200 { message: 'success', wishlistBrands: brands }`.
- Errors: `404 you may not have a wishlist or not have brands in it` · `400 brands may be deleted`.
- Side effects: prune refs with `brandModel.findById`, `save()`; `find({ _id: { $in: wishlist.brands } }).select('name logo')`.

---

## 11. Reviews — 3 endpoints (`src/modules/reviews/`)

### R1 — `POST /review?productId=` · User+
- Chain: auth(available) → logout → `validationCoreFunction(addReviewSchema)` → `addReview` (wrapped).
- Validation: `query.productId` required ObjectId; `body.reviewRate` required number 1–5; `body.reviewComment` optional string 5–255.
- Success: `201 { message: 'review done success', review, product }`.
- Errors: `403 you made review in this product` · `400 you should buy product first` · `400 review not created please try again`.
- Side effects: `findOne({ productId, userId })` duplicate check; `orderModel.findOne({ userId, 'products.productId': productId, orderStatus: 'deliverd' })` (**`deliverd` spelling**); `reviewModel.create({ userId, productId, reviewComment, reviewRate })`; recalc `product.rate = Number(sumOfRates / reviews.length).toFixed(2)` and `save()`.

### R2 — `PUT /review/:reviewId` · User+
- Validation: `params.reviewId` required; body optional `reviewRate`, `reviewComment`.
- Success: `200 { message: 'review updated success', review }`.
- Errors: `404 not founded review` · `404 this product has been removed from data` · `400 enter new comment` · `400 enter new Rate`.
- Side effects: `findOne({ _id: reviewId, userId: req.user._id })`; `findById(review.productId)`; `save()`; recalc `product.rate` with same `toFixed(2)` formula and `save()`.

### R3 — `DELETE /review/:reviewId` · User+ (SuperAdmin can delete any)
- Success: `200 { message: 'delete successfully' }` (both branches).
- Errors: `404 this review not founded` · `400 this product is deleted` · `401 you not authorized to delete this`.
- Side effects: `findById(reviewId)`; `productModel.findById`; `userModel.findById(req.user._id)`; SuperAdmin branch (`review.userId != user._id && role == 'SuperAdmin'`) deletes then recalcs rating; non-owner non-SuperAdmin → 401; owner branch deletes then recalcs; `findByIdAndDelete(reviewId, { new: true })` in both branches; rating recalc uses `Number(sumOfRates / reviews.length).toFixed(2)` — division by zero yields `"NaN"`/`"Infinity"` string, preserved.

---

## 12. Cross-cutting side effects and external integrations

### 12.1 Cloudinary folder templates (`PROJECT_FOLDER` = env)

| Resource | Folder | Delete calls |
|---|---|---|
| User profile | `Users/{customId}` | `delete_resources_by_prefix` + `delete_folder` |
| Brand | `Brands/{customId}` | `delete_resources_by_prefix` + `delete_folder` |
| Category | `Categories/{customId}` | `delete_resources_by_prefix` + `delete_folder` |
| SubCategory | `Categories/{category.customId}/Subcategory/{customId}` | `delete_resources_by_prefix` only |
| Product create/update | `Categories/{category.customId}/Subcategory/{subCategory.customId}/Products/{customId}` | `delete_resources(publicIds)` on replace/create failure |
| Product delete | same as above using populated category/subcategory | `delete_resources` + `delete_folder` |
| Order success/deliver zero-stock | `Categories/{category.customId}/Subcategory/{subCategory.customId}/Brand/{brand.customId}/Products/{customId}` | `delete_resources_by_prefix` + `delete_folder` |
| Global error cleanup | `req.imagePath` | `delete_resources_by_prefix` + `delete_folder` |

`req.imagePath` is set in every upload path **after** successful upload so a later failure deletes the partial folder.

### 12.2 Other side effects

- **Email** (`sendEmail`, Gmail SMTP, port 465, `from = process.env.EMAIL`):
  - signup: subject `e-commerce`, text `success signUp , please virefy your email with otp` (not awaited).
  - OTP: subject `e-commerce`, text `your OTP code is ${OTP}` (not awaited).
  - order: subject `Order Confirmation`, html `<h1>please find your invoice below</h1>` (awaited in both order flows).
- **Stripe test/live keys** from `STRIPE_SECRET_KEY`; coupon create + Checkout Session in O1/O2; test dashboard needed for verification.
- **Cron jobs** (`index.js` → `src/utils/cron.js`): coupon expiry marking and unverified-account cleanup (README says every 5 minutes / older than 30 minutes). Starting the app mutates DB.
- **Uploads directory**: OCR/visual search write `./uploads/${file.originalname}` and `./uploads/preprocessed_${file.originalname}`; files are never deleted (calls are commented out).
- **External classifier**: `https://a653-197-121-178-217.ngrok-free.app/predictTourismAPI`; may be unreachable — record as baseline failure if so.

---

## 13. Preserved legacy quirks register (D4 — user confirmed "preserve everything")

| # | Quirk | Where |
|---|---|---|
| 1 | Status `209` on product detail | P5 |
| 2 | `"added done"`, `"addad done"`, `"upbated done"`, `"succeess"`, `"deliverd"` spellings | C1, S1, S2, S5, O5 |
| 3 | `brand.arName = name` in update | B2 |
| 4 | `findOne(brandId)` / `findOne(couponCode)` instead of `findById` / `{ couponCode }` | B3, CO2 |
| 5 | Inverted `if (deletedUser)` → `404 this user not founded` on success | U3 |
| 6 | Hard-coded `'ecommerce__'.length` while auth uses `BEARERKEY.length` | U7 |
| 7 | `forgetPassword` selects only `OTP` but checks `isConfirmEmail` | A6 |
| 8 | `unsupscribeEmail` calls `findById(id).isConfirmEmail` without null guard | A5 |
| 9 | Stock decremented only when cart is created | T1 |
| 10 | `forEach(async ...)` / `map(async ...)` with `next()` inside callbacks but handler returns anyway | T1, T2, T3, T4, T5, O1 |
| 11 | `productsLength` undefined when `/products/filter` has no query keys → 500 | P9 |
| 12 | Hard-coded ngrok classifier URL and `parseInt(30)` for `numOfPages` | P8 |
| 13 | `Brand/` segment in order zero-stock Cloudinary path | O3, O5 |
| 14 | Cancel both marks `canceled` and deletes the order | O4 |
| 15 | `sendEmail` not awaited in signup/OTP, awaited in orders | A1, A3, O1, O2 |
| 16 | `productExist.save()` not awaited in O1 | O1 |
| 17 | Rating `toFixed(2)` with zero reviews → `"NaN"`/`"Infinity"` | R1–R3 |
| 18 | Coupon `cause: 501` branches | CO2 |
| 19 | Multer `fileFilter` double `cb()` and debug logs | global upload (D10) |
| 20 | Debug `console.log` of tokens/secrets/users across auth, middleware, controllers | global (HTTP-neutral) |
| 21 | History excludes `orderStatus: 'canceled'` | O6 |
| 22 | Admin-only coupon deletion based on `createdBy`; Admin search restricted to SuperAdmin in controller | CO3, U6 |

---

## 14. WIP deviations from the baseline (do not treat as intended behavior)

| File | Current defect | Observable effect | Resolution gate |
|---|---|---|---|
| `src/modules/auth/auth.setrvice.js` | Empty class; import `"./user/user.reposatory"` missing `.js` | `ERR_MODULE_NOT_FOUND` if imported; currently not imported anywhere | D2 / Step 1.4 |
| `src/modules/auth/user/user.service.js` | `getAllUsers` calls undefined `next`, literal uses `cause: 403` | Unhandled rejection for `/user` with zero users | D1 / Step 4.2 |
| `src/modules/auth/user/user.service.js` | `deleteMyAccount(req, res)` vs controller call `deleteMyAccount(req.user._id, res)` | Broken if wired | D2 / Step 4.5 |
| `src/services/cloudinaryService.js` | `checkFileUploaded` uses undefined `next`; `uplaodImages` calls `imageCustomIdExist` without `this` | `/user/profile_pic` → `500 request Error` | D2 / Step 1.4 |
| `src/services/multerCloudinary.js` | Dead `MulterServices` class | No runtime effect | Step 1.4 |
| `src/index.router.js` | WIP import points to `src/modules/auth/user/user.router.js` while original `src/modules/user/*` files are deleted in working tree | `/user` behavior comes from the WIP files | Step 4 |

> **Verification note:** Step 0.1 was approved without an archived Postman snapshot. The "before" response set exists only in the user's Postman history. Any drift discovered later must be compared against this written contract and the user's retained results.

---

## 15. Review checklist for any refactor step

- [ ] Route path, method, and middleware order unchanged.
- [ ] Success status and JSON keys unchanged (including typos and `209`).
- [ ] Every error message and `cause` unchanged, including errors without `cause` (500).
- [ ] Query/populate/select/lean semantics unchanged.
- [ ] Cloudinary folder string and cleanup call unchanged.
- [ ] Token payload, expiry, bearer prefix, role arrays unchanged.
- [ ] Email subject/body and await/not-await timing unchanged.
- [ ] Known quirks in section 13 still present.
- [ ] No WIP defect from section 14 accidentally becomes the "new" intended behavior without approval.
