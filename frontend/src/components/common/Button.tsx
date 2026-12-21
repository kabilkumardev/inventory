import type { ButtonHTMLAttributes } from 'react'

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: 'default' | 'primary' | 'danger'
  size?: 'small' | 'medium' | 'large'
  block?: boolean
}

export default function Button({
  variant = 'default',
  size = 'medium',
  block = false,
  className = '',
  type = 'button',
  ...props
}: ButtonProps) {
  const classes = ['btn', variant !== 'default' ? variant : '', size === 'small' ? 'sm' : '', size === 'large' ? 'lg' : '', block ? 'block' : '', className]
    .filter(Boolean).join(' ')
  return <button type={type} className={classes} {...props} />
}
