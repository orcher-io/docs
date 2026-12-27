// Derived from https://github.com/supabase/supabase; modified by The Orcher Authors. See NOTICE.
'use client'

import React, { FC, useEffect, useId, useState } from 'react'
import Link from 'next/link'
import { useCurrentPath } from '~/hooks/useCurrentPath'
import {
  Badge,
  cn,
  NavigationMenu,
  NavigationMenuContent,
  NavigationMenuItem,
  NavigationMenuLink,
  NavigationMenuList,
  NavigationMenuTrigger,
  navigationMenuTriggerStyle,
} from 'ui'

import type { DropdownMenuItem } from '../Navigation.types'
import MenuIconPicker from './MenuIconPicker'
import { GLOBAL_MENU_ITEMS } from './NavigationMenu.constants'

/**
 * Get TopNav active label based on current pathname
 */
export const useActiveMenuLabel = (menu: typeof GLOBAL_MENU_ITEMS) => {
  const pathname = useCurrentPath()
  const [activeLabel, setActiveLabel] = useState('')

  useEffect(() => {
    // check if homepage
    if (pathname === '/') {
      return setActiveLabel('Home')
    }

    for (let index = 0; index < menu.length; index++) {
      const section = menu[index]
      if (section[0].enabled === false) continue

      // check if first level menu items match the url
      if (section[0].href === pathname) {
        return setActiveLabel(section[0].label)
      }
      // check if second level menu items match the url
      if (section[0].menuItems) {
        section[0].menuItems.map((menuItemGroup) =>
          menuItemGroup
            .filter((menuItem) => menuItem.enabled !== false)
            .map(
              (menuItem) => menuItem.href === pathname && setActiveLabel(section[0].label)
            )
        )
      }
    }
  }, [pathname, menu])

  return activeLabel
}

type MenuGroups = NonNullable<DropdownMenuItem['menuItems']>

/** Splits a group into the label without a link, if it has one, and its links. */
const splitGroup = (group: MenuGroups[number]) => {
  const items = group.filter((item) => item.enabled !== false)
  return { heading: items.find((item) => !item.href), links: items.filter((item) => item.href) }
}

/**
 * The panel of one section: a column for each group. With fewer groups than
 * columns, the first group takes the space that is left.
 */
const MegaMenu: FC<{ groups: MenuGroups }> = ({ groups }) => {
  const id = useId()
  const pathname = useCurrentPath()
  const firstIsWide = groups.length < 3

  return (
    <div className="grid grid-cols-3 gap-x-2 p-3">
      {groups.map((group, groupIdx) => {
        const { heading, links } = splitGroup(group)
        const wide = firstIsWide && groupIdx === 0
        const headingId = `${id}-${groupIdx}`

        return (
          <div
            key={headingId}
            className={cn(wide && 'col-span-2', groupIdx !== 0 && 'border-l border-overlay pl-2')}
          >
            {heading && (
              <div
                id={headingId}
                className="font-mono tracking-wider text-foreground-lighter text-xs uppercase px-2 pt-2 pb-3 leading-none"
              >
                {heading.label}
              </div>
            )}
            <ul
              aria-labelledby={heading && headingId}
              className={cn('grid gap-x-2', wide && 'grid-cols-2')}
            >
              {links.map((item) => (
                <li key={item.href}>
                  <NavigationMenuLink asChild active={item.href === pathname}>
                    <MegaMenuLink item={item} active={item.href === pathname} />
                  </NavigationMenuLink>
                </li>
              ))}
            </ul>
          </div>
        )
      })}
    </div>
  )
}

const MegaMenuLink = React.forwardRef<
  React.ElementRef<'a'>,
  React.ComponentPropsWithoutRef<'a'> & { item: MenuGroups[number][number]; active: boolean }
>(({ item, active, ...props }, ref) => (
  <Link
    {...props}
    ref={ref}
    href={item.href ?? '#'}
    className={cn(
      'group/menu-item flex items-start gap-3 rounded-md p-2 no-underline select-none !outline-none',
      'hover:bg-overlay-hover focus-visible:ring-2 focus-visible:ring-foreground-lighter',
      active && 'bg-overlay-hover'
    )}
  >
    {item.icon && (
      <MenuIconPicker
        icon={item.icon}
        className={cn(
          'mt-0.5 shrink-0 text-foreground-lighter group-hover/menu-item:text-foreground',
          active && 'text-foreground'
        )}
      />
    )}
    <span className="min-w-0 flex-1">
      <span className="flex items-center gap-2 text-sm leading-5 text-foreground">
        {item.label}
        {item.community && <Badge>Community</Badge>}
      </span>
      {item.description && (
        <span className="block text-xs leading-4 text-foreground-lighter">{item.description}</span>
      )}
    </span>
  </Link>
))

