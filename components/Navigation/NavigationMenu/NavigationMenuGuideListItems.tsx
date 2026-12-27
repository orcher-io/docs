// Derived from https://github.com/supabase/supabase; modified by The Orcher Authors. See NOTICE.
import * as Accordion from '@radix-ui/react-accordion'
import { useTheme } from 'next-themes'
import { ChevronDown } from 'lucide-react'
import Image from 'next/legacy/image'
import Link from 'next/link'
import React, { useEffect, useRef, useState } from 'react'

import { useCurrentPath } from '~/hooks/useCurrentPath'
import MenuIconPicker from './MenuIconPicker'

const HeaderLink = React.memo(function HeaderLink(props: {
  title: string
  id: string
  url: string
}) {
  const pathname = useCurrentPath()

  return (
    <span
      className={[
        ' ',
        !props.title && 'capitalize',
        props.url === pathname ? 'text-brand-link' : 'hover:text-brand-link text-foreground',
      ].join(' ')}
    >
      {props.title ?? props.id}
    </span>
  )
})

const ContentAccordionLink = React.memo(function ContentAccordionLink(props: any) {
  const pathname = useCurrentPath()
  const { resolvedTheme } = useTheme()
  const activeItem = props.subItem.url === pathname
  const activeItemRef = useRef<HTMLLIElement>(null)

  const isChildActive =
    props.subItem.items && props.subItem.items.some((child: any) => child.url === pathname)

  // Open the group of the current page, also when a link in the text led here
  const [openItem, setOpenItem] = useState<string>(isChildActive ? props.subItem.url : '')
  useEffect(() => {
    if (isChildActive) setOpenItem(props.subItem.url)
  }, [isChildActive, props.subItem.url])

  const LinkContainer = (props) => {
    const isExternal = props.url.startsWith('https://')

    return (
      <Link
        href={props.url}
        className={props.className}
        aria-current={props.active ? 'page' : undefined}
        target={isExternal ? '_blank' : undefined}
        rel={isExternal ? 'noopener noreferrer' : undefined}
      >
        {props.children}
      </Link>
    )
  }

  useEffect(() => {
    if (!activeItem && !isChildActive) return
    // A group has to be open before its item has a place to scroll to
    const timer = setTimeout(() => {
      activeItemRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' })
    }, 250)
    return () => clearTimeout(timer)
  }, [activeItem, isChildActive, pathname])
  return (
    <>
      {props.subItemIndex === 0 && (
        <>
          <div className="h-px w-full bg-border my-3"></div>
          <span className="font-mono text-xs uppercase text-foreground font-medium tracking-wider">
            {props.parent.name}
          </span>
        </>
      )}
      {props.subItem.items && props.subItem.items.length > 0 ? (
        <Accordion.Root
          collapsible
          type="single"
          className="space-y-0.5"
          value={openItem}
          onValueChange={setOpenItem}
        >
          <Accordion.Item key={props.subItem.url || props.subItem.name} value={props.subItem.url}>
            <Accordion.Trigger
              className={[
                'flex items-center gap-2 w-full',
                'cursor-pointer transition text-sm',
                isChildActive
                  ? 'text-foreground font-medium'
                  : 'hover:text-foreground text-foreground-lighter',
              ].join(' ')}
            >
              <span className="flex items-center justify-between w-full">
                <div className="flex items-center gap-2">
                  {props.subItem.icon && (
                    <Image
                      alt={props.subItem.name}
                      src={`${props.subItem.icon}${!resolvedTheme?.includes('dark') ? '-light' : ''}.svg`}
                      width={15}
                      height={15}
                    />
                  )}
                  {props.subItem.name}
                </div>
                <ChevronDown className="w-4 h-4 transition-transform data-open-parent:rotate-180" />
              </span>
            </Accordion.Trigger>
            <Accordion.Content className="transition data-open:animate-slide-down data-closed:animate-slide-up ml-2">
              {props.subItem.items
                .filter((subItem) => subItem.enabled !== false)
                .map((subSubItem) => {
                  return (
                    <li
                      key={`${props.subItem.name}-${subSubItem.url}`}
                      ref={subSubItem.url === pathname ? activeItemRef : null}
                    >
                      <Link
                        href={`${subSubItem.url}`}
                        aria-current={subSubItem.url === pathname ? 'page' : undefined}
                        className={[
                          'cursor-pointer transition text-sm',
                          subSubItem.url === pathname
                            ? 'text-brand-link font-medium'
                            : 'hover:text-brand-link text-foreground-lighter',
                        ].join(' ')}
                      >
                        {subSubItem.name}
                      </Link>
                    </li>
                  )
                })}
            </Accordion.Content>
          </Accordion.Item>
        </Accordion.Root>
      ) : (
        <li key={props.subItem.name} ref={activeItem ? activeItemRef : null}>
          <LinkContainer
            url={props.subItem.url}
            active={activeItem}
            className={[
              'flex items-center gap-2',
              'cursor-pointer transition text-sm',
              activeItem
                ? 'text-brand-link font-medium'
                : 'hover:text-foreground text-foreground-lighter',
            ].join(' ')}
            parent={props.subItem.parent}
          >
            <div className="flex items-center gap-2">
              {props.subItem.icon && (
                <Image
                  alt={props.subItem.name}
                  src={`${props.subItem.icon}${!resolvedTheme?.includes('dark') ? '-light' : ''}.svg`}
                  width={15}
                  height={15}
                />
              )}
              {props.subItem.name}
            </div>
          </LinkContainer>
        </li>
      )}
    </>
  )
})

const ContentLink = React.memo(function ContentLink(props: any) {
  const pathname = useCurrentPath()

  return (
    <li className="mb-1.5">
      <Link
        href={props.url}
        aria-current={props.url === pathname ? 'page' : undefined}
        className={[
          'cursor-pointer transition text-sm',
          props.url === pathname
            ? 'text-brand-link font-medium'
            : 'hover:text-foreground text-foreground-lighter',
        ].join(' ')}
      >
        {props.icon && (
          <Image alt={props.icon} width={12} height={12} src={`${pathname}${props.icon}`} />
        )}
        {props.name}
      </Link>
    </li>
  )
})

const Content = (props) => {
  const { menu, id } = props

  if (menu.enabled === false) {
    return null
  }

  return (
    <ul className={['relative w-full flex flex-col gap-0 pb-5'].join(' ')}>
      <Link href={menu.url ?? ''}>
        <div className="flex items-center gap-3 my-3 text-brand-link">
          <MenuIconPicker icon={menu.icon} />
          <HeaderLink title={menu.title} url={menu.url} id={id} />
        </div>
      </Link>

      {menu.items
        .filter((item) => item.enabled !== false)
        .map((x) => {
          return (
            <div key={x.name}>
              {x.items && x.items.length > 0 ? (
                <div className="flex flex-col gap-2.5">
                  {x.items
                    .filter((item) => item.enabled !== false)
                    .map((subItem, subItemIndex) => {
                      return (
                        <ContentAccordionLink
                          key={subItem.name}
                          subItem={subItem}
                          subItemIndex={subItemIndex}
                          parent={x}
                        />
                      )
                    })}
                </div>
              ) : x.url ? (
                <ContentLink url={x.url} icon={x.icon} name={x.name} key={x.name} />
              ) : null}
            </div>
          )
        })}
    </ul>
  )
}

export default React.memo(Content)
