'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useRef } from 'react';

const groups = [
  { name: 'Product', links: [['Platform overview', '/product'], ['All capabilities', '/features'], ['AI workforce', '/ai-agents'], ['Unified inbox', '/ai-customer-support'], ['Android companion', '/app']] },
  { name: 'Solutions', links: [['Beauty and salons', '/industries/beauty-salons'], ['Gyms and wellness', '/industries/gyms-fitness'], ['Dental clinics', '/industries/dental-clinics'], ['Business workflows', '/business-workflow-automation']] },
] as const;

export function CommercialNavigation() {
  const pathname = usePathname();
  const header = useRef<HTMLElement>(null);
  const closeMenus = () => header.current?.querySelectorAll('details[open]').forEach(menu => menu.removeAttribute('open'));

  useEffect(() => {
    closeMenus();
    const outside = (event: PointerEvent) => {
      if (!header.current?.contains(event.target as Node)) closeMenus();
    };
    document.addEventListener('pointerdown', outside);
    return () => document.removeEventListener('pointerdown', outside);
  }, [pathname]);

  return (
    <header ref={header} className="commercial-header" onKeyDown={event => {
      if (event.key !== 'Escape') return;
      const menu = (event.target as HTMLElement).closest('details[open]');
      if (!menu) return;
      menu.removeAttribute('open');
      menu.querySelector('summary')?.focus();
      event.stopPropagation();
    }}>
      <div className="commercial-nav-inner">
        <Link prefetch={false} className="commercial-brand" href="/" onClick={closeMenus}>
          <img src="/logo.svg" width="32" height="32" alt="" /> StarX Flow
        </Link>
        <nav className="commercial-nav-desktop" aria-label="Main navigation">
          {groups.map(group => <details key={group.name}>
            <summary>{group.name}<span aria-hidden="true">⌄</span></summary>
            <ul>{group.links.map(([label, href]) => <li key={href}><Link prefetch={false} href={href} onClick={closeMenus}>{label}</Link></li>)}</ul>
          </details>)}
          <Link prefetch={false} href="/integrations">Integrations</Link>
          <Link prefetch={false} href="/pricing">Pricing</Link>
          <Link prefetch={false} href="/resources">Resources</Link>
        </nav>
        <div className="commercial-nav-actions"><Link prefetch={false} className="commercial-login" href="/login">Log in</Link><Link prefetch={false} className="commercial-demo" href="/demo">Book a demo</Link><Link prefetch={false} className="commercial-nav-trial" href="/signup">Start free trial <span aria-hidden="true">↗</span></Link></div>
        <details className="commercial-nav-mobile">
          <summary>Menu</summary>
          <nav aria-label="Mobile main navigation">
            {groups.flatMap(group => group.links.map(([label, href]) => <Link prefetch={false} key={href} href={href} onClick={closeMenus}>{label}</Link>))}
            {[['Integrations', '/integrations'], ['Pricing', '/pricing'], ['Resources', '/resources'], ['Log in', '/login'], ['Start free trial', '/signup'], ['Book a demo', '/demo']].map(([label, href]) => <Link prefetch={false} key={href} href={href} onClick={closeMenus}>{label}</Link>)}
          </nav>
        </details>
      </div>
    </header>
  );
}
