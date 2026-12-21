import bcrypt from 'bcryptjs';
import {
  Brand,
  Category,
  Color,
  Material,
  Role,
  RolePermission,
  Size,
  SizeSystem,
  SubCategory,
  User,
  sequelize,
} from './models';

export async function seedDesktopDatabase(): Promise<void> {
  await sequelize.transaction(async (transaction) => {
    await RolePermission.destroy({ where: { module: 'scan' }, transaction });
    const adminRole = await Role.findOrCreate({
      where: { name: 'Administrator' },
      defaults: {
        name: 'Administrator',
        description: 'Full access to everything.',
        isSystem: true,
      },
      transaction,
    }).then(([role]) => role);

    await Role.findOrCreate({
      where: { name: 'Manager' },
      defaults: { name: 'Manager', description: 'Manages products, stock and masters.', isSystem: false },
      transaction,
    });
    await Role.findOrCreate({
      where: { name: 'Sales' },
      defaults: { name: 'Sales', description: 'Billing and sale scans.', isSystem: false },
      transaction,
    });

    const adminEmail = process.env.SEED_ADMIN_EMAIL || 'admin@vallalar.local';
    const adminPassword = process.env.SEED_ADMIN_PASSWORD || 'Admin@123';
    const existingAdmin = await User.scope('withPassword').findOne({
      where: { email: adminEmail },
      transaction,
    });
    if (!existingAdmin) {
      await User.create({
        name: 'Store Admin',
        email: adminEmail,
        passwordHash: await bcrypt.hash(adminPassword, 10),
        roleId: adminRole.id,
        employeeCode: 'EMP001',
        incentivePercent: '0',
        isActive: true,
      }, { transaction });
    }

    const brands = ['US Polo', 'MAX', 'Zudio', 'Nalli', 'Pothys', 'Levis', 'Allen Solly'];
    for (const [index, name] of brands.entries()) {
      await Brand.findOrCreate({ where: { name }, defaults: { name, sortOrder: index }, transaction });
    }

    const materials = ['Cotton', 'Silk', 'Nylon', 'Linen', 'Denim', 'Polyester', 'Georgette'];
    for (const [index, name] of materials.entries()) {
      await Material.findOrCreate({ where: { name }, defaults: { name, sortOrder: index }, transaction });
    }

    const colors = [
      ['Red', '#c0392b'], ['Blue', '#2e5aac'], ['Navy', '#1f2a44'], ['White', '#eeeeee'],
      ['Black', '#222222'], ['Green', '#2e7d4f'], ['Maroon', '#7a1f2b'], ['Beige', '#d8c3a0'],
      ['Grey', '#8a8f98'], ['Orange', '#e07a2e'], ['Pink', '#d86a8f'], ['Yellow', '#e0b030'],
    ] as const;
    for (const [index, [name, hexCode]] of colors.entries()) {
      await Color.findOrCreate({ where: { name }, defaults: { name, hexCode, sortOrder: index }, transaction });
    }

    const sizeSystems = {
      General: ['XS', 'S', 'M', 'L', 'XL', 'XXL'],
      Centimeter: ['38 cm', '40 cm', '42 cm', '44 cm'],
      Waist: ['28', '30', '32', '34', '36'],
      'Free Size': ['Free Size'],
    };
    let systemIndex = 0;
    for (const [systemName, names] of Object.entries(sizeSystems)) {
      const [system] = await SizeSystem.findOrCreate({
        where: { name: systemName },
        defaults: { name: systemName, sortOrder: systemIndex++ },
        transaction,
      });
      for (const [sizeIndex, name] of names.entries()) {
        await Size.findOrCreate({
          where: { sizeSystemId: system.id, name },
          defaults: { sizeSystemId: system.id, name, sortOrder: sizeIndex },
          transaction,
        });
      }
    }

    const categories = [
      ['Saree', 'Free Size', ['Silk Saree', 'Cotton Saree', 'Designer Saree']],
      ['T-Shirt', 'General', ['Round Neck', 'Polo', 'V-Neck']],
      ['Shirt', 'General', ['Plain Shirt', 'Checked Shirt', 'Half Sleeve']],
      ['Pants', 'Waist', ['Jeans', 'Chinos', 'Formal Trousers']],
    ] as const;
    for (const [categoryIndex, [categoryName, systemName, subNames]] of categories.entries()) {
      const sizeSystem = await SizeSystem.findOne({ where: { name: systemName }, transaction });
      const [category] = await Category.findOrCreate({
        where: { name: categoryName },
        defaults: {
          name: categoryName,
          defaultSizeSystemId: sizeSystem?.id,
          sortOrder: categoryIndex,
          isActive: true,
        },
        transaction,
      });
      for (const [subIndex, subName] of subNames.entries()) {
        await SubCategory.findOrCreate({
          where: { categoryId: category.id, name: subName },
          defaults: { categoryId: category.id, name: subName, sortOrder: subIndex },
          transaction,
        });
      }
    }
  });
}
