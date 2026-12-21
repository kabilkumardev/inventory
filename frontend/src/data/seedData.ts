import type { InventoryData, Product } from '../types/inventory'

export const colorHex: Record<string, string> = {
  Red: '#c0392b', Blue: '#2e5aac', Navy: '#1f2a44', White: '#eeeeee',
  Black: '#222222', Green: '#2e7d4f', Maroon: '#7a1f2b', Yellow: '#e0b030',
  Grey: '#8a8f98', Pink: '#d86a8f', Beige: '#d8c3a0', Olive: '#6b6b3a',
  Khaki: '#b9a77a', Orange: '#e07a2e',
}

export function colorFor(name: string): string {
  if (colorHex[name]) return colorHex[name]
  let hue = 0
  for (const character of name) hue = (hue * 31 + character.charCodeAt(0)) % 360
  return `hsl(${hue} 45% 50%)`
}

const product = (
  id: number,
  name: string,
  type: string,
  brand: string,
  sub: string,
  sizeSystem: string,
  price: number,
  desc: string,
  variants: Array<[string, string, string, number, number]>,
): Product => ({
  id: `p${id}`,
  name,
  type,
  brand,
  sub,
  sizeSystem,
  price,
  desc,
  lowAt: 5,
  variants: variants.map(([size, color, material, stock, sold], index) => ({
    id: `p${id}-v${index + 1}`,
    size,
    color,
    material,
    stock,
    sold,
    barcode: `JK${10_000_000 + (id - 1) * 10 + index + 1}`,
  })),
})

const sampleProducts: Product[] = [
  product(1, 'Kanchipuram Silk Saree', 'Saree', 'Nalli', 'Silk Saree', 'Free Size', 6500,
    'Pure mulberry silk with a rich zari border, handwoven in Kanchipuram.',
    [['Free Size', 'Maroon', 'Silk', 4, 18], ['Free Size', 'Green', 'Silk', 9, 11], ['Free Size', 'Pink', 'Silk', 2, 7]]),
  product(2, 'Handloom Cotton Saree', 'Saree', 'Pothys', 'Cotton Saree', 'Free Size', 1200,
    'Breathable handloom cotton, perfect for everyday wear.',
    [['Free Size', 'Beige', 'Cotton', 22, 30], ['Free Size', 'Blue', 'Cotton', 14, 19], ['Free Size', 'Yellow', 'Cotton', 0, 12]]),
  product(3, 'Basic Round Neck Tee', 'T-Shirt', 'Zudio', 'Round Neck', 'General', 299,
    'Soft regular-fit tee in 100% combed cotton.',
    [['S', 'Black', 'Cotton', 30, 44], ['M', 'Black', 'Cotton', 25, 61], ['L', 'White', 'Cotton', 3, 52], ['XL', 'Navy', 'Cotton', 18, 20]]),
  product(4, 'Classic Polo T-Shirt', 'T-Shirt', 'US Polo', 'Polo', 'General', 999,
    'Pique polo with embroidered logo and ribbed collar.',
    [['M', 'Navy', 'Cotton', 12, 26], ['L', 'Red', 'Cotton', 8, 15], ['XL', 'White', 'Polyester', 5, 9]]),
  product(5, 'Graphic V-Neck Tee', 'T-Shirt', 'MAX', 'V-Neck', 'General', 449,
    'Lightweight V-neck tee with a printed graphic.',
    [['S', 'Grey', 'Polyester', 16, 8], ['M', 'Olive', 'Cotton', 1, 14], ['L', 'Grey', 'Polyester', 20, 6]]),
  product(6, 'Oxford Plain Shirt', 'Shirt', 'US Polo', 'Plain Shirt', 'Centimeter', 1499,
    'Button-down Oxford shirt with a slim fit.',
    [['38 cm', 'White', 'Cotton', 10, 21], ['40 cm', 'Blue', 'Cotton', 7, 33], ['42 cm', 'Blue', 'Linen', 4, 12]]),
  product(7, 'Checked Casual Shirt', 'Shirt', 'MAX', 'Checked Shirt', 'General', 799,
    'Brushed cotton checks for a relaxed weekend look.',
    [['M', 'Red', 'Cotton', 11, 17], ['L', 'Blue', 'Cotton', 13, 22], ['XL', 'Green', 'Cotton', 0, 9]]),
  product(8, 'Half Sleeve Linen Shirt', 'Shirt', 'Zudio', 'Half Sleeve', 'General', 500,
    'Cool linen blend with a camp collar.',
    [['S', 'Beige', 'Linen', 9, 5], ['M', 'White', 'Linen', 15, 19], ['L', 'Khaki', 'Linen', 6, 10]]),
  product(9, 'Slim Fit Denim Jeans', 'Pants', 'Levis', 'Jeans', 'Waist', 2299,
    'Stretch denim, mid-rise, slim through the leg.',
    [['30', 'Blue', 'Denim', 8, 24], ['32', 'Blue', 'Denim', 3, 38], ['34', 'Black', 'Denim', 12, 16]]),
  product(10, 'Stretch Cotton Chinos', 'Pants', 'Allen Solly', 'Chinos', 'Waist', 1299,
    'Comfort-stretch chinos with a tapered fit.',
    [['30', 'Khaki', 'Cotton', 14, 13], ['32', 'Navy', 'Cotton', 10, 18], ['34', 'Olive', 'Cotton', 2, 7]]),
]

