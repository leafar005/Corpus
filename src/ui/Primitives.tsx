import type { ButtonHTMLAttributes, ReactNode } from 'react'
import styles from './components.module.css'

export function Section({ title, children }: { title: string; children: ReactNode }) {
  return <section aria-label={title} className={styles.section}>
    <h3>{title}</h3>{children}
  </section>
}

export type ButtonVariant = 'primary' | 'secondary' | 'outline' | 'ghost' | 'accent' | 'danger'
type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: ButtonVariant
  size?: 'small' | 'medium' | 'large'
}
export function Button({ variant = 'primary', size = 'medium', className = '', ...props }: ButtonProps) {
  return <button type="button" className={styles.button + ' ' + className} data-variant={variant} data-size={size} {...props} />
}