const GlobalNavigationMenu: FC = () => {
  const activeLabel = useActiveMenuLabel(GLOBAL_MENU_ITEMS)
  const triggerClassName =
    'h-[var(--header-height)] p-2 bg-transparent border-0 border-b-2 border-transparent font-normal rounded-none text-foreground-light hover:text-foreground data-[state=open]:!text-foreground data-[radix-collection-item]:focus-visible:ring-2 data-[radix-collection-item]:focus-visible:ring-foreground-lighter data-[radix-collection-item]:focus-visible:text-foreground h-full focus-visible:rounded !shadow-none outline-none transition-all outline-0 focus-visible:outline-4 focus-visible:outline-offset-1 focus-visible:outline-brand-600'

  return (
    <div className="flex relative gap-2 justify-start items-end w-full h-full">
      <NavigationMenu
        delayDuration={150}
        skipDelayDuration={300}
        className="w-full flex justify-start h-full"
        renderViewport={false}
      >
        <NavigationMenuList className="px-6 space-x-2 h-[var(--header-height)]">
          {GLOBAL_MENU_ITEMS.filter((section) => section[0].enabled !== false).map(
            (section, sectionIdx) =>
              section[0].menuItems ? (
                <NavigationMenuItem
                  key={`desktop-docs-menu-section-${section[0].label}-${sectionIdx}`}
                  // Not `relative`: the panel is placed against the whole menu, so
                  // that every section opens in the same spot.
                  className="text-sm h-full"
                >
                  <NavigationMenuTrigger
                    className={cn(
                      navigationMenuTriggerStyle(),
                      triggerClassName,
                      activeLabel === section[0].label && 'text-foreground border-foreground'
                    )}
                  >
                    {section[0].label === 'Home' ? (
                      <MenuIconPicker icon={section[0].icon || ''} />
                    ) : (
                      section[0].label
                    )}
                  </NavigationMenuTrigger>
                  <NavigationMenuContent className="absolute top-full left-4 md:w-[min(56rem,calc(100vw-11rem))] max-h-[calc(100vh-4rem)] overflow-y-auto rounded-md border border-overlay bg-background text-foreground-light shadow-lg z-50">
                    <MegaMenu groups={section[0].menuItems} />
                  </NavigationMenuContent>
                </NavigationMenuItem>
              ) : (
                <NavigationMenuItem
                  key={`desktop-docs-menu-section-${section[0].label}-${sectionIdx}`}
                  className="text-sm relative h-full"
                >
                  <NavigationMenuLink asChild>
                    <Link
                      href={section[0].href || '#'}
                      className={cn(
                        navigationMenuTriggerStyle(),
                        triggerClassName,
                        activeLabel === section[0].label && 'text-foreground border-foreground'
                      )}
                    >
                      {section[0].label === 'Home' ? (
                        <MenuIconPicker icon={section[0].icon || ''} />
                      ) : (
                        section[0].label
                      )}
                    </Link>
                  </NavigationMenuLink>
                </NavigationMenuItem>
              )
          )}
        </NavigationMenuList>
      </NavigationMenu>
    </div>
  )
}

export const MenuItem = React.forwardRef<
  React.ElementRef<'a'>,
  React.ComponentPropsWithoutRef<'a'> & {
    icon?: string
    community?: boolean
  }
>(({ className, title, href = '', icon, community, children, ...props }, ref) => {
  return (
    <Link
      href={href}
      ref={ref}
      className={cn(
        'group/menu-item flex items-center gap-2',
        'w-full flex h-8 items-center text-foreground-light text-sm hover:text-foreground select-none rounded-md p-2 leading-none no-underline !outline-none focus-visible:ring-2 focus-visible:ring-foreground-lighter focus-visible:text-foreground',
        className
      )}
      {...props}
    >
      {children ?? (
        <>
          {icon && <MenuIconPicker icon={icon} className="text-foreground-lighter" />}
          <span className="flex-1">{title}</span>
          {community && <Badge>Community</Badge>}
        </>
      )}
    </Link>
  )
})

MegaMenu.displayName = 'MegaMenu'
MegaMenuLink.displayName = 'MegaMenuLink'
GlobalNavigationMenu.displayName = 'GlobalNavigationMenu'
MenuItem.displayName = 'MenuItem'

export default GlobalNavigationMenu