export function createSeedData(): InventoryData {
  const masters = {
    types: ['Saree', 'T-Shirt', 'Shirt', 'Pants'],
    brands: ['US Polo', 'MAX', 'Zudio', 'Nalli', 'Pothys', 'Levis', 'Allen Solly'],
    subcategories: {
      Saree: ['Silk Saree', 'Cotton Saree', 'Designer Saree'],
      'T-Shirt': ['Round Neck', 'Polo', 'V-Neck'],
      Shirt: ['Plain Shirt', 'Checked Shirt', 'Half Sleeve'],
      Pants: ['Jeans', 'Chinos', 'Formal Trousers'],
    },
    sizeSystems: {
      General: ['XS', 'S', 'M', 'L', 'XL', 'XXL'],
      Centimeter: ['38 cm', '40 cm', '42 cm', '44 cm'],
      Waist: ['28', '30', '32', '34', '36'],
      'Free Size': ['Free Size'],
    },
    colors: Object.keys(colorHex),
    materials: ['Cotton', 'Silk', 'Nylon', 'Linen', 'Denim', 'Polyester', 'Georgette'],
    barcodeLabel: { widthMm: 100, heightMm: 150 },
  }
  const allVariants = sampleProducts.flatMap((item) => item.variants.map((variant) => ({ item, variant })))
  const moves: InventoryData['moves'] = []
  const now = Date.now()
  const day = 86_400_000
  for (let index = 0; index < 42; index += 1) {
    const { item, variant } = allVariants[(index * 7) % allVariants.length]
    moves.push({
      ts: now - (index % 7) * day - ((index * 37) % 600) * 60_000,
      code: variant.barcode,
      name: item.name,
      label: [variant.size, variant.color, variant.material].filter(Boolean).join(' / '),
      qty: -(1 + index % 3),
      reason: 'Sale',
      price: item.price,
    })
  }
  for (let index = 0; index < 6; index += 1) {
    const { item, variant } = allVariants[(index * 5 + 2) % allVariants.length]
    moves.push({
      ts: now - index * day - 3 * 60 * 60_000,
      code: variant.barcode,
      name: item.name,
      label: [variant.size, variant.color, variant.material].filter(Boolean).join(' / '),
      qty: 10,
      reason: 'Stock In',
      price: item.price,
    })
  }
  moves.sort((left, right) => right.ts - left.ts)
  return { masters, products: structuredClone(sampleProducts), seq: 10_000_100, moves }
}
