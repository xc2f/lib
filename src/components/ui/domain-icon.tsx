import { Atom, Box, Cpu, Sigma, Terminal } from 'lucide-react'

import type { LibDomain } from '@/types/cms'

interface DomainIconProps {
  domain: LibDomain
  className?: string
}

export function DomainIcon({ domain, className = 'h-4 w-4' }: DomainIconProps) {
  switch (domain) {
    case 'cs':
      return <Terminal className={className} strokeWidth={1.65} />
    case 'ai':
      return <Cpu className={className} strokeWidth={1.65} />
    case 'graphics':
      return <Box className={className} strokeWidth={1.65} />
    case 'math':
      return <Sigma className={className} strokeWidth={1.65} />
    case 'physics':
      return <Atom className={className} strokeWidth={1.65} />
    default:
      return <Terminal className={className} strokeWidth={1.65} />
  }
}
