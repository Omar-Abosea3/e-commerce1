# Aggressive API Cleanup Plan

> Status: **Not implemented** — saved for later execution.
>
> Scope: reduce redundant endpoints and consolidate overlapping operations into fewer, clearer endpoints. This is an **API-breaking change**; frontend route calls and some response shapes must be updated accordingly.

## 1. Endpoint Inventory

Current route count: **69** endpoints.

| Module | Current routes |
|---|---:|
| Auth | 8 |
| User | 7 |
| Categories | 6 |
| SubCategories | 6 |
| Brands | 6 |
| Coupon | 5 |
| Cart | 6 |
| Wishlist | 7 |
| Reviews | 3 |
| Products | 9 |
| Order | 6 |

Target after aggressive cleanup: approximately **54–55** endpoints.

## 2. Target Route Changes

### 2.1 Categories, SubCategories, Brands — merge search into list

Remove:

- `GET /categories/search?searchKey=...`
- `GET /subcategories/search?searchKey=...`
- `GET /brands/search?searchKey=...`

Replace with query param on existing list endpoints:

- `GET /categories?searchKey=...`
- `GET /subcategories?searchKey=...`
- `GET /brands?searchKey=...`

Reason:

- Search handlers are the same list query with an added `$or` regex on `name` / `arName`.
- One optional query parameter covers both list and search.
- Brand search currently selects `arName` and `arSlug` while list does not; unify the selected fields (additive fields to list response).

Implementation notes:

- Make `searchKey` optional in the validation schema for the list route.
- Repository: add optional search support to the list query or reuse existing search query when `searchKey` is present.
- Service: branch on `searchKey` inside the list service method and remove the separate search service method.
- Controller: keep one list handler; remove search handler.
- Delete unused search schemas and old route entries.

---

### 2.2 Products — merge list, search, and filter

Remove:

- `GET /products/search?searchKey=...`
- `GET /products/filter`

Keep one unified endpoint:

- `GET /products?searchKey=...&sort=...&page=...&size=...&<filters>`

Reason:

- `GET /products/filter` already uses `ApiFeatures` for filtering, searching, sorting, and pagination.
- `GET /products/search` duplicates the search behavior with a narrower query.
- `GET /products` only handles optional `page`/`size` pagination.
- One endpoint gives consistent response and validation behavior.

Implementation notes:

- Keep `ProductRepository.findAll` / `findAllPaginated` / `findForFilter` only as needed; ideally use one base query with select/populate and apply `ApiFeatures` conditionally.
- `GET /products/filter` response includes `numOfPages`; `/` and `/search` response shapes did not. Decide and standardize the unified response, e.g. always include `numOfPages` or include it only when pagination query is present.
- Standardize selected fields: current list methods differ on `appliedDiscount`; search method differs on `arTitle`/`arDesc`; filter no-query select includes `appliedDiscount`. Pick one superset or preserve exact fields per branch.
- Preserve `GET /products/product/:id` for full product details + reviews + user coupons.
- Keep `POST /products/search` (OCR) and `POST /products/search-image` (image recognition) separate unless the optional merge below is also accepted.

Optional merge:

- Combine `POST /products/search` and `POST /products/search-image` into one endpoint:
  - `POST /products/search-image?mode=ocr|vision`
- Reason: both upload an image and search products.
- Caveat: different processing pipelines and different response fields (`text` vs `data.name`), so this is lower priority and adds branching complexity.

---

### 2.3 User — merge list and search

Remove:

- `GET /user/`
- `GET /user/search?searchKey=...`

Keep:

- `GET /user?searchKey=...`

Behavior:

- Requires SuperAdmin only.
- Without `searchKey`: returns all users.
- With `searchKey`: filters by email / firstName / lastName / gender regex.

Reason:

- Both handlers only differ by applying a filter.
- Current `/user/search` middleware permits Admin, but service throws 403 for non-SuperAdmin; merge under the SuperAdmin role.

Implementation notes:

- Make `searchKey` optional query validation.
- Keep `DELETE /user` as-is (it already combines self-delete and SuperAdmin delete-by-id); `deleteMyAccount` service method is dead code and not an endpoint.
- Fix nothing else as part of route consolidation unless explicitly requested; note `GET /user/logout` should ideally be converted to `POST` separately.

---

### 2.4 Auth — remove redundant forget-password pre-check

Remove:

- `POST /auth/forgetpassword`

Keep:

- `POST /auth/forgetpassword/:id` as the combined OTP verification + password reset endpoint.

Reason:

