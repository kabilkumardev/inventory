import { colorFor } from '../data/seedData'

interface ProductIllustrationProps {
  type: string
  color: string
}

export default function ProductIllustration({ type, color }: ProductIllustrationProps) {
  const fill = colorFor(color)
  return (
    <svg viewBox="0 0 100 100" aria-hidden="true">
      {type === 'Saree' ? (
        <>
          <rect x="22" y="8" width="56" height="84" rx="3" fill={fill} stroke="rgba(0,0,0,.28)" />
          <rect x="22" y="78" width="56" height="14" fill="#d4af37" opacity=".9" />
          <rect x="22" y="8" width="9" height="84" fill="#d4af37" opacity=".9" />
          <path d="M42 8v70M54 8v70M66 8v70" stroke="rgba(0,0,0,.28)" />
          <path d="M22 84h56" stroke={fill} strokeDasharray="3 3" />
        </>
      ) : type === 'Pants' ? (
        <>
          <path d="M30 10h40l5 80H57l-7-52-7 52H25z" fill={fill} stroke="rgba(0,0,0,.28)" />
          <path d="M30 18h40M50 18v20" stroke="rgba(0,0,0,.28)" />
        </>
      ) : (
        <>
          <path d="M35 12l-17 9-8 20 12 5 4-8v52h48V38l4 8 12-5-8-20-17-9c-2 6-8 9-15 9s-13-3-15-9z" fill={fill} stroke="rgba(0,0,0,.28)" />
          {type === 'Shirt' && (
            <>
              <path d="M42 12l8 12 8-12" fill="none" stroke="rgba(0,0,0,.28)" strokeWidth="1.5" />
              <path d="M50 24v66" stroke="rgba(0,0,0,.28)" />
              {[38, 52, 66, 80].map((y) => <circle key={y} cx="50" cy={y} r="1.4" fill="rgba(0,0,0,.28)" />)}
            </>
          )}
        </>
      )}
    </svg>
  )
}
