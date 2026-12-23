import { NAME } from '../../../shared/brand'

/** Two frames of film, one after the other. */
export const Mark = ({ size = 24 }: { size?: number }) => (
  <svg className="mark" width={size} height={size} viewBox="0 0 32 32" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinejoin="round" aria-hidden="true">
    <path d="M15.6 25.4l-5 .9a2 2 0 0 1-2.300-1.600L5.400 8.600a2 2 0 0 1 1.600-2.300l9.600-1.700a2 2 0 0 1 2.300 1.600l.2 1.200" />
    <g transform="rotate(9 20 17.500)"><rect x="12.800" y="7.800" width="14.400" height="19.400" rx="2" /><path d="M16 11.600v.01M16 15.500v.01M16 19.500v.01M16 23.400v.01M24 11.600v.01M24 15.500v.01M24 19.500v.01M24 23.400v.01" strokeWidth="1.900" strokeLinecap="round" /></g>
  </svg>
)
export const Wordmark = () => <span className="wordmark"><Mark />{<b>{NAME}</b>}</span>
