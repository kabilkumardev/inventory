'use strict';

/** Lookup values used when creating products (Masters / Settings screen). */
const CATEGORIES = {
  // product type: [default size system, sub categories]
  Saree: ['Free Size', ['Silk Saree', 'Cotton Saree', 'Designer Saree']],
  'T-Shirt': ['General', ['Round Neck', 'Polo', 'V-Neck']],
  Shirt: ['General', ['Plain Shirt', 'Checked Shirt', 'Half Sleeve']],
  Pants: ['Waist', ['Jeans', 'Chinos', 'Formal Trousers']],
};
const SIZE_SYSTEMS = {
  General: ['XS', 'S', 'M', 'L', 'XL', 'XXL'],
  Centimeter: ['38 cm', '40 cm', '42 cm', '44 cm'],
  Waist: ['28', '30', '32', '34', '36'],
  'Free Size': ['Free Size'],
};
const BRANDS = ['US Polo', 'MAX', 'Zudio', 'Nalli', 'Pothys', 'Levis', 'Allen Solly'];
const COLORS = {
  Red: '#c0392b',
  Blue: '#2e5aac',
  Navy: '#1f2a44',
  White: '#eeeeee',
  Black: '#222222',
  Green: '#2e7d4f',
  Maroon: '#7a1f2b',
  Yellow: '#e0b030',
  Grey: '#8a8f98',
  Pink: '#d86a8f',
  Beige: '#d8c3a0',
  Olive: '#6b6b3a',
  Khaki: '#b9a77a',
  Orange: '#e07a2e',
};
const MATERIALS = ['Cotton', 'Silk', 'Nylon', 'Linen', 'Denim', 'Polyester', 'Georgette'];

module.exports = {
  async up(queryInterface) {
    const now = new Date();
    const ts = { created_at: now, updated_at: now };
    const q = (sql, replacements) =>
      queryInterface.sequelize.query(sql, { replacements, type: queryInterface.sequelize.QueryTypes.SELECT });
    const idMap = async (table) =>
      Object.fromEntries((await q(`SELECT id, name FROM ${table}`)).map((r) => [r.name, r.id]));

    await queryInterface.bulkInsert(
      'brands',
      BRANDS.map((name, i) => ({ name, sort_order: i, ...ts })),
    );
    await queryInterface.bulkInsert(
      'materials',
      MATERIALS.map((name, i) => ({ name, sort_order: i, ...ts })),
    );
    await queryInterface.bulkInsert(
      'colors',
      Object.entries(COLORS).map(([name, hex_code], i) => ({ name, hex_code, sort_order: i, ...ts })),
    );
    await queryInterface.bulkInsert(
      'size_systems',
      Object.keys(SIZE_SYSTEMS).map((name, i) => ({ name, sort_order: i, ...ts })),
    );
    const sys = await idMap('size_systems');
    await queryInterface.bulkInsert(
      'sizes',
      Object.entries(SIZE_SYSTEMS).flatMap(([s, sizes]) =>
        sizes.map((name, i) => ({ size_system_id: sys[s], name, sort_order: i, ...ts })),
      ),
    );

    await queryInterface.bulkInsert(
      'categories',
      Object.entries(CATEGORIES).map(([name, [sizeSystem]], i) => ({
        name,
        default_size_system_id: sys[sizeSystem],
        sort_order: i,
        is_active: true,
        ...ts,
      })),
    );
    const cat = await idMap('categories');
    await queryInterface.bulkInsert(
      'sub_categories',
      Object.entries(CATEGORIES).flatMap(([c, [, subs]]) =>
        subs.map((name, i) => ({ category_id: cat[c], name, sort_order: i, ...ts })),
      ),
    );
  },

  async down(queryInterface) {
    await queryInterface.bulkDelete('sub_categories', {});
    await queryInterface.bulkDelete('categories', { name: Object.keys(CATEGORIES) });
    await queryInterface.bulkDelete('sizes', {});
    await queryInterface.bulkDelete('size_systems', {});
    await queryInterface.bulkDelete('colors', {});
    await queryInterface.bulkDelete('materials', {});
    await queryInterface.bulkDelete('brands', {});
  },
};
