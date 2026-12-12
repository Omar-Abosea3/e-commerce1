# Tradly — E-Commerce REST API

A modular e-commerce backend built with **Node.js, Express and MongoDB**. Tradly covers the complete shopping lifecycle: account creation and email verification, a bilingual product catalog, cart and wishlist management, coupons, Stripe checkout, order fulfilment, and verified-purchase reviews.

The API is consumed by the Tradly storefront and is configured for deployment on Vercel.

![Node.js](https://img.shields.io/badge/Node.js-ES%20Modules-339933?logo=node.js&logoColor=white)
![Express](https://img.shields.io/badge/Express-4.x-000000?logo=express&logoColor=white)
![MongoDB](https://img.shields.io/badge/MongoDB-Mongoose-47A248?logo=mongodb&logoColor=white)
![Stripe](https://img.shields.io/badge/Payments-Stripe-635BFF?logo=stripe&logoColor=white)
![Cloudinary](https://img.shields.io/badge/Media-Cloudinary-3448C5&logo=cloudinary&logoColor=white)

---

## Table of Contents

- [Overview](#overview)
- [Highlights](#highlights)
- [Architecture](#architecture)
- [Tech Stack](#tech-stack)
- [Core Features](#core-features)
- [Project Structure](#project-structure)
- [Getting Started](#getting-started)
- [Environment Variables](#environment-variables)
- [Authentication](#authentication)
- [API Reference](#api-reference)
- [Data Model](#data-model)
- [Order and Payment Flow](#order-and-payment-flow)
- [Background Jobs](#background-jobs)
- [Deployment](#deployment)
- [Known Gaps and Roadmap](#known-gaps-and-roadmap)
- [Author](#author)

---

## Overview

Tradly is a 69-endpoint REST API organised into domain modules. Every request flows through a consistent stack:

```text
Router → JWT authentication → session guard → Joi validation → Multer (when uploading files) → Controller → Mongoose model → MongoDB
```

The project uses a bilingual catalog (`name` / `arName`, `title` / `arTitle`, `slug` / `arSlug`) and stores Cloudinary assets in a nested folder hierarchy that mirrors the catalog:

```text
PROJECT_FOLDER/
└── Categories/{categoryId}/
    └── Subcategory/{subcategoryId}/
        └── Products/{productId}/
Brands/{brandId}/
Users/{userId}/
```

When products, categories, brands or users are deleted, the corresponding Cloudinary assets and folders are removed as part of the same workflow. The global error handler also cleans up partially uploaded assets when a request fails.

---

## Highlights

- **69 REST endpoints** across 11 domain modules: auth, users, products, categories, subcategories, brands, cart, wishlist, orders, coupons and reviews.
- **JWT authentication** with bcrypt password hashing, email OTP verification, password reset, Google ID-token sign-in, token refresh on expiry, and logout/session invalidation.
- **Role-based access control** for `User`, `Admin` and `SuperAdmin`, with ownership checks on catalog resources.
- **Bilingual catalog** with category → subcategory → brand → product relationships, slug generation, discount pricing, pagination, filtering, sorting and search.
- **Stock-aware cart and wishlist** workflows, including quantity counters, product/brand wishlists and cart-to-order checkout.
- **Coupons** with percentage or fixed-amount discounts, validity windows, per-user assignment and maximum usage tracking.
- **Stripe Checkout** for card payments, including coupon mapping, signed order tokens in success/cancel URLs and stock/coupon rollback on cancellation.
- **Cash-on-delivery** orders with a complete status lifecycle from `pending` / `placed` to `deliverd` or `canceled`.
- **Cloudinary media pipeline** with nested folders, image replacement and recursive cleanup.
- **Email notifications** through Nodemailer over Gmail SMTP for OTP codes and order confirmations.
- **Product discovery beyond text search**: OCR-based search from an uploaded image with Tesseract.js and Sharp, plus visual search against an external image-classification service.
- **Operational safeguards**: Joi validation for body/query/params/files, centralised error handling, scheduled coupon expiration and cleanup of unverified accounts.

---

## Architecture

```mermaid
flowchart LR
    Client[Web / Mobile Client] -->|HTTPS + JWT| API[Express API]

    subgraph RequestPipeline[Request Pipeline]
        Router[Domain Routers] --> Auth[JWT Auth and Session Guard]
        Auth --> Validate[Joi Validation]
        Validate --> Upload[Multer Upload]
        Upload --> Controller[Controllers]
        Controller --> Models[Mongoose Models]
    end

    API --> Router
    Models --> DB[(MongoDB Atlas)]
    Controller --> Cloudinary[Cloudinary Media]
    Controller --> Stripe[Stripe Checkout]
    Controller --> Gmail[Gmail SMTP]
    Controller --> Google[Google Identity]
    Controller --> OCR[Tesseract.js + Sharp]
    Controller --> Vision[External Image Classifier]

    Cron[node-schedule Jobs] --> DB
```

The app boots from `index.js`, registers all routers in `src/index.router.js`, connects to MongoDB, and starts two scheduled jobs for coupon expiry and unverified-account cleanup.

---

## Tech Stack

| Layer | Technology |
|---|---|
| Runtime | Node.js, JavaScript (ES Modules) |
| Web framework | Express 4 |
| Database | MongoDB, Mongoose 7 |
| Authentication | JSON Web Tokens, bcryptjs, google-auth-library |
| Validation | Joi |
| File uploads | Multer, Cloudinary |
| Payments | Stripe Checkout Sessions and Stripe Coupons |
| Email | Nodemailer (Gmail SMTP) |
| Scheduling | node-schedule, Moment.js |
| Image processing | Sharp, Tesseract.js |
| Documents | PDFKit, qrcode |
| HTTP client | Axios |
| Configuration | dotenv |
| Development | nodemon |
| Deployment | Vercel (`@vercel/node`) |

---

## Core Features

### 1. Authentication and Accounts

- Registration with first name, last name, unique email and unique Egyptian phone number.
- Password policy enforced with Joi: at least 8 characters, uppercase, lowercase, number and special character.
- Passwords hashed with bcrypt before storage.
- Email ownership verified with a six-digit OTP.
- OTP-based password reset.
- Google sign-in through ID-token verification with `google-auth-library`.
- JWT access tokens with a 24-hour expiry.
- Expired-token recovery for tokens still stored in the user's `tokens` array.
- Session state (`isLoggedIn`, `status`) and token storage so logout invalidates the active session.
- Role hierarchy: `User` → `Admin` → `SuperAdmin`.

### 2. Catalog Management

- Category, subcategory, brand and product CRUD.
- Bilingual names, descriptions and slugs.
- Category/subcategory relationship validation when creating products.
- Optional brand assignment.
- Percentage discount calculation with a computed `priceAfterDiscount`.
- Multiple product images uploaded to Cloudinary.
- Nested Cloudinary folders and automatic cleanup on update/delete.
- Virtual relations for category subcategories/products/brands, subcategory brands/products, brand products and product reviews.
- Ownership checks: an Admin can only edit or delete resources they created; `SuperAdmin` can manage everything.

### 3. Search and Discovery

- Pagination with `page` and `size`.
- Regex search across product titles and descriptions, with Arabic fields included in filter and OCR search.
- `ApiFeatures` helper for sorting, filtering, searching and pagination.
- Filter operators mapped from query strings (`gt`, `gte`, `lt`, `lte`, `in`, `nin`, `eq`, `neq`, `regex`).
- Product detail view with brand, category, subcategory and reviews populated.
- Coupons assigned to the current user are returned with product details.
- OCR search: upload an image, preprocess it with Sharp, extract text with Tesseract.js, then search product titles/descriptions.
- Visual search: upload an image, send it to an external classification endpoint, map the predicted category to a subcategory, and return matching products.

### 4. Cart and Wishlist

- Add products to a cart and merge repeated products into one line item.
- Quantity increment/decrement with stock checks.
- Automatic subtotal recalculation.
- Remove individual products or clear the entire cart.
- Restock products when a cart is cleared.
- Remove products that no longer exist from the cart before returning it.
- Wishlist for both products and brands.
- Duplicate prevention, individual removals and clear-all operations.
- Populated wishlist responses with product/brand/category metadata.

### 5. Coupons

- Percentage or fixed-amount coupons.
- Unique coupon codes with validity dates.
- Per-user assignment with `maxUsage` and `usageCount`.
- Validation of existence, start date, expiry, assignment and usage limit.
- Automatic status change to `Expired` through a scheduled job.
- Coupon usage incremented when an order is placed.
- Coupon usage restored when a card payment is cancelled.
- Stripe coupon creation for card checkout discounts.

### 6. Orders and Payments

- Checkout from a single product or from every item in the cart.
- Order snapshots preserve product title, unit price, final price and images at purchase time.
- Shipping address, phone numbers, city and state.
- Cash-on-delivery orders move directly to `placed`.
- Card orders start as `pending` and receive a Stripe Checkout URL.
- Success and cancel callbacks are protected with a signed order JWT.
- Successful card payment marks the order `confirmed`.
- Cancelled card payment restores stock, restores coupon usage and removes the order.
- Admin/SuperAdmin delivery action moves eligible orders to `deliverd`.
- Out-of-stock products are deleted after successful payment or delivery, including their Cloudinary folders.
- Users can retrieve their own order history.

### 7. Reviews

- Only customers with a `deliverd` order containing the product can review it.
- One review per user per product.
- Ratings from 1 to 5 with an optional comment.
- Product average rating recalculated after create, update and delete.
- Review owners can edit/delete; `SuperAdmin` can delete any review.

### 8. Notifications and Documents

- Nodemailer transport over Gmail SMTP (port 465, secure).
- Sign-up, OTP and order-confirmation emails.
- Reusable PDF invoice generator with line items, subtotal, paid amount and shipping information.
- QR code generation utility for order payloads.
- Invoice/QR generation hooks exist in the order flow and can be re-enabled when needed.

### 9. Operational Safeguards

- Joi validation across body, query, params, file and files.
- Validation errors returned as a structured `validation Errors` response.
- Centralised async error wrapper.
- Global error handler with Cloudinary cleanup for partially completed uploads.
- CORS enabled globally.
- Environment-based secrets and configuration.
- Scheduled cleanup of unverified accounts older than 30 minutes.
- Scheduled coupon expiration.

---

## Project Structure

```text
e-commerce1/
├── configs/
│   └── .env                         # Local secrets (git-ignored)
├── DB/
│   ├── connection.js                # MongoDB connection
│   └── models/
│       ├── userModel.js
│       ├── categoryModel.js
│       ├── subCategoryModel.js
│       ├── brandModel.js
│       ├── productModel.js
│       ├── cartModel.js
│       ├── wishlistModel.js
│       ├── orderModel.js
│       ├── couponModel.js
│       └── reviewModel.js
├── src/
│   ├── index.router.js              # App bootstrap and route registration
│   ├── middleware/
│   │   ├── authentication.js        # JWT verification, refresh and role checks
│   │   ├── logOutMiddleware.js      # Session state guard
│   │   └── validation.js            # Joi validation middleware and shared fields
│   ├── modules/
│   │   ├── auth/                    # Sign-up, sign-in, OTP, Google login
│   │   ├── user/                    # Profile, search, delete, logout
│   │   ├── Products/                # Catalog CRUD and search
│   │   ├── categories/              # Category CRUD
│   │   ├── subCategories/           # Subcategory CRUD
│   │   ├── Brands/                  # Brand CRUD
│   │   ├── cart/                    # Cart operations
│   │   ├── wishlist/                # Product and brand wishlists
│   │   ├── order/                   # Checkout, payment callbacks, delivery
│   │   ├── coupon/                  # Coupon management
│   │   └── reviews/                 # Verified-purchase reviews
│   ├── services/
│   │   └── multerCloudinary.js      # Multer storage and file filters
│   └── utils/
│       ├── apiFeatures.js           # Filter, sort, search, pagination
│       ├── cloudinaryConfigration.js
│       ├── couponValidation.js
│       ├── cron.js
│       ├── email.js
│       ├── errorHandlig.js
│       ├── generateOTP.js
│       ├── pagination.js
│       ├── payment.js               # Stripe Checkout helper
│       ├── pdfKit.js
│       ├── qrCode.js
│       └── systemRoles.js
├── uploads/                         # Temporary upload directory for OCR/image search
├── index.js                         # Server entry point
├── package.json
└── vercel.json                      # Vercel build and routing config
```

---

## Getting Started

### Prerequisites

- Node.js 18 or newer
- npm
- MongoDB Atlas cluster (or a local MongoDB instance)
- Cloudinary account
- Stripe account
- Gmail account with an app password for SMTP
- Google OAuth web client ID

### Installation

```bash
git clone https://github.com/Omar-Abosea3/e-commerce1.git
cd e-commerce1
npm install
```

Create `configs/.env` and fill in the variables described below, then start the server:

```bash
npm start
```

The API listens on `http://localhost:5000` unless `PORT` is set. `npm start` runs `nodemon index.js`.

> **Note:** the `postinstall` script installs the Linux x64 Sharp binary for deployment. On Windows/macOS you may need to install the matching Sharp binary manually.

---

## Environment Variables

Create `configs/.env`:

```env
# Application
PROJECT_FOLDER=tradly
PORT=5000

# Database
CONNECTION_DBURL_CLOUD=mongodb+srv://<user>:<password>@<cluster>/<database>

# Authentication
TOKEN_SECRET=<long-random-string>
BEARERKEY=<token-prefix>
NUMOFHASH=10
ORDER_TOKEN=<separate-random-string>

# Email (Gmail SMTP)
EMAIL=<gmail-address>
APPPASSWORD=<gmail-app-password>

# Stripe
STRIPE_SECRET_KEY=sk_test_...

# Google Identity
CLIENT_ID=<google-oauth-web-client-id>
```

| Variable | Required | Purpose |
|---|---|---|
| `PROJECT_FOLDER` | Yes | Root folder name used for Cloudinary assets |
| `CONNECTION_DBURL_CLOUD` | Yes | MongoDB Atlas connection string |
| `PORT` | No | Server port. Defaults to `5000` |
| `TOKEN_SECRET` | Yes | Secret used to sign authentication JWTs |
| `ORDER_TOKEN` | Yes | Secret used to sign checkout success/cancel tokens |
| `BEARERKEY` | Yes | Prefix expected before the JWT in the `bearertoken` header |
| `NUMOFHASH` | Yes | bcrypt cost factor |
| `EMAIL` | Yes | Gmail sender address |
| `APPPASSWORD` | Yes | Gmail app password |
| `STRIPE_SECRET_KEY` | Yes | Stripe secret key |
| `CLIENT_ID` | Yes | Google OAuth client ID used to verify ID tokens |

Cloudinary credentials are currently initialised in `src/utils/cloudinaryConfigration.js`. Before publishing or deploying publicly, move them into environment variables (`CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET`) and rotate any credentials that have been committed to source control.

---

## Authentication

Protected endpoints expect the token in a custom header:

```http
bearertoken: <BEARERKEY><JWT>
```

For example, if `BEARERKEY=ecommerce__`:

```http
bearertoken: ecommerce__eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...
```

### Typical authentication flow

1. `POST /auth/signup`
2. `POST /auth/generateotp` with the registered email
3. `POST /auth/confirmemail` with the OTP and user ID
4. `POST /auth/signin` to receive a `bearerToken`
5. Send that value in the `bearertoken` header on protected requests
6. `GET /user/logout` to invalidate the session

If an expired token is still present in the user's `tokens` array, the middleware issues a refreshed token and returns:

```json
{
  "message": "token refreshed",
  "refreshedToken": "<new-jwt>"
}
```

The client must use the refreshed token on subsequent requests.

### Role groups

| Group | Roles |
|---|---|
| Public | No authentication |
| User+ | `User`, `Admin`, `SuperAdmin` |
| Admin+ | `Admin`, `SuperAdmin` |

`SuperAdmin` also has controller-level powers such as deleting any review or deleting another user by ID.

---

## API Reference

Base URL: `http://localhost:5000`

### Auth — `/auth`

| Method | Endpoint | Access | Description |
|---|---|---|---|
| POST | `/auth/signup` | Public | Register a new account |
| POST | `/auth/signin` | Public | Sign in and receive a bearer token |
| POST | `/auth/generateotp` | Public | Generate and email an OTP |
| POST | `/auth/confirmemail` | Public | Confirm email with an OTP |
| POST | `/auth/unsubscribe` | Public | Delete an unconfirmed account with an OTP |
| POST | `/auth/forgetpassword` | Public | Verify an OTP before resetting a password |
| POST | `/auth/forgetpassword/:id` | Public | Reset the password with an OTP |
| POST | `/auth/loginWithGmail` | Public | Sign in/sign up with a Google ID token |

### Users — `/user`

| Method | Endpoint | Access | Description |
|---|---|---|---|
| POST | `/user/profile_pic` | User+ | Upload/replace a profile picture (`profile_pic`) |
| GET | `/user` | Admin+ | List all users |
| DELETE | `/user` | User+ | Delete own account, or another user with `?id=` as SuperAdmin |
| PUT | `/user` | User+ | Update age, phone, first name or last name |
| GET | `/user/profile` | User+ | Get sanitised profile information |
| GET | `/user/search?searchKey=` | Admin+ | Search users by email, name or gender |
| GET | `/user/logout` | User+ | End the current session |

### Products — `/products`

| Method | Endpoint | Access | Description |
|---|---|---|---|
| POST | `/products` | Admin+ | Create a product (multipart `image`, up to 3 files) |
| PUT | `/products` | Admin+ | Update a product |
| DELETE | `/products/:id` | Admin+ | Delete a product and its assets |
| GET | `/products` | Public | List products with pagination |
| GET | `/products/product/:id` | Public | Get a product with reviews and relations |
| GET | `/products/search?searchKey=` | Public | Text search |
| POST | `/products/search` | Public | OCR search from an uploaded image |
| POST | `/products/search-image` | Public | Visual product search via image classifier |
| GET | `/products/filter` | Public | Filter, sort, search and paginate products |

### Categories — `/categories`

| Method | Endpoint | Access | Description |
|---|---|---|---|
| POST | `/categories` | Admin+ | Create a category with an image |
| GET | `/categories` | Public | List categories |
| GET | `/categories/category/:id` | Public | Get a category with subcategories and products |
| PUT | `/categories/:categoryId` | Admin+ | Update a category |
| DELETE | `/categories/:categoryId` | Admin+ | Delete a category and related data/assets |
| GET | `/categories/search?searchKey=` | Public | Search categories |

### Subcategories — `/subcategories`

| Method | Endpoint | Access | Description |
|---|---|---|---|
| POST | `/subcategories?categoryId=` | Admin+ | Create a subcategory |
| PUT | `/subcategories` | Admin+ | Update a subcategory |
| DELETE | `/subcategories/:subCategoryId` | Admin+ | Delete a subcategory and its products |
| GET | `/subcategories` | Public | List subcategories |
| GET | `/subcategories/subCategory/:id` | Public | Get a subcategory with products |
| GET | `/subcategories/search?searchKey=` | Public | Search subcategories |

### Brands — `/brands`

| Method | Endpoint | Access | Description |
|---|---|---|---|
| POST | `/brands` | Admin+ | Create a brand with a logo |
| PUT | `/brands?brandId=` | Admin+ | Update a brand |
| DELETE | `/brands/:brandId` | Admin+ | Delete a brand and its products/assets |
| GET | `/brands` | Public | List brands |
| GET | `/brands/brand/:id` | Public | Get a brand with products |
| GET | `/brands/search?searchKey=` | Public | Search brands |

### Cart — `/cart`

| Method | Endpoint | Access | Description |
|---|---|---|---|
| POST | `/cart` | User+ | Add a product to the cart |
| DELETE | `/cart` | User+ | Remove one product from the cart |
| PUT | `/cart/increamentquantity` | User+ | Increase a cart item's quantity |
| PUT | `/cart/dicreamentquantity` | User+ | Decrease a cart item's quantity |
| DELETE | `/cart/deletecart` | User+ | Clear the cart and restock products |
| GET | `/cart` | User+ | Get the populated cart |

### Wishlist — `/wishlist`

| Method | Endpoint | Access | Description |
|---|---|---|---|
| POST | `/wishlist?productId=&brandId=` | User+ | Add a product and/or brand |
| PATCH | `/wishlist/removeproduct/:productId` | User+ | Remove a product |
| PATCH | `/wishlist/removebrand/:brandId` | User+ | Remove a brand |
| PATCH | `/wishlist/removeallbrands` | User+ | Clear all brands |
| PATCH | `/wishlist/removeallproducts` | User+ | Clear all products |
| GET | `/wishlist/products` | User+ | Get populated wishlist products |
| GET | `/wishlist/brands` | User+ | Get wishlist brands |

### Orders — `/order`

| Method | Endpoint | Access | Description |
|---|---|---|---|
| POST | `/order/:productId` | User+ | Buy a single product |
| POST | `/order/orderallcartproducts/:cartId` | User+ | Buy every item in a cart |
| PATCH | `/order/successorder?token=` | Public | Confirm a card payment |
| PATCH | `/order/cancelorder?token=` | Public | Cancel a card payment and roll back |
| PATCH | `/order/deliverorder?orderId=` | Admin+ | Mark an eligible order as delivered |
| GET | `/order` | User+ | Get the current user's order history |

### Coupons — `/coupon`

| Method | Endpoint | Access | Description |
|---|---|---|---|
| POST | `/coupon` | Admin+ | Create a coupon |
| PUT | `/coupon/:id` | Admin+ | Update a coupon |
| DELETE | `/coupon/:id` | Admin+ | Delete a coupon |
| GET | `/coupon` | User+ | Get coupons assigned to the current user |
| GET | `/coupon/allcoupons` | Admin+ | List all coupons (Admins see their own) |

### Reviews — `/review`

| Method | Endpoint | Access | Description |
|---|---|---|---|
| POST | `/review?productId=` | User+ | Review a delivered purchase |
| PUT | `/review/:reviewId` | User+ | Update own review |
| DELETE | `/review/:reviewId` | User+ | Delete own review (SuperAdmin can delete any) |

---

## Data Model

```mermaid
erDiagram
    User ||--o{ Order : places
    User ||--o| Cart : owns
    User ||--o| Wishlist : owns
    User ||--o{ Review : writes
    Category ||--o{ Subcategory : contains
    Category ||--o{ Product : contains
    Subcategory ||--o{ Product : contains
    Brand ||--o{ Product : labels
    Product ||--o{ Review : receives
    Coupon }o--o{ User : assigned_to
    Order }o--o{ Product : snapshots
    Cart }o--o{ Product : contains
    Wishlist }o--o{ Product : saves
    Wishlist }o--o{ Brand : saves
```

| Model | Purpose and key fields |
|---|---|
| **User** | Name, unique email/phone, bcrypt password, age, gender, role, confirmation/session flags, OTP, token history, Google provider, Cloudinary profile picture, `customId` |
| **Category** | Bilingual name/slug, image, `customId`, audit fields; virtual subcategories/products/brands |
| **Subcategory** | Bilingual name/slug, image, parent `categoryId`, `customId`, audit fields; virtual brands/products |
| **Brand** | Bilingual name/slug, logo, `customId`, creator/updater/deleter; virtual products |
| **Product** | Bilingual title/description/slug, colors, sizes, price, discount, computed price, stock, images, category/subcategory/brand refs, creator, rating; virtual reviews |
| **Cart** | User ref, line items (`productId`, `quantity`, `totalProductPrice`), subtotal |
| **Wishlist** | User ref, product refs, brand refs |
| **Order** | User ref, product snapshots, subtotal, coupon ref, paid amount, address, phone numbers, status, payment method, audit fields |
| **Coupon** | Unique code, amount/type, date window, assigned users with `maxUsage`/`usageCount`, status, creator |
| **Review** | User ref, product ref, 1–5 rating, optional comment |

---

## Order and Payment Flow

### Cash on delivery

```text
Validate product/coupon
  → Compute subtotal and paidAmount
  → Create order with status "placed"
  → Increment coupon usage
  → Decrement product stock
  → Remove product(s) from cart
  → Send confirmation email
```

### Card payment with Stripe

```text
Validate product/coupon
  → Compute subtotal and paidAmount
  → Create order with status "pending"
  → Create a Stripe coupon when a coupon is used
  → Create a Stripe Checkout Session
  → Sign an order JWT for success/cancel URLs
  → Return { order, checkOutLink }
  → Increment coupon usage, decrement stock, trim cart
  → Send confirmation email
```

The Stripe session redirects to:

```text
https://tradly-front.vercel.app/#/payment-success/<order-token>
https://tradly-front.vercel.app/#/payment-cancel/<order-token>
```

The frontend then calls:

- `PATCH /order/successorder?token=<order-token>` — confirms the order and removes out-of-stock products.
- `PATCH /order/cancelorder?token=<order-token>` — restores stock and coupon usage, then deletes the order.

> The success/cancel callbacks validate the signed order token rather than trusting an order ID supplied by the client.

---

## Background Jobs

Started in `index.js`:

| Job | Schedule | Behaviour |
|---|---|---|
| Coupon expiration | Recurring | Marks coupons whose `toDate` has passed as `Expired` |
| Unverified account cleanup | Every 5 minutes | Deletes unconfirmed accounts older than 30 minutes |

---

## Deployment

### Vercel

The repository includes `vercel.json`:

- Builds `index.js` with `@vercel/node`.
- Routes all paths to the Express app.

To deploy:

1. Import the repository into Vercel.
2. Add every environment variable from the table above in the Vercel project settings.
3. Ensure MongoDB Atlas allows connections from Vercel.
4. Confirm the Stripe success/cancel URLs point to the deployed frontend.
5. Add the deployed frontend origin to the Google OAuth client configuration.

### Production checklist

- Move Cloudinary credentials into environment variables.
- Rotate any secret that has been committed to source control.
- Restrict CORS to the storefront origin instead of allowing every origin.
- Replace the development image-classifier URL with a stable deployed model endpoint.
- Re-enable PDF invoice/QR generation if order receipts are required.
- Add request rate limiting and security headers before public launch.

---

## Known Gaps and Roadmap

- **Automated tests**: there is currently no unit, integration or end-to-end test suite.
- **API documentation**: this README is the primary reference; an OpenAPI/Swagger specification would make the API easier to consume.
- **Transactions**: stock, coupon and order writes are sequential rather than wrapped in a MongoDB transaction.
- **Payment verification**: the current flow relies on signed success/cancel redirects; a Stripe webhook would make payment confirmation more robust.
- **Async processing**: emails and asset cleanup run inline; a queue/worker would improve response times.
- **Visual search**: the classifier endpoint is externally hosted and should be moved to a stable service.
- **Observability**: structured logging, request tracing and health-check endpoints are not yet implemented.

---

## Author

**Omar Abosea3**

- GitHub: [@Omar-Abosea3](https://github.com/Omar-Abosea3)
- Repository: [Omar-Abosea3/e-commerce1](https://github.com/Omar-Abosea3/e-commerce1)

---

## License

ISC
