'use strict';

/**
 * Optional demo data: the 10 sample products from the prototype, each with an "opening" stock movement.
 * Run after the masters seeder. Skip this in production.
 */
const PRODUCTS = [
  // name, type, brand, sub category, size system, price, description, [[size, colour, material, stock]]
  [
    'Kanchipuram Silk Saree',
    'Saree',
    'Nalli',
    'Silk Saree',
    'Free Size',
    6500,
    'Pure mulberry silk with a rich zari border, handwoven in Kanchipuram.',
    [
      ['Free Size', 'Maroon', 'Silk', 4],
      ['Free Size', 'Green', 'Silk', 9],
      ['Free Size', 'Pink', 'Silk', 2],
    ],
  ],
  [
    'Handloom Cotton Saree',
    'Saree',
    'Pothys',
    'Cotton Saree',
    'Free Size',
    1200,
    'Breathable handloom cotton, perfect for everyday wear.',
    [
      ['Free Size', 'Beige', 'Cotton', 22],
      ['Free Size', 'Blue', 'Cotton', 14],
      ['Free Size', 'Yellow', 'Cotton', 0],
    ],
  ],
  [
    'Basic Round Neck Tee',
    'T-Shirt',
    'Zudio',
    'Round Neck',
    'General',
    299,
    'Soft regular-fit tee in 100% combed cotton.',
    [
      ['S', 'Black', 'Cotton', 30],
      ['M', 'Black', 'Cotton', 25],
      ['L', 'White', 'Cotton', 3],
      ['XL', 'Navy', 'Cotton', 18],
    ],
  ],
  [
    'Classic Polo T-Shirt',
    'T-Shirt',
    'US Polo',
    'Polo',
    'General',
    999,
    'Pique polo with embroidered logo and ribbed collar.',
    [
      ['M', 'Navy', 'Cotton', 12],
      ['L', 'Red', 'Cotton', 8],
      ['XL', 'White', 'Polyester', 5],
    ],
  ],
  [
    'Graphic V-Neck Tee',
    'T-Shirt',
    'MAX',
    'V-Neck',
    'General',
    449,
    'Lightweight V-neck tee with a printed graphic.',
    [
      ['S', 'Grey', 'Polyester', 16],
      ['M', 'Olive', 'Cotton', 1],
      ['L', 'Grey', 'Polyester', 20],
    ],
  ],
  [
    'Oxford Plain Shirt',
    'Shirt',
    'US Polo',
    'Plain Shirt',
    'Centimeter',
    1499,
    'Button-down Oxford shirt with a slim fit.',
    [
      ['38 cm', 'White', 'Cotton', 10],
      ['40 cm', 'Blue', 'Cotton', 7],
      ['42 cm', 'Blue', 'Linen', 4],
    ],
  ],
  [
    'Checked Casual Shirt',
    'Shirt',
    'MAX',
    'Checked Shirt',
    'General',
    799,
    'Brushed cotton checks for a relaxed weekend look.',
    [
      ['M', 'Red', 'Cotton', 11],
      ['L', 'Blue', 'Cotton', 13],
      ['XL', 'Green', 'Cotton', 0],
    ],
  ],
  [
    'Half Sleeve Linen Shirt',
    'Shirt',
    'Zudio',
    'Half Sleeve',
    'General',
    500,
    'Cool linen blend with a camp collar.',
    [
      ['S', 'Beige', 'Linen', 9],
      ['M', 'White', 'Linen', 15],
      ['L', 'Khaki', 'Linen', 6],
    ],
  ],
  [
    'Slim Fit Denim Jeans',
    'Pants',
    'Levis',
    'Jeans',
    'Waist',
    2299,
    'Stretch denim, mid-rise, slim through the leg.',
    [
      ['30', 'Blue', 'Denim', 8],
      ['32', 'Blue', 'Denim', 3],
      ['34', 'Black', 'Denim', 12],
    ],
  ],
  [
    'Stretch Cotton Chinos',
    'Pants',
    'Allen Solly',
    'Chinos',
    'Waist',
    1299,
    'Comfort-stretch chinos with a tapered fit.',
    [
      ['30', 'Khaki', 'Cotton', 14],
      ['32', 'Navy', 'Cotton', 10],
      ['34', 'Olive', 'Cotton', 2],
    ],
  ],
];

module.exports = {
  async up(queryInterface) {
    if (process.env.NODE_ENV === 'production') return;

    const sq = queryInterface.sequelize;
    const select = (sql) => sq.query(sql, { type: sq.QueryTypes.SELECT });
    const map = async (sql, key = (r) => r.name) =>
      Object.fromEntries((await select(sql)).map((r) => [key(r), r.id]));

    const cat = await map('SELECT id, name FROM categories');
    const brand = await map('SELECT id, name FROM brands');
    const sys = await map('SELECT id, name FROM size_systems');
    const color = await map('SELECT id, name FROM colors');
    const mat = await map('SELECT id, name FROM materials');
    const sub = await map(
      'SELECT id, name, category_id FROM sub_categories',
      (r) => `${r.category_id}|${r.name}`,
    );
    const size = await map(
      'SELECT id, name, size_system_id FROM sizes',
      (r) => `${r.size_system_id}|${r.name}`,
    );

    let [{ value: seq }] = await select("SELECT value FROM sequences WHERE name = 'barcode'");
    seq = Number(seq);
    const now = new Date();

    await sq.transaction(async (transaction) => {
      for (const [name, type, b, s, ss, price, desc, variants] of PRODUCTS) {
        const [productId] = await sq.query(
          `INSERT INTO products (name, category_id, brand_id, sub_category_id, size_system_id, description,
             gst_percent, is_active, show_in_store, created_at, updated_at)
           VALUES (?, ?, ?, ?, ?, ?, 5, 1, 1, ?, ?)`,
          {
            replacements: [name, cat[type], brand[b], sub[`${cat[type]}|${s}`], sys[ss], desc, now, now],
            transaction,
          },
        );
        for (const [sz, c, m, stock] of variants) {
          const code = 'VF' + ++seq;
          const [variantId] = await sq.query(
            `INSERT INTO product_variants (product_id, sku, barcode, size_id, color_id, material_id, cost_price, mrp,
               selling_price, stock_qty, sold_qty, low_stock_threshold, is_active, created_at, updated_at)
             VALUES (?, ?, ?, ?, ?, ?, 0, ?, ?, ?, 0, 5, 1, ?, ?)`,
            {
              replacements: [
                productId,
                code,
                code,
                size[`${sys[ss]}|${sz}`],
                color[c],
                mat[m],
                price,
                price,
                stock,
                now,
                now,
              ],
              transaction,
            },
          );
          if (stock > 0) {
            await sq.query(
              `INSERT INTO stock_movements (variant_id, reason, qty_change, stock_before, stock_after, unit_price, note, created_at)
               VALUES (?, 'opening', ?, 0, ?, ?, 'Sample data', ?)`,
              { replacements: [variantId, stock, stock, price, now], transaction },
            );
          }
        }
      }
      await sq.query("UPDATE sequences SET value = ? WHERE name = 'barcode'", {
        replacements: [seq],
        transaction,
      });
    });
  },

  async down(queryInterface) {
    const names = PRODUCTS.map((p) => p[0]);
    const sq = queryInterface.sequelize;
    await sq.query(
      `DELETE m FROM stock_movements m JOIN product_variants v ON v.id = m.variant_id
       JOIN products p ON p.id = v.product_id WHERE p.name IN (?)`,
      { replacements: [names] },
    );
    await queryInterface.bulkDelete('products', { name: names });
  },
};
