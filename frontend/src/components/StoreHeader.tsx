import { Link } from 'react-router-dom'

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
      <Link to="/store" className="brand" onClick={() => onCategoryChange('All')}><img className="logo-mark" src="/vallalar-logo.png" alt="" /><b>Vallalar Fast Fashion</b></Link>
      <nav className="store-nav">{categoryNames.map((type) => (
        <Link key={type} to="/store" className={active === type ? 'active' : ''} onClick={() => onCategoryChange(type)}>{type === 'All' ? 'All products' : type}</Link>
      ))}</nav>
      <div className="grow" /><span className="bag">Bag ({bagCount})</span><Link className="btn sm" to="/login">Admin</Link>
    </div></header>
  )
}
