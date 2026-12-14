interface StoreHeaderProps {
  active: string
  categories: Array<{ id: number; name: string; productCount: number }>
  bagCount: number
  onCategoryChange: (category: string) => void
}

export default function StoreHeader({ active, categories, bagCount, onCategoryChange }: StoreHeaderProps) {
  const categoryNames = ['All', ...categories.map((category) => category.name)]

  return (
    <header className="store-head"><div className="in">
      <a href="#/store" className="brand" onClick={() => onCategoryChange('All')}><div className="logo-mark">JK</div><b>Jaya Krishna</b></a>
      <nav className="store-nav">{categoryNames.map((type) => (
        <a key={type} href="#/store" className={active === type ? 'active' : ''} onClick={() => onCategoryChange(type)}>{type === 'All' ? 'All products' : type}</a>
      ))}</nav>
      <div className="grow" /><span className="bag">Bag ({bagCount})</span><a className="btn sm" href="#/login">Admin</a>
    </div></header>
  )
}
