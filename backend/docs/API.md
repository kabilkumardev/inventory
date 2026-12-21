# Vallalar Fast Fashion API Guide

This is the backend for the Vallalar Fast Fashion inventory admin panel and the customer store.

> **Interactive docs (Swagger):** start the server and open **http://localhost:4000/api/docs**.
> You can try every endpoint there. Call `POST /auth/login`, click **Authorize** and paste the token.
> The raw OpenAPI spec is at `/api/docs.json`, and Postman or Insomnia can import it.
> The spec's source file is `src/docs/openapi.ts`.

---

## Contents

1. [Quick start](#1-quick-start)
2. [Basics: auth, roles, responses, errors](#2-basics)
3. [Data model](#3-data-model)
4. [Endpoints](#4-endpoints)
5. [Which calls each screen makes](#5-which-calls-each-screen-makes)
6. [Examples](#6-examples)

---

## 1. Quick start

```bash
npm install
npm run db:migrate      # create tables
npm run db:seed         # admin user + masters + 10 sample products
npm run dev             # http://localhost:4000/api/v1
```

|                  |                                                                    |
| ---------------- | ------------------------------------------------------------------ |
| Base URL         | `http://localhost:4000/api/v1`                                     |
| Swagger UI       | `http://localhost:4000/api/docs`                                   |
| Seed admin login | `admin@vallalar.local` / `Admin@123` (change it after the first login) |

---

## 2. Basics

### Authentication

1. `POST /auth/login` with `{ "email", "password" }` returns `{ token, user }`.
2. Send the token on every admin request: `Authorization: Bearer <token>`.
3. Tokens expire after `JWT_EXPIRES_IN` (12h by default). A `401` means you need to log in again.

The `/store/*` and `/health` endpoints do not need a token.

### Roles

| Action                                                              | admin | manager | sales |
| ------------------------------------------------------------------- | :---: | :-----: | :---: |
| View products, inventory, dashboard, masters                        |  ✅   |   ✅    |  ✅   |
| Complete POS sales and view sales history                          |  ✅   |   ✅   |  ✅   |
| Apply line discounts in POS                                        |  ✅   |   ❌   |  ❌   |
| Barcode **lookup**                                                  |  ✅   |   ✅    |  ✅   |
| Stock in, damaged, return, adjustment, set stock                    |  ✅   |   ✅    |  ❌   |
| Create, edit or delete products and masters                         |  ✅   |   ✅    |  ❌   |

### Response shape

| Kind        | Shape                                                                  |
| ----------- | ---------------------------------------------------------------------- |
| Single item | `{ "data": { ... } }`                                                  |
| List        | `{ "data": [ ... ] }`                                                  |
| Paged list  | `{ "data": [ ... ], "meta": { "page": 1, "limit": 20, "total": 57 } }` |
| Delete      | `204 No Content` (no body)                                             |
| Error       | `{ "error": "Message to show", "details": ... }`                       |

Paged endpoints accept `?page=` (starting at 1) and `?limit=`.

### Value formats

- **Money:** admin endpoints return decimals as **strings**, for example `"sellingPrice": "999.00"`. Store and report endpoints (dashboard, top-selling and similar) return **numbers**. You can send either a number or a string.
- **Dates:** ISO 8601 UTC, for example `2026-12-06T12:55:13.000Z`. The dashboard groups days in IST.
- **Stock status:** `in_stock`, `low_stock` (stock ≤ `lowStockThreshold`) or `out_of_stock` (stock = 0).
- **Variant label:** `"M / Navy / Cotton"` (size / colour / material). It is ready to display.

### Errors

| Status | Meaning                                                 | Example `error`                                     |
| ------ | ------------------------------------------------------- | --------------------------------------------------- |
| 400    | Data doesn't fit together                               | `Sub category does not belong to this product type` |
| 401    | No token, or it has expired                             | `Missing token`                                     |
| 403    | Your role cannot do this                                | `You do not have permission to do this`             |
| 404    | Not found or unknown barcode                            | `No product found for barcode "ABC"`                |
| 409    | Conflict: duplicate, value in use, or not enough stock  | `Not enough stock: only 2 left`                     |
| 422    | Validation failed. `details` lists the errors per field | `{ "details": { "price": ["Required"] } }`          |

`error` is always written so you can show it to the user as it is.

---

## 3. Data model

```
categories (product type) ──< sub_categories
     │
     └──< products >── brands
              │   └── size_systems ──< sizes
              │
              └──< product_variants >── sizes / colors / materials
                         │  (one barcode + stock each)
                         └──< stock_movements >── users
sales ──< sale_items >── product_variants
  ├──< sale_payments
  └── users (cashier)
```

| Table                           | What it stores                                                                                                            |
| ------------------------------- | ------------------------------------------------------------------------------------------------------------------------- |
| `categories`                    | Product types: Saree, T-Shirt, Shirt, Pants. Each can have a default size system                                          |
| `sub_categories`                | Sub categories per type, for example Silk Saree or Polo                                                                   |
| `brands`, `colors`, `materials` | Lookup lists. Colours also store a hex code                                                                               |
| `size_systems`, `sizes`         | General (XS–XXL), Centimeter, Waist, Free Size, and the sizes in each                                                     |
| `products`                      | Name, type, brand, sub category, size system, description, GST, `show_in_store`                                           |
| `product_variants`              | One row per size + colour + material, with its own **barcode**, prices, `stock_qty`, `sold_qty` and `low_stock_threshold` |
| `stock_movements`               | Every stock change: reason, +/- quantity, stock before and after, price at that time, and the user who made it            |
| `sequences`                     | Counter for auto-generated barcodes (`JK10000001`, `JK10000002`, …)                                                       |
| `sales`                          | Completed invoices, customer/store receipt snapshots, totals, cashier, and an idempotency key                              |
| `sale_items`                     | Product/variant snapshots, quantity, line discount, inclusive GST breakdown, and final line total                          |
| `sale_payments`                  | Cash, UPI, card, or split tender rows and cashier confirmation                                                              |

**Movement reasons:** `opening` (stock entered when a variant is created), `stock_in`, `sale`, `return`, `damaged`, `adjustment`.
POS amounts use the variant selling price and product GST rate from the database. GST is calculated as included in the listed price (not added on top). A customer table is not duplicated; customer details are saved as invoice snapshots. Invoice, items, payments, stock changes, and stock movements are written in one transaction.

---

## 4. Endpoints

🔓 = public · 🔑 = any logged-in user · 🛡 = admin or manager

### Auth

|     | Method | Path          | Purpose                |
| --- | ------ | ------------- | ---------------------- |
| 🔓  | POST   | `/auth/login` | Log in and get a token |
| 🔑  | GET    | `/auth/me`    | Get the current user   |

### Masters (Settings screen and product-form dropdowns)

`{kind}` is one of `categories`, `brands`, `colors`, `materials`, `size-systems`, `sub-categories`, `sizes`.

|     | Method | Path                   | Purpose                                                                                                               |
| --- | ------ | ---------------------- | --------------------------------------------------------------------------------------------------------------------- |
| 🔑  | GET    | `/masters`             | **All lookups in one call**: categories with subCategories, brands, sizeSystems with sizes, colors, materials         |
| 🔑  | GET    | `/masters/{kind}`      | One list. Filters: `?categoryId=` (sub-categories), `?sizeSystemId=` (sizes), `?active=true`                          |
| 🛡   | POST   | `/masters/{kind}`      | Add a value: `{ name }`. Sub-categories also need `categoryId`, sizes need `sizeSystemId`, colours can take `hexCode` |
| 🛡   | PATCH  | `/masters/{kind}/{id}` | Rename, reorder (`sortOrder`) or deactivate (`isActive`)                                                              |
| 🛡   | DELETE | `/masters/{kind}/{id}` | Delete a value. Returns **409** if a product uses it                                                                  |

### Products

|     | Method | Path                       | Purpose                                                                                                                        |
| --- | ------ | -------------------------- | ------------------------------------------------------------------------------------------------------------------------------ |
| 🔑  | GET    | `/products`                | List products. `?q=` searches name, brand, sub category, SKU and barcode. Filters: `?categoryId=`, `?brandId=`, `?page=`, `?limit=` |
| 🔑  | GET    | `/products/{id}`           | Get one product with its variants and totals (`price`, `totalStock`, `totalSold`)                                              |
| 🔑  | GET    | `/products/barcode/{code}` | Find a variant and its product by barcode                                                                                      |
| 🔑  | GET    | `/products/{id}/labels`    | Data for printing barcode labels                                                                                               |
| 🛡   | POST   | `/products`                | Create a product with its variants                                                                                             |
| 🛡   | PUT    | `/products/{id}`           | Save the whole edit form, including adding, editing and removing variants                                                      |
| 🛡   | PATCH  | `/products/{id}`           | Change product fields only, for example `{ "showInStore": false }`                                                             |
| 🛡   | DELETE | `/products/{id}`           | Delete a product (soft delete; history is kept)                                                                                |

Rules for creating and updating products:

- `price` is the default selling price for variants that don't set their own `sellingPrice`.
- If a variant's `barcode` is left blank, the API generates one (`JKxxxxxxxx`). You can also send the maker's barcode.
- The sub category must belong to the product type, and sizes must belong to the size system.
- Two variants cannot have the same size + colour + material.
- A barcode cannot already belong to another product (**409**).
- On `PUT`, variants with an `id` are updated and variants without one are created. Active variants left out of the list are removed. A variant that has history is deactivated instead of deleted. A change to `stockQty` is logged as an `adjustment`.

### Inventory

|        | Method | Path                             | Purpose                                                                                           |
| ------ | ------ | -------------------------------- | ------------------------------------------------------------------------------------------------- |
| 🔑     | GET    | `/inventory`                     | One row per variant. Filters: `?categoryId=`, `?status=all\|low\|out`, `?q=` (includes SKU), `?page=`, `?limit=` |
| 🔑     | GET    | `/inventory/summary`             | Tiles per product type. The first row is "All"                                                    |
| 🔑     | GET    | `/inventory/low-stock?limit=8`   | Low-stock list, lowest stock first                                                                |
| 🔑     | GET    | `/inventory/top-selling?limit=6` | Best-selling products                                                                             |
| 🔑     | GET    | `/inventory/movements`           | Stock change history. Filters: `?variantId=`, `?productId=`, `?reason=`, `?from=`, `?to=`         |
| 🔑 / 🛡 | POST   | `/inventory/adjust`              | The − / + buttons: `{ variantId or barcode, delta, reason, note? }`                               |
| 🛡      | PUT    | `/inventory/variants/{id}/stock` | Set an exact count: `{ stockQty }`                                                                |
| 🔑 / 🛡 | POST   | `/inventory/scan`                | Barcode scan: `{ barcode, mode: in\|sale\|lookup, qty }`                                          |

Stock can never go below 0. Trying returns **409** `Not enough stock: only N left`.

### Billing / POS

|     | Method | Path            | Purpose                                                                                                                   |
| --- | ------ | --------------- | ------------------------------------------------------------------------------------------------------------------------- |
| 🔑  | POST   | `/billing`      | Complete and save a sale; server validates current price/stock, calculates inclusive GST, and updates stock atomically    |
| 🔑  | GET    | `/billing`      | Search invoices by invoice number/customer/mobile and filter by `?from=&to=&page=&limit=`                                |
| 🔑  | GET    | `/billing/{id}` | Fetch invoice, item and payment snapshots for printing                                                                    |

`POST /billing` accepts up to three distinct payment methods (`cash`, `upi`, `card`); UPI/card entries must be confirmed by the cashier (there is no payment gateway). Only admins can submit non-zero per-item discounts. A client-generated UUID `requestId` prevents duplicate invoices: reuse it only when retrying the exact same sale. An identical retry returns the saved invoice.

Example request (amounts in `amountCents` are paise):

```json
{
  "requestId": "f29d62d0-f0e6-40ba-9fc9-d2dd2e45a093",
  "customerName": "Walk-in customer",
  "items": [{ "barcode": "JK10000001", "quantity": 2, "discountPercent": 0 }],
  "payments": [{ "method": "cash", "amountCents": 199800, "confirmed": true }]
}
```

The invoice response includes a unique `invoiceNumber`, product/variant snapshots, GST and discount values, payment rows, amount received, and change due. Receipt address and phone are provided by the POS and stored with each invoice; no business contact details are pre-filled.

### Dashboard

|     | Method | Path                | Purpose                                                                                                                                                                       |
| --- | ------ | ------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 🔑  | GET    | `/dashboard?days=7` | Everything the dashboard shows in one response: `tiles`, `sales.days`, `stockByCategory`, `revenueByCategory`, `revenueByBrand`, `topProducts`, `lowStock`, `recentMovements` |

### Store (customer website)

Only products that are active and have `showInStore = true` appear. Cost price is never returned.

|     | Method | Path                   | Purpose                                                                                                                                  |
| --- | ------ | ---------------------- | ---------------------------------------------------------------------------------------------------------------------------------------- |
| 🔓  | GET    | `/store/categories`    | Menu of product types with `productCount`                                                                                                |
| 🔓  | GET    | `/store/brands`        | Brands that have products in the store                                                                                                   |
| 🔓  | GET    | `/store/products`      | Product grid. Filters: `?categoryId=`, `?brandId=`, `?q=`, `?sort=featured\|popular\|price_asc\|price_desc\|newest`, `?page=`, `?limit=` |
| 🔓  | GET    | `/store/products/{id}` | Product page: `options` (sizes, colors, materials), `variants` with stock, and `related` (up to 4)                                       |

---

## 5. Which calls each screen makes

| Screen                     | Calls                                                                                                                                                                                                                                                |
| -------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Login**                  | `POST /auth/login`, and `GET /auth/me` when the app loads to check the saved token                                                                                                                                                                   |
| **Dashboard**              | `GET /dashboard`                                                                                                                                                                                                                                     |
| **Product list**           | `GET /products?q=&categoryId=`                                                                                                                                                                                                                       |
| **Add/Edit product modal** | `GET /masters` for the dropdowns, then `POST /products` or `PUT /products/{id}`. Filter sub categories by the chosen type and sizes by the chosen size system using the data from `/masters`                                                         |
| **Barcode labels**         | `GET /products/{id}/labels`, then render each barcode as CODE128 (for example with JsBarcode)                                                                                                                                                        |
| **Inventory**              | `GET /inventory/summary` (tiles), `GET /inventory?categoryId=&status=&q=` (table), `GET /inventory/low-stock`, `GET /inventory/top-selling`. − / + buttons call `POST /inventory/adjust`; typing a number calls `PUT /inventory/variants/{id}/stock` |
| **Barcode scan**           | `POST /inventory/scan` for each scan. Show `before → after` from the response. A 404 means an unknown barcode; a 409 means not enough stock                                                                                                          |
| **Billing / POS**          | Search with `GET /products?q=`, use `GET /products/barcode/{code}` for scans, then `POST /billing`; invoices are printable and downloadable as PDF                                         |
| **Sales history**          | `GET /billing?q=&from=&to=` and `GET /billing/{id}` for receipt reprints                                                                                                              |
| **Masters / Settings**     | `GET /masters`, `POST /masters/{kind}`, `DELETE /masters/{kind}/{id}`                                                                                                                                                                                |
| **Store home**             | `GET /store/categories`, `GET /store/brands`, `GET /store/products?...`                                                                                                                                                                              |
| **Store product page**     | `GET /store/products/{id}`                                                                                                                                                                                                                           |

---

## 6. Examples

IDs come from `GET /masters`. The numbers below are only examples.

### Log in

```http
POST /api/v1/auth/login
Content-Type: application/json

{ "email": "admin@vallalar.local", "password": "Admin@123" }
```

```json
{
  "token": "eyJhbGciOi...",
  "user": { "id": 1, "name": "Store Admin", "role": "admin", "email": "admin@vallalar.local" }
}
```

### Create a product

```http
POST /api/v1/products
Authorization: Bearer <token>
Content-Type: application/json

{
  "name": "Classic Polo T-Shirt",
  "categoryId": 2, "brandId": 1, "subCategoryId": 5, "sizeSystemId": 1,
  "price": 999, "lowStockThreshold": 5, "gstPercent": 5, "showInStore": true,
  "description": "Pique polo with embroidered logo.",
  "variants": [
    { "sizeId": 3, "colorId": 3, "materialId": 1, "stockQty": 12 },
    { "sizeId": 4, "colorId": 1, "materialId": 1, "stockQty": 8, "barcode": "8901234567890", "sellingPrice": 1099 }
  ]
}
```

The response is `201` with the full product. The first variant gets a generated barcode such as `"JK10000032"`.

### Product response (shortened)

```json
{
  "data": {
    "id": 4,
    "name": "Classic Polo T-Shirt",
    "showInStore": true,
    "gstPercent": "5.00",
    "category": { "id": 2, "name": "T-Shirt" },
    "brand": { "id": 1, "name": "US Polo" },
    "subCategory": { "id": 5, "name": "Polo" },
    "sizeSystem": { "id": 1, "name": "General" },
    "price": 999,
    "maxPrice": 999,
    "totalStock": 25,
    "totalSold": 0,
    "variants": [
      {
        "id": 11,
        "barcode": "JK10000011",
        "sku": "JK10000011",
        "mrp": "999.00",
        "sellingPrice": "999.00",
        "costPrice": "0.00",
        "stockQty": 12,
        "soldQty": 0,
        "lowStockThreshold": 5,
        "size": { "id": 3, "name": "M" },
        "color": { "id": 3, "name": "Navy", "hexCode": "#1f2a44" },
        "material": { "id": 1, "name": "Cotton" },
        "label": "M / Navy / Cotton",
        "status": "in_stock"
      }
    ]
  }
}
```

### Scan a barcode (sale)

```http
POST /api/v1/inventory/scan
{ "barcode": "JK10000007", "mode": "sale", "qty": 2 }
```

```json
{
  "data": {
    "mode": "sale",
    "qty": 2,
    "before": 30,
    "after": 28,
    "variant": {
      "id": 7,
      "barcode": "JK10000007",
      "label": "S / Black / Cotton",
      "stockQty": 28,
      "status": "in_stock",
      "product": { "id": 3, "name": "Basic Round Neck Tee", "brand": { "name": "Zudio" } }
    }
  }
}
```

Not enough stock returns `409 { "error": "Not enough stock: only 2 left", "details": { "stock": 2, "requested": 50 } }`.

### − / + buttons and stock in

```http
POST /api/v1/inventory/adjust
{ "barcode": "JK10000008", "delta": 10, "reason": "stock_in", "note": "New arrivals" }
```

```json
{
  "data": {
    "variant": { "id": 8, "stockQty": 35, "...": "..." },
    "movement": {
      "id": 31,
      "reason": "stock_in",
      "qtyChange": 10,
      "stockBefore": 25,
      "stockAfter": 35,
      "unitPrice": "299.00",
      "userId": 1
    }
  }
}
```

`delta` must be positive for `stock_in` and `return`, and negative for `sale` and `damaged`. `adjustment` accepts either sign.

### Inventory tiles

```json
{
  "data": [
    {
      "categoryId": null,
      "name": "All",
      "units": 313,
      "stockValue": 357318,
      "skus": 31,
      "lowCount": 10,
      "outCount": 2
    },
    {
      "categoryId": 1,
      "name": "Saree",
      "units": 51,
      "stockValue": 140700,
      "skus": 6,
      "lowCount": 3,
      "outCount": 1
    }
  ]
}
```

### Dashboard (shortened)

```json
{
  "data": {
    "tiles": {
      "products": 10,
      "variants": 31,
      "units": 323,
      "stockValue": 372710,
      "lowStock": 7,
      "outOfStock": 2,
      "unitsSold": 2,
      "revenue": 598
    },
    "sales": {
      "days": [{ "date": "2026-12-06", "units": 2, "revenue": 598 }],
      "totalRevenue": 598,
      "totalUnits": 2
    },
    "stockByCategory": [{ "name": "Saree", "units": 53 }],
    "revenueByCategory": [{ "name": "T-Shirt", "unitsSold": 2, "revenue": 598 }],
    "revenueByBrand": [{ "name": "Zudio", "unitsSold": 2, "revenue": 598 }],
    "topProducts": [{ "productId": 3, "name": "Basic Round Neck Tee", "unitsSold": 2, "revenue": 598 }],
    "lowStock": [
      {
        "variantId": 22,
        "name": "Checked Casual Shirt",
        "label": "XL / Green / Cotton",
        "stockQty": 0,
        "status": "out_of_stock"
      }
    ],
    "recentMovements": [
      {
        "reason": "sale",
        "qtyChange": -2,
        "name": "Basic Round Neck Tee",
        "label": "S / Black / Cotton",
        "barcode": "JK10000007"
      }
    ]
  }
}
```

### Store product page (shortened)

```json
{
  "data": {
    "id": 4,
    "name": "Classic Polo T-Shirt",
    "brand": "US Polo",
    "category": "T-Shirt",
    "price": 999,
    "mrp": 999,
    "inStock": true,
    "onlyLeft": null,
    "description": "...",
    "sizeSystem": "General",
    "options": {
      "sizes": [
        { "id": 20, "name": "M" },
        { "id": 21, "name": "L" }
      ],
      "colors": [{ "id": 17, "name": "Navy", "hex": "#1f2a44" }],
      "materials": [{ "id": 8, "name": "Cotton" }]
    },
    "variants": [
      {
        "id": 11,
        "sku": "JK10000011",
        "size": { "id": 20, "name": "M" },
        "color": { "id": 17, "name": "Navy", "hex": "#1f2a44" },
        "material": { "id": 8, "name": "Cotton" },
        "price": 999,
        "mrp": 999,
        "stock": 12,
        "status": "in_stock"
      }
    ],
    "related": [{ "id": 5, "name": "Graphic V-Neck Tee", "price": 449 }]
  }
}
```

To pick the variant, match the selected size, colour and material against `variants`. If nothing matches or `stock` is 0, disable "Add to bag".