- `forgetPassword` only checks `{ _id: id, OTP }` and returns success; it changes no state.
- `resetPassword` already checks the same `{ _id: id, OTP }` and updates the password.
- The pre-check creates an extra request and duplicate OTP lookup.

Caveat:

- If the frontend uses `POST /auth/forgetpassword` to display an “OTP valid” step before showing the new-password form, either keep the route or replace it with a dedicated `POST /auth/verify-otp` endpoint.

Do not merge:

- `POST /auth/confirmemail` and `POST /auth/unsubscribe` — different actions (activate account vs delete unconfirmed account).

---

### 2.5 Order — unify order creation endpoints

Remove:

- `POST /order/:productId`
- `POST /order/orderallcartproducts/:cartId`

Keep one checkout endpoint:

- `POST /order`

Support two input modes:

- Body contains `productId` + `quantity`: buy one product directly.
- No `productId` (or `source: "cart"`): checkout the authenticated user's cart.

Reason:

- `createOrder` and `fromCartToOrder` duplicate order creation, coupon validation, paid-amount calculation, Stripe session creation, coupon usage increment, stock adjustment, cart cleanup, and confirmation email.
- `fromCartToOrder` currently fetches cart by `cartId` without verifying it belongs to `req.user` — an ownership security issue. Using the user's own cart eliminates the need for `cartId` in the URL.
- One endpoint = one payment/order flow.

Implementation notes:

- Keep `PATCH /order/successorder` and `PATCH /order/cancelorder` as distinct payment-result callbacks unless frontend redirect URLs are also updated.
- Keep `PATCH /order/deliverorder` (admin) and `GET /order/` (user history).
- Extract the shared order-creation logic into one service flow and branch only on input source.
- Preserve existing non-awaited `.save()` quirks only if exact behavior preservation is required; otherwise fix them intentionally in this cleanup.
- Validate request body for both product and cart checkout modes; update order validation schemas.

---

### 2.6 Cart — consolidate quantity mutations and clear/remove

Remove:

- `PUT /cart/increamentquantity`
- `PUT /cart/dicreamentquantity`
- `DELETE /cart/deletecart`

Target:

- `POST /cart` — add product or increment existing quantity
- `PATCH /cart` — update quantity (supports increasing/decreasing; quantity `0` or resulting `<= 0` removes item)
- `DELETE /cart` — clear cart; optionally accept `productId` to remove one item (or use `DELETE /cart/:productId` + `DELETE /cart` for clear-all if cleaner)
- `GET /cart` — get cart

Reason:

- `increamentCounter` duplicates the increment branch of `addToCart`.
- `dicreamentCounter` duplicates quantity update logic and currently removes an item at zero but then throws an error.
- `removeFromCart` and `deleteCart` both remove content; one DELETE endpoint with optional product target can handle both.
- Existing methods also have inconsistent stock behavior: stock is reduced only when creating a new cart; increment/decrement do not adjust stock. Consolidation should define and apply one stock policy.

Implementation notes:

- Update `cart.validationSchema.js` for `PATCH /cart` and optional product removal.
- Replace multiple service methods with focused methods on `CartService`: `addToCart`, `updateCartQuantity`, `deleteCart`, `getUserCart`.
- Decide stock semantics intentionally:
  - Option A: decrement stock when adding/increasing and restore on decrease/removal/clear.
  - Option B: maintain current stock behavior but centralize it in one place.
- Return consistent response shape from all mutations.

---

### 2.7 Wishlist — consolidate add / get / remove

Target:

- `POST /wishlist` — add product and/or brand (body or query)
- `GET /wishlist` — return both wishlist products and wishlist brands (or `?type=products|brands` if keeping separate responses)
- `DELETE /wishlist` — remove:
  - `?productId=...` — remove one product
  - `?brandId=...` — remove one brand
  - `?type=products` or `?type=brands` — remove all of that type
  - no target — clear all wishlist items (optional)

Remove:

- `GET /wishlist/products`
- `GET /wishlist/brands`
- `PATCH /wishlist/removeproduct/:productId`
- `PATCH /wishlist/removebrand/:brandId`
- `PATCH /wishlist/removeallproducts`
- `PATCH /wishlist/removeallbrands`

Reason:

- Product and brand removal implementations are nearly identical (find wishlist, splice matching ID, save).
- Remove-all product/brand implementations are identical except for the array field.
- Separate getters require two requests and duplicate the same cleanup/populate logic.
- One `DELETE /wishlist` with query params covers all removal cases.

Implementation notes:

