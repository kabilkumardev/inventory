/**
 * OpenAPI 3 spec for the Vallalar Fast Fashion API. Served by Swagger UI at /api/docs (raw JSON at /api/docs.json).
 * Keep this in sync when routes change.
 */

const ref = (name: string) => ({ $ref: `#/components/schemas/${name}` });
const json = (schema: object, example?: unknown) => ({
  'application/json': { schema, ...(example !== undefined ? { example } : {}) },
});
const ok = (schema: object, description = 'OK', example?: unknown) => ({
  description,
  content: json(schema, example),
});
const data = (schema: object) => ({ type: 'object', properties: { data: schema } });
const paged = (item: object) => ({
  type: 'object',
  properties: { data: { type: 'array', items: item }, meta: ref('PageMeta') },
});
const body = (schema: object, example?: unknown) => ({ required: true, content: json(schema, example) });
const r = (name: string) => ({ $ref: `#/components/responses/${name}` });
const p = (name: string) => ({ $ref: `#/components/parameters/${name}` });
const q = (name: string, schema: object, description: string) => ({ name, in: 'query', schema, description });

const money = { type: 'string', example: '999.00', description: 'Decimal returned as a string' };
const int = { type: 'integer' };
const str = { type: 'string' };
const nullableInt = { type: 'integer', nullable: true };
const nullableStr = { type: 'string', nullable: true };
const date = { type: 'string', format: 'date-time' };
const named = (extra: Record<string, object> = {}) => ({
  type: 'object',
  properties: { id: int, name: str, ...extra },
});
const masterProps = { sortOrder: int, isActive: { type: 'boolean' }, createdAt: date, updatedAt: date };

const adminAuth = [{ bearerAuth: [] }];
const managerNote = '\n\n**Role:** admin or manager.';

const MASTER_KINDS = [
  'categories',
  'brands',
  'colors',
  'materials',
  'size-systems',
  'sub-categories',
  'sizes',
];

