import { usePathname } from 'next/navigation'

/**
 * The path of the open page, without a slash at the end. The static export
 * serves pages at `/guides/security/`, while the menus say `/guides/security`.
 */
export const useCurrentPath = () => {
  const pathname = usePathname() ?? '/'
  return pathname.replace(/\/+$/, '') || '/'
}