- Response shape changes:
  - Current `GET /wishlist/products` returns `wishlistProducts`.
  - Current `GET /wishlist/brands` returns `wishlistBrands`.
  - Combined endpoint should return `{ message: "success", wishlistProducts, wishlistBrands }` or support `?type=` for backward compatibility.
- Reuse one helper in `WishlistService` for removing a product or brand by ID, and one for clearing by type.
- Keep `POST /wishlist` handling both `productId` and `brandId`.
- Update validation schemas for query-based DELETE or body-based DELETE (prefer query params because DELETE bodies are inconsistently supported by clients/proxies).

---

## 3. Endpoints Explicitly Kept As-Is

| Endpoint(s) | Reason |
|---|---|
| `GET /coupon` + `GET /coupon/allcoupons` | Different auth scope: user assigned coupons vs admin management. Merging risks leaking coupons to normal users. |
| `PATCH /order/successorder` + `PATCH /order/cancelorder` | Separate payment-result callbacks; only merge if frontend redirect URLs are updated. |
| `POST /auth/confirmemail` + `POST /auth/unsubscribe` | Opposite side effects: activate vs delete unconfirmed account. |
| `GET /user/profile` + `GET /user` | Own profile vs admin user listing; different authorization and purpose. |
| Review endpoints | Add/update/delete are distinct necessary operations. |
| Catalog CRUD + get-one endpoints | Required functionality; only catalog `/search` routes are removed. |
| `POST /products/search` + `POST /products/search-image` | Optional merge only; different OCR vs visual recognition pipelines. |
| `DELETE /user` | Already combines self-delete and SuperAdmin delete-by-id via optional `id`. |
| `PATCH /order/deliverorder` + `GET /order/` | Required admin delivery and user order history. |

## 4. Files Expected To Change When Implemented

- Routers:
  - `src/modules/categories/category.router.js`
  - `src/modules/subCategories/subCategory.router.js`
  - `src/modules/Brands/brand.router.js`
  - `src/modules/Products/product.router.js`
  - `src/modules/auth/user/user.router.js`
  - `src/modules/auth/auth.router.js`
  - `src/modules/order/order.router.js`
  - `src/modules/cart/cart.router.js`
  - `src/modules/wishlist/wishlist.router.js`
- Controllers:
  - Matching module controllers for all above.
- Services:
  - Matching module services; remove duplicate methods and add unified methods.
- Repositories:
  - `product.repository.js` if unifying list/search/filter queries.
  - `category.repository.js`, `subCategory.repository.js`, `brand.repository.js` if adding optional search to list queries.
  - `order.repository.js` only if needed.
- Validation schemas:
  - `category.validationSchema.js`
  - `subCategory.validationSchema.js`
  - `brand.validationSchema.js`
  - `product.validationSchema.js`
  - `user.validationSchema.js`
  - `auth.validationSchema.js`
  - `order.validationSchema.js`
  - `cart.validationSchema.js`
  - `wishlist.validationSchema.js`
- Possibly middleware/auth docs or `.env` not required.

## 5. Implementation Order

1. Catalog search merges (categories → subcategories → brands).
2. User list/search merge.
3. Product list/search/filter merge.
4. Remove redundant auth forget-password pre-check.
5. Cart consolidation.
6. Wishlist consolidation.
7. Order creation consolidation.
8. Optional product image-search merge.
9. Update validation schemas and controllers at each step.
10. Run route smoke test and compare remaining route table.

## 6. Verification Checklist

- Route table has no old duplicate paths.
- All controller handlers bound correctly.
- Same HTTP methods and middleware order for remaining routes, except intentional auth changes where noted.
- No `utils/` imports and no direct model/cloudinary imports regressed.
- `node --check` passes for every changed file.
- `import './src/index.router.js'` succeeds.
- Route smoke test output matches target route map.
- Server boots successfully on a test port with isolated DB env.
- If old frontend is still deployed, decide whether to keep temporary aliases before deleting old routes.

## 7. Breaking-Change Notes

- All removed routes will return the generic `in-valid routing` response unless aliases are kept.
- Response shapes change for:
  - Products unified list response (e.g. `numOfPages` handling).
  - Wishlist combined GET response.
  - Cart unified mutation responses.
  - Order unified create endpoint body/params.
- Auth flow: removing `POST /auth/forgetpassword` requires frontend to call reset endpoint directly with `id` + `OTP` + `password` + `repassword`.
- Stock behavior fixes in cart/order should be tested carefully because current behavior is inconsistent.