export const openApiSpec = {
  openapi: '3.0.3',
  info: {
    title: 'Vallalar Fast Fashion – API',
    version: '0.1.0',
    description: [
      'Backend for the inventory admin panel and the customer store.',
      '',
      '**How to try it here:** call `POST /auth/login`, copy the `token`, press **Authorize** (top right) and paste it.',
      '',
      '- Admin endpoints need `Authorization: Bearer <token>`.',
      '- `/store/*` endpoints are public.',
      '- Money on admin endpoints is a decimal **string** (`"999.00"`); store and report endpoints return **numbers**.',
      '- Errors always look like `{ "error": "message", "details"?: ... }`.',
    ].join('\n'),
  },
  servers: [{ url: '/api/v1', description: 'This server' }],
  tags: [
    { name: 'Auth', description: 'Login and current user' },
    { name: 'Masters', description: 'Lookup values used in the product form (Masters / Settings screen)' },
    {
      name: 'Products',
      description: 'Product management. A product has variants; each variant has its own barcode and stock.',
    },
    {
      name: 'Inventory',
      description:
        'Stock list, stock changes and barcode scanning. Every change is logged in stock movements.',
    },
    { name: 'Billing', description: 'Point of sale, completed invoices, payments and sales history' },
    { name: 'Dashboard', description: 'Analytics for the admin dashboard' },
    { name: 'Store', description: 'Public customer store (no login)' },
    { name: 'System', description: 'Health check' },
  ],

  components: {
    securitySchemes: { bearerAuth: { type: 'http', scheme: 'bearer', bearerFormat: 'JWT' } },

    parameters: {
      Id: { name: 'id', in: 'path', required: true, schema: { type: 'integer', minimum: 1 } },
      Page: q('page', { type: 'integer', minimum: 1, default: 1 }, 'Page number'),
      MasterKind: {
        name: 'kind',
        in: 'path',
        required: true,
        schema: { type: 'string', enum: MASTER_KINDS },
        description: 'Which master list',
      },
    },

    responses: {
      Unauthorized: {
        description: 'Missing, invalid or expired token',
        content: json(ref('Error'), { error: 'Missing token' }),
      },
      Forbidden: {
        description: 'Your role cannot do this',
        content: json(ref('Error'), { error: 'You do not have permission to do this' }),
      },
      NotFound: { description: 'Not found', content: json(ref('Error'), { error: 'Product not found' }) },
      Conflict: {
        description: 'Conflict (duplicate, in use, or not enough stock)',
        content: json(ref('Error'), {
          error: 'Not enough stock: only 2 left',
          details: { stock: 2, requested: 5 },
        }),
      },
      BadRequest: {
        description: 'Request is not valid for this data',
        content: json(ref('Error'), { error: 'Sub category does not belong to this product type' }),
      },
      ValidationFailed: {
        description: 'Body / query failed validation',
        content: json(ref('Error'), {
          error: 'Validation failed',
          details: { name: ['String must contain at least 1 character(s)'], price: ['Required'] },
        }),
      },
      NoContent: { description: 'Done (no body)' },
    },

    schemas: {
      Error: {
        type: 'object',
        required: ['error'],
        properties: { error: str, details: { description: 'Extra info (field errors, stock numbers...)' } },
      },
      PageMeta: { type: 'object', properties: { page: int, limit: int, total: int } },
      StockStatus: { type: 'string', enum: ['in_stock', 'low_stock', 'out_of_stock'] },
      MovementReason: {
        type: 'string',
        enum: ['opening', 'stock_in', 'sale', 'return', 'damaged', 'adjustment'],
        description:
          '`opening` = stock entered with a new variant · `stock_in` = new arrivals · `sale` · `return` · `damaged` · `adjustment` = manual correction',
      },

      // ---------- Auth ----------
      User: {
        type: 'object',
        properties: {
          id: int,
          name: str,
          email: str,
          phone: nullableStr,
          roleId: int,
          role: {
            type: 'object',
            properties: { id: int, name: str, isSystem: { type: 'boolean' } },
          },
          employeeCode: nullableStr,
          incentivePercent: money,
          isActive: { type: 'boolean' },
          createdAt: date,
          updatedAt: date,
        },
      },

      // ---------- Masters ----------
      MasterItem: named(masterProps),
      Color: named({ hexCode: { type: 'string', nullable: true, example: '#1f2a44' }, ...masterProps }),
      Size: named({ sizeSystemId: int, ...masterProps }),
      SubCategory: named({ categoryId: int, ...masterProps }),
      Category: named({
        defaultSizeSystemId: { ...nullableInt, description: 'Size system pre-selected in the product form' },
        ...masterProps,
        subCategories: { type: 'array', items: ref('SubCategory') },
      }),
      SizeSystem: named({ ...masterProps, sizes: { type: 'array', items: ref('Size') } }),
      Masters: {
        type: 'object',
        properties: {
          categories: { type: 'array', items: ref('Category') },
          brands: { type: 'array', items: ref('MasterItem') },
          sizeSystems: { type: 'array', items: ref('SizeSystem') },
          colors: { type: 'array', items: ref('Color') },
          materials: { type: 'array', items: ref('MasterItem') },
        },
      },
      MasterInput: {
        type: 'object',
        required: ['name'],
        description: 'Extra fields depend on the kind (see endpoint description).',
        properties: {
          name: { type: 'string', maxLength: 100 },
          sortOrder: int,
          isActive: { type: 'boolean' },
          hexCode: { type: 'string', example: '#008080', description: 'colors only' },
          categoryId: { type: 'integer', description: 'sub-categories only (required)' },
          sizeSystemId: { type: 'integer', description: 'sizes only (required)' },
          defaultSizeSystemId: { type: 'integer', nullable: true, description: 'categories only' },
        },
      },

      // ---------- Products ----------
      Ref: named(),
      Variant: {
        type: 'object',
        properties: {
          id: int,
          productId: int,
          sku: str,
          barcode: { type: 'string', example: 'JK10000011' },
          sizeId: nullableInt,
          colorId: nullableInt,
          materialId: nullableInt,
          costPrice: money,
          mrp: money,
          sellingPrice: money,
          stockQty: int,
          soldQty: int,
          lowStockThreshold: int,
          isActive: { type: 'boolean' },
          createdAt: date,
          updatedAt: date,
          size: named({ sortOrder: int }),
          color: named({ hexCode: nullableStr }),
          material: ref('Ref'),
          label: { type: 'string', example: 'M / Navy / Cotton', description: 'Size / colour / material' },
          status: ref('StockStatus'),
        },
      },
      ProductBase: {
        type: 'object',
        properties: {
          id: int,
          name: str,
          description: nullableStr,
          hsnCode: nullableStr,
          gstPercent: money,
          isActive: { type: 'boolean' },
          showInStore: { type: 'boolean' },
          categoryId: nullableInt,
          brandId: nullableInt,
          subCategoryId: nullableInt,
          sizeSystemId: nullableInt,
          category: ref('Ref'),
          brand: ref('Ref'),
          subCategory: ref('Ref'),
          sizeSystem: ref('Ref'),
          createdAt: date,
          updatedAt: date,
        },
      },
      Product: {
        allOf: [
          ref('ProductBase'),
          {
            type: 'object',
            properties: {
              variants: { type: 'array', items: ref('Variant') },
              price: { type: 'number', nullable: true, description: 'Lowest variant selling price' },
              maxPrice: { type: 'number', nullable: true },
              totalStock: int,
              totalSold: int,
            },
          },
        ],
      },
      VariantWithProduct: {
        allOf: [ref('Variant'), { type: 'object', properties: { product: ref('ProductBase') } }],
      },
      VariantInput: {
        type: 'object',
        properties: {
          id: {
            type: 'integer',
            description: 'PUT only: id of an existing variant to update. Omit to add a new variant.',
          },
          sizeId: { type: 'integer', nullable: true, description: 'Must belong to the product size system' },
          colorId: nullableInt,
          materialId: nullableInt,
          barcode: {
            type: 'string',
            maxLength: 60,
            description: 'Leave blank to auto-generate (JKxxxxxxxx) or send the maker barcode',
          },
          sku: { type: 'string', maxLength: 60, description: 'Defaults to the barcode' },
          costPrice: { type: 'number' },
          mrp: { type: 'number', description: 'Defaults to sellingPrice' },
          sellingPrice: { type: 'number', description: 'Defaults to the product price' },
          stockQty: {
            type: 'integer',
            minimum: 0,
            default: 0,
            description: 'On PUT, a change is logged as an adjustment',
          },
          lowStockThreshold: {
            type: 'integer',
            minimum: 0,
            description: 'Defaults to the product lowStockThreshold',
          },
        },
      },
      ProductInput: {
        type: 'object',
        required: ['name', 'categoryId', 'price', 'variants'],
        properties: {
          name: { type: 'string', maxLength: 160 },
          categoryId: { type: 'integer', description: 'Product type' },
          brandId: nullableInt,
          subCategoryId: { type: 'integer', nullable: true, description: 'Must belong to categoryId' },
          sizeSystemId: {
            type: 'integer',
            nullable: true,
            description: 'Required if any variant has a sizeId',
          },
          price: {
            type: 'number',
            exclusiveMinimum: true,
            minimum: 0,
            description: 'Default selling price for variants',
          },
          lowStockThreshold: { type: 'integer', minimum: 0, default: 5 },
          description: nullableStr,
          hsnCode: nullableStr,
          gstPercent: { type: 'number', minimum: 0, maximum: 100, default: 0 },
          showInStore: { type: 'boolean', default: true },
          variants: { type: 'array', minItems: 1, items: ref('VariantInput') },
        },
      },
      ProductPatch: {
        type: 'object',
        description: 'Any product field; variants are not changed.',
        properties: {
          name: str,
          categoryId: int,
          brandId: nullableInt,
          subCategoryId: nullableInt,
          sizeSystemId: nullableInt,
          description: nullableStr,
          hsnCode: nullableStr,
          gstPercent: { type: 'number' },
          showInStore: { type: 'boolean' },
        },
      },
      Label: {
        type: 'object',
        properties: {
          variantId: int,
          barcode: str,
          brand: nullableStr,
          name: str,
          variant: { type: 'string', example: 'M / Navy / Cotton' },
          mrp: money,
          price: money,
        },
      },

      // ---------- Inventory ----------
      Movement: {
        type: 'object',
        properties: {
          id: int,
          variantId: int,
          reason: ref('MovementReason'),
          qtyChange: { type: 'integer', description: '+ added, − removed' },
          stockBefore: int,
          stockAfter: int,
          unitPrice: money,
          note: nullableStr,
          userId: nullableInt,
          createdAt: date,
        },
      },
      MovementWithDetails: {
        allOf: [
          ref('Movement'),
          {
            type: 'object',
            properties: {
              variant: {
                type: 'object',
                properties: {
                  id: int,
                  barcode: str,
                  productId: int,
                  product: ref('Ref'),
                  size: ref('Ref'),
                  color: ref('Ref'),
                  material: ref('Ref'),
                },
              },
              user: { ...ref('Ref'), nullable: true },
            },
          },
        ],
      },
      StockChangeResult: {
        type: 'object',
        properties: {
          variant: ref('VariantWithProduct'),
          movement: { allOf: [ref('Movement')], nullable: true, description: 'null if nothing changed' },
        },
      },
      AdjustInput: {
        type: 'object',
        required: ['delta', 'reason'],
        description: 'Send `variantId` or `barcode`.',
        properties: {
          variantId: int,
          barcode: str,
          delta: { type: 'integer', description: '+ adds, − removes. Not 0.' },
          reason: {
            type: 'string',
            enum: ['stock_in', 'sale', 'return', 'damaged', 'adjustment'],
            description:
              'stock_in / return need + delta; sale / damaged need − delta; adjustment can be either',
          },
          note: { type: 'string', maxLength: 255 },
        },
      },
      ScanInput: {
        type: 'object',
        required: ['barcode', 'mode'],
        properties: {
          barcode: str,
          mode: {
            type: 'string',
            enum: ['in', 'out', 'lookup'],
            description:
              '`in` = + stock (admin/manager) · `out` = − stock, counted as sold · `lookup` = no change. `sale` is accepted as a compatibility alias for `out`.',
          },
          qty: { type: 'integer', minimum: 1, default: 1 },
        },
      },
      ScanResult: {
        type: 'object',
        properties: {
          name: str,
          barcode: str,
          size: str,
          stock: int,
          price: { type: 'number' },
          mode: { type: 'string', enum: ['in', 'out', 'lookup'] },
          qty: { type: 'integer', description: '0 for lookup' },
          before: int,
          after: int,
          variant: ref('VariantWithProduct'),
        },
      },
      StockTile: {
        type: 'object',
        properties: {
          categoryId: { type: 'integer', nullable: true, description: 'null = the "All" tile' },
          name: str,
          units: int,
          stockValue: { type: 'number', description: 'stock × selling price' },
          skus: int,
          lowCount: {
            type: 'integer',
            description: 'variants at or below threshold (includes out of stock)',
          },
          outCount: int,
        },
      },
      LowStockItem: {
        type: 'object',
        properties: {
          variantId: int,
          barcode: str,
          stockQty: int,
          lowStockThreshold: int,
          productId: int,
          name: str,
          category: nullableStr,
          brand: nullableStr,
          size: nullableStr,
          color: nullableStr,
          colorHex: nullableStr,
          material: nullableStr,
          label: str,
          status: { type: 'string', enum: ['low_stock', 'out_of_stock'] },
        },
      },
      TopProduct: {
        type: 'object',
        properties: {
          productId: int,
          name: str,
          brand: nullableStr,
          category: nullableStr,
          unitsSold: int,
          revenue: { type: 'number' },
        },
      },
      SalesGroup: {
        type: 'object',
        properties: { id: int, name: str, unitsSold: int, revenue: { type: 'number' } },
      },

      // ---------- Billing ----------
      SaleItem: {
        type: 'object',
        properties: {
          id: int,
          variantId: nullableInt,
          productName: str,
          sku: str,
          barcode: str,
          variantLabel: str,
          unitPrice: money,
          quantity: int,
          discountPercent: money,
          discountAmount: money,
          gstPercent: money,
          taxableAmount: money,
          gstAmount: money,
          lineTotal: money,
        },
      },
      SalePayment: {
        type: 'object',
        properties: {
          id: int,
          method: { type: 'string', enum: ['cash', 'upi', 'card'] },
          amount: money,
          confirmed: { type: 'boolean' },
        },
      },
      Sale: {
        type: 'object',
        properties: {
          id: int,
          invoiceNumber: str,
          paymentStatus: { type: 'string', enum: ['paid'] },
          customerName: nullableStr,
          customerPhone: nullableStr,
          storeAddress: nullableStr,
          storePhone: nullableStr,
          subtotal: money,
          discountTotal: money,
          gstTotal: money,
          grandTotal: money,
          amountReceived: money,
          changeDue: money,
          createdAt: date,
          items: { type: 'array', items: ref('SaleItem') },
          payments: { type: 'array', items: ref('SalePayment') },
        },
      },
      CreateSale: {
        type: 'object',
        required: ['requestId', 'items', 'payments'],
        properties: {
          requestId: { type: 'string', format: 'uuid', description: 'Idempotency key; reuse only for retries of the same sale' },
          customerName: { type: 'string', maxLength: 120 },
          customerPhone: { type: 'string', maxLength: 20 },
          storeAddress: { type: 'string', maxLength: 255 },
          storePhone: { type: 'string', maxLength: 20 },
          items: {
            type: 'array',
            minItems: 1,
            items: {
              type: 'object',
              required: ['barcode', 'quantity'],
              properties: {
                barcode: str,
                quantity: { type: 'integer', minimum: 1, maximum: 1000 },
                discountPercent: { type: 'number', minimum: 0, maximum: 100, default: 0, description: 'Admin only' },
              },
            },
          },
          payments: {
            type: 'array',
            minItems: 1,
            maxItems: 3,
            items: {
              type: 'object',
              required: ['method', 'amountCents'],
              properties: {
                method: { type: 'string', enum: ['cash', 'upi', 'card'] },
                amountCents: { type: 'integer', minimum: 1, description: 'Payment amount expressed in paise' },
                confirmed: { type: 'boolean', description: 'Required for UPI / card' },
              },
            },
          },
        },
      },

      // ---------- Dashboard ----------
      Dashboard: {
        type: 'object',
        properties: {
          tiles: {
            type: 'object',
            properties: {
              products: int,
              variants: int,
              units: int,
              stockValue: { type: 'number' },
              stockCost: { type: 'number' },
              lowStock: { type: 'integer', description: 'low but not out' },
              outOfStock: int,
              unitsSold: { type: 'integer', description: 'lifetime (sales − returns)' },
              revenue: { type: 'number', description: 'lifetime' },
            },
          },
          sales: {
            type: 'object',
            properties: {
              days: {
                type: 'array',
                items: {
                  type: 'object',
                  properties: {
                    date: { type: 'string', example: '2026-12-06' },
                    units: int,
                    revenue: { type: 'number' },
                  },
                },
              },
              totalRevenue: { type: 'number' },
              totalUnits: int,
            },
          },
          stockByCategory: { type: 'array', items: ref('StockTile') },
          revenueByCategory: { type: 'array', items: ref('SalesGroup') },
          revenueByBrand: { type: 'array', items: ref('SalesGroup') },
          topProducts: { type: 'array', items: ref('TopProduct') },
          lowStock: { type: 'array', items: ref('LowStockItem') },
          recentMovements: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                id: int,
                createdAt: date,
                reason: ref('MovementReason'),
                qtyChange: int,
                stockAfter: int,
                barcode: str,
                productId: int,
                name: str,
                label: str,
              },
            },
          },
        },
      },

      // ---------- Store ----------
      StoreCard: {
        type: 'object',
        properties: {
          id: int,
          name: str,
          category: nullableStr,
          categoryId: nullableInt,
          brand: nullableStr,
          subCategory: nullableStr,
          price: { type: 'number', description: 'lowest variant price' },
          mrp: { type: 'number', description: 'highest variant MRP' },
          colors: { type: 'array', items: { type: 'object', properties: { name: str, hex: nullableStr } } },
          displayColor: {
            type: 'string',
            nullable: true,
            description: 'colour of the first in-stock variant (for the image)',
          },
          inStock: { type: 'boolean' },
          onlyLeft: {
            type: 'integer',
            nullable: true,
            description: 'set when stock is low → show "Only N left"',
          },
        },
      },
      StoreVariant: {
        type: 'object',
        properties: {
          id: int,
          sku: str,
          size: { ...ref('Ref'), nullable: true },
          color: { type: 'object', nullable: true, properties: { id: int, name: str, hex: nullableStr } },
          material: { ...ref('Ref'), nullable: true },
          mrp: { type: 'number' },
          price: { type: 'number' },
          stock: int,
          status: ref('StockStatus'),
        },
      },
      StoreProduct: {
        allOf: [
          ref('StoreCard'),
          {
            type: 'object',
            properties: {
              description: nullableStr,
              sizeSystem: nullableStr,
              gstPercent: { type: 'number' },
              options: {
                type: 'object',
                description: 'Values for the size / colour / material pickers (sizes in size-system order)',
                properties: {
                  sizes: { type: 'array', items: ref('Ref') },
                  colors: {
                    type: 'array',
                    items: { type: 'object', properties: { id: int, name: str, hex: nullableStr } },
                  },
                  materials: { type: 'array', items: ref('Ref') },
                },
              },
              variants: { type: 'array', items: ref('StoreVariant') },
              related: {
                type: 'array',
                items: ref('StoreCard'),
                description: 'up to 4, same product type first',
              },
            },
          },
        ],
      },
    },
  },

  security: adminAuth,

  paths: {
    // ================= System =================
    '/health': {
      get: {
        tags: ['System'],
        summary: 'Health check (API + database)',
        security: [],
        responses: {
          200: ok({ type: 'object' }, 'OK', { status: 'ok', db: 'up', time: '2026-12-06T12:55:12.838Z' }),
        },
      },
    },

    // ================= Auth =================
    '/auth/login': {
      post: {
        tags: ['Auth'],
        summary: 'Log in',
        security: [],
        requestBody: body(
          {
            type: 'object',
            required: ['email', 'password'],
            properties: { email: { type: 'string', format: 'email' }, password: str },
          },
          { email: 'admin@vallalar.local', password: 'Admin@123' },
        ),
        responses: {
          200: ok({ type: 'object', properties: { token: str, user: ref('User') } }, 'Logged in'),
          401: { description: 'Invalid email or password', content: json(ref('Error')) },
          422: r('ValidationFailed'),
        },
      },
    },
    '/auth/me': {
      get: {
        tags: ['Auth'],
        summary: 'Current user',
        responses: { 200: ok({ type: 'object', properties: { user: ref('User') } }), 401: r('Unauthorized') },
      },
    },

    // ================= Masters =================
    '/masters': {
      get: {
        tags: ['Masters'],
        summary: 'All lookup values in one call',
        description: 'Use this to fill every dropdown in the product form.',
        responses: { 200: ok(data(ref('Masters'))), 401: r('Unauthorized') },
      },
    },
    '/masters/{kind}': {
      get: {
        tags: ['Masters'],
        summary: 'List one master',
        parameters: [
          p('MasterKind'),
          q('categoryId', int, 'sub-categories: only this product type'),
          q('sizeSystemId', int, 'sizes: only this size system'),
          q('active', { type: 'string', enum: ['true'] }, 'Only active values'),
        ],
        responses: {
          200: ok(data({ type: 'array', items: ref('MasterItem') })),
          401: r('Unauthorized'),
          404: r('NotFound'),
        },
      },
      post: {
        tags: ['Masters'],
        summary: 'Add a value',
        description:
          'Required extra fields: `categoryId` for **sub-categories**, `sizeSystemId` for **sizes**. Optional: `hexCode` for **colors**, `defaultSizeSystemId` for **categories**.\n\nNames are unique (case-insensitive) within their list.' +
          managerNote,
        parameters: [p('MasterKind')],
        requestBody: body(ref('MasterInput'), { name: 'Teal', hexCode: '#008080' }),
        responses: {
          201: ok(data(ref('MasterItem')), 'Created'),
          401: r('Unauthorized'),
          403: r('Forbidden'),
          409: {
            description: 'Already exists',
            content: json(ref('Error'), { error: '"Teal" already exists' }),
          },
          422: r('ValidationFailed'),
        },
      },
    },
    '/masters/{kind}/{id}': {
      patch: {
        tags: ['Masters'],
        summary: 'Rename, reorder or (de)activate a value',
        description: managerNote.trim(),
        parameters: [p('MasterKind'), p('Id')],
        requestBody: body(ref('MasterInput'), { name: 'Navy Blue' }),
        responses: {
          200: ok(data(ref('MasterItem'))),
          401: r('Unauthorized'),
          403: r('Forbidden'),
          404: r('NotFound'),
          409: r('Conflict'),
        },
      },
      delete: {
        tags: ['Masters'],
        summary: 'Delete a value',
        description:
          'Fails with **409** if a product still uses it, or if it is the last size of a size system. Deleting a product type also deletes its sub categories.' +
          managerNote,
        parameters: [p('MasterKind'), p('Id')],
        responses: {
          204: r('NoContent'),
          401: r('Unauthorized'),
          403: r('Forbidden'),
          404: r('NotFound'),
          409: {
            description: 'In use',
            content: json(ref('Error'), {
              error: 'This product type is used by a product — change those products first',
            }),
          },
        },
      },
    },

    // ================= Products =================
    '/products': {
      get: {
        tags: ['Products'],
        summary: 'List products',
        parameters: [
          q('q', str, 'Search name, brand, sub category, SKU or barcode'),
          q('categoryId', int, 'Product type'),
          q('brandId', int, 'Brand'),
          p('Page'),
          q('limit', { type: 'integer', minimum: 1, maximum: 100, default: 20 }, 'Page size'),
        ],
        responses: { 200: ok(paged(ref('Product'))), 401: r('Unauthorized'), 422: r('ValidationFailed') },
      },
      post: {
        tags: ['Products'],
        summary: 'Create a product with its variants',
        description:
          'Creates the product and all variants in one transaction. Blank `barcode` → auto-generated. Each variant with `stockQty > 0` gets an `opening` stock movement.\n\nRules: sub category must belong to the type; sizes must belong to the size system; no two variants with the same size + colour + material; barcodes must be unused.' +
          managerNote,
        requestBody: body(ref('ProductInput'), {
          name: 'Classic Polo T-Shirt',
          categoryId: 2,
          brandId: 1,
          subCategoryId: 5,
          sizeSystemId: 1,
          price: 999,
          lowStockThreshold: 5,
          description: 'Pique polo with embroidered logo.',
          gstPercent: 5,
          showInStore: true,
          variants: [
            { sizeId: 3, colorId: 3, materialId: 1, stockQty: 12 },
            {
              sizeId: 4,
              colorId: 1,
              materialId: 1,
              stockQty: 8,
              barcode: '8901234567890',
              sellingPrice: 1099,
            },
          ],
        }),
        responses: {
          201: ok(data(ref('Product')), 'Created'),
          400: r('BadRequest'),
          401: r('Unauthorized'),
          403: r('Forbidden'),
          409: {
            description: 'Barcode already used',
            content: json(ref('Error'), {
              error: 'Barcode JK10000001 already belongs to Kanchipuram Silk Saree',
            }),
          },
          422: r('ValidationFailed'),
        },
      },
    },
    '/products/barcode/{code}': {
      get: {
        tags: ['Products'],
        summary: 'Find a variant by barcode',
        parameters: [{ name: 'code', in: 'path', required: true, schema: str, example: 'JK10000001' }],
        responses: { 200: ok(data(ref('VariantWithProduct'))), 401: r('Unauthorized'), 404: r('NotFound') },
      },
    },
    '/products/{id}': {
      get: {
        tags: ['Products'],
        summary: 'Get one product',
        parameters: [p('Id')],
        responses: { 200: ok(data(ref('Product'))), 401: r('Unauthorized'), 404: r('NotFound') },
      },
      put: {
        tags: ['Products'],
        summary: 'Update a product and its variants (the edit form)',
        description:
          'Send the whole form. For `variants`:\n- with `id` → updated (a changed `stockQty` is logged as an `adjustment`)\n- without `id` → created\n- active variants **not** in the list → removed (deactivated if they have sales/stock history, so history stays).' +
          managerNote,
        parameters: [p('Id')],
        requestBody: body(ref('ProductInput')),
        responses: {
          200: ok(data(ref('Product'))),
          400: r('BadRequest'),
          401: r('Unauthorized'),
          403: r('Forbidden'),
          404: r('NotFound'),
          409: r('Conflict'),
          422: r('ValidationFailed'),
        },
      },
      patch: {
        tags: ['Products'],
        summary: 'Update product fields only',
        description: 'E.g. hide from the store: `{ "showInStore": false }`.' + managerNote,
        parameters: [p('Id')],
        requestBody: body(ref('ProductPatch'), { showInStore: false }),
        responses: {
          200: ok(data(ref('Product'))),
          401: r('Unauthorized'),
          403: r('Forbidden'),
          404: r('NotFound'),
          422: r('ValidationFailed'),
        },
      },
      delete: {
        tags: ['Products'],
        summary: 'Delete a product',
        description:
          'Soft delete: the product and its barcodes disappear from lists, scans and the store; sales history is kept.' +
          managerNote,
        parameters: [p('Id')],
        responses: { 204: r('NoContent'), 401: r('Unauthorized'), 403: r('Forbidden'), 404: r('NotFound') },
      },
    },
    '/products/{id}/labels': {
      get: {
        tags: ['Products'],
        summary: 'Barcode label data (one per variant)',
        description: 'Render each `barcode` as CODE128 on the frontend.',
        parameters: [p('Id')],
        responses: {
          200: ok(data({ type: 'array', items: ref('Label') })),
          401: r('Unauthorized'),
          404: r('NotFound'),
        },
      },
    },

    // ================= Inventory =================
    '/inventory': {
      get: {
        tags: ['Inventory'],
        summary: 'Stock list (one row per variant)',
        parameters: [
          q('categoryId', int, 'Product type tile'),
          q(
            'status',
            { type: 'string', enum: ['all', 'low', 'out'], default: 'all' },
            '`low` includes out of stock',
          ),
          q('q', str, 'Search product, brand, barcode, size, colour, material'),
          p('Page'),
          q('limit', { type: 'integer', minimum: 1, maximum: 200, default: 50 }, 'Page size'),
        ],
        responses: { 200: ok(paged(ref('VariantWithProduct'))), 401: r('Unauthorized') },
      },
    },
    '/inventory/summary': {
      get: {
        tags: ['Inventory'],
        summary: 'Stock tiles per product type',
        description: 'First row is the "All" tile (`categoryId: null`).',
        responses: { 200: ok(data({ type: 'array', items: ref('StockTile') })), 401: r('Unauthorized') },
      },
    },
    '/inventory/low-stock': {
      get: {
        tags: ['Inventory'],
        summary: 'Low stock list (lowest first)',
        parameters: [q('limit', { type: 'integer', default: 8, maximum: 100 }, 'How many')],
        responses: { 200: ok(data({ type: 'array', items: ref('LowStockItem') })), 401: r('Unauthorized') },
      },
    },
    '/inventory/top-selling': {
      get: {
        tags: ['Inventory'],
        summary: 'Most selling products',
        parameters: [q('limit', { type: 'integer', default: 6, maximum: 100 }, 'How many')],
        responses: { 200: ok(data({ type: 'array', items: ref('TopProduct') })), 401: r('Unauthorized') },
      },
    },
    '/inventory/movements': {
      get: {
        tags: ['Inventory'],
        summary: 'Stock movement history (newest first)',
        parameters: [
          q('variantId', int, 'One variant'),
          q('productId', int, 'All variants of a product'),
          q('reason', ref('MovementReason'), 'Only this reason'),
          q('from', { type: 'string', format: 'date-time' }, 'From (inclusive)'),
          q('to', { type: 'string', format: 'date-time' }, 'To (inclusive)'),
          p('Page'),
          q('limit', { type: 'integer', minimum: 1, maximum: 200, default: 50 }, 'Page size'),
        ],
        responses: { 200: ok(paged(ref('MovementWithDetails'))), 401: r('Unauthorized') },
      },
    },
    '/inventory/adjust': {
      post: {
        tags: ['Inventory'],
        summary: 'Add or remove stock (− / + buttons)',
        description:
          'Stock can never go below 0 (→ 409). `sale` increases the sold count; `return` decreases it.\n\n**Role:** any user for `sale`; admin or manager for other reasons.',
        requestBody: body(ref('AdjustInput'), {
          barcode: 'JK10000008',
          delta: 10,
          reason: 'stock_in',
          note: 'New arrivals',
        }),
        responses: {
          200: ok(data(ref('StockChangeResult'))),
          401: r('Unauthorized'),
          403: r('Forbidden'),
          404: r('NotFound'),
          409: r('Conflict'),
          422: r('ValidationFailed'),
        },
      },
    },
    '/inventory/variants/{id}/stock': {
      put: {
        tags: ['Inventory'],
        summary: 'Set an exact stock count',
        description: 'For the typed-in stock box. The difference is logged as an `adjustment`.' + managerNote,
        parameters: [p('Id')],
        requestBody: body(
          {
            type: 'object',
            required: ['stockQty'],
            properties: { stockQty: { type: 'integer', minimum: 0 }, note: str },
          },
          { stockQty: 6 },
        ),
        responses: {
          200: ok(data(ref('StockChangeResult'))),
          401: r('Unauthorized'),
          403: r('Forbidden'),
          404: r('NotFound'),
          422: r('ValidationFailed'),
        },
      },
    },
    '/inventory/scan': {
      post: {
        tags: ['Inventory'],
        summary: 'Barcode scan',
        description:
          'USB/Bluetooth scanners type the code and press Enter — post that code here with the selected mode.\n\n- `in`: + qty, reason `stock_in` (admin/manager)\n- `out`: − qty, reason `sale`\n- `lookup`: no change\n\n**404** unknown barcode · **400** insufficient stock.',
        requestBody: body(ref('ScanInput'), { barcode: 'JK10000007', mode: 'out', qty: 1 }),
        responses: {
          200: ok(data(ref('ScanResult'))),
          401: r('Unauthorized'),
          403: r('Forbidden'),
          404: {
            description: 'Unknown barcode',
            content: json(ref('Error'), { error: 'No product found for barcode "ABC123"' }),
          },
          400: r('BadRequest'),
          422: r('ValidationFailed'),
        },
      },
    },

    // ================= Billing =================
    '/billing': {
      post: {
        tags: ['Billing'],
        summary: 'Complete a POS sale',
        description:
          'Prices are treated as GST-inclusive. Products, current prices and stock are loaded from the database, and invoice + payment + stock movement changes commit atomically. Reuse `requestId` for safe retries. Line discounts are admin-only; UPI/card require cashier confirmation.',
        requestBody: body(ref('CreateSale')),
        responses: {
          201: ok(data(ref('Sale')), 'Invoice created'),
          200: ok(data(ref('Sale')), 'Idempotent retry; existing invoice returned'),
          400: r('BadRequest'),
          401: r('Unauthorized'),
          403: r('Forbidden'),
          404: r('NotFound'),
          409: r('Conflict'),
          422: r('ValidationFailed'),
        },
      },
      get: {
        tags: ['Billing'],
        summary: 'Search sales history',
        parameters: [
          q('q', str, 'Search invoice number, customer name or mobile'),
          q('from', { type: 'string', format: 'date' }, 'Include sales on or after this date'),
          q('to', { type: 'string', format: 'date' }, 'Include sales on this date'),
          p('Page'),
          q('limit', { type: 'integer', minimum: 1, maximum: 100, default: 20 }, 'Page size'),
        ],
        responses: { 200: ok(paged(ref('Sale'))), 401: r('Unauthorized'), 422: r('ValidationFailed') },
      },
    },
    '/billing/{id}': {
      get: {
        tags: ['Billing'],
        summary: 'Get invoice details for printing',
        parameters: [p('Id')],
        responses: { 200: ok(data(ref('Sale'))), 401: r('Unauthorized'), 404: r('NotFound') },
      },
    },

    // ================= Dashboard =================
    '/dashboard': {
      get: {
        tags: ['Dashboard'],
        summary: 'Everything the dashboard shows, in one call',
        description:
          'Revenue = sales − returns, at the selling price when the movement happened. Dates are IST.',
        parameters: [
          q('days', { type: 'integer', minimum: 1, maximum: 90, default: 7 }, 'Days in the sales chart'),
        ],
        responses: { 200: ok(data(ref('Dashboard'))), 401: r('Unauthorized') },
      },
    },

    // ================= Store (public) =================
    '/store/categories': {
      get: {
        tags: ['Store'],
        summary: 'Product types for the store menu',
        security: [],
        responses: {
          200: ok(data({ type: 'array', items: named({ productCount: int }) }), 'OK', {
            data: [{ id: 1, name: 'Saree', productCount: 2 }],
          }),
        },
      },
    },
    '/store/brands': {
      get: {
        tags: ['Store'],
        summary: 'Brands that have products in the store',
        security: [],
        responses: { 200: ok(data({ type: 'array', items: ref('Ref') })) },
      },
    },
    '/store/products': {
      get: {
        tags: ['Store'],
        summary: 'Product grid',
        description: 'Only active products with `showInStore = true`.',
        security: [],
        parameters: [
          q('categoryId', int, 'Product type'),
          q('brandId', int, 'Brand'),
          q('q', str, 'Search name, brand, type, sub category'),
          q(
            'sort',
            {
              type: 'string',
              enum: ['featured', 'popular', 'price_asc', 'price_desc', 'newest'],
              default: 'featured',
            },
            '`featured` = in-stock first',
          ),
          p('Page'),
          q('limit', { type: 'integer', minimum: 1, maximum: 60, default: 24 }, 'Page size'),
        ],
        responses: { 200: ok(paged(ref('StoreCard'))), 422: r('ValidationFailed') },
      },
    },
    '/store/products/{id}': {
      get: {
        tags: ['Store'],
        summary: 'Product detail page',
        description:
          'Pick a variant on the frontend by matching the selected size + colour + material against `variants`. Disable "Add to bag" when there is no match or `stock` is 0.',
        security: [],
        parameters: [p('Id')],
        responses: { 200: ok(data(ref('StoreProduct'))), 404: r('NotFound') },
      },
    },
  },
};
