/** Leaf + map-pin mark. */
export default function Logo({ size = 36 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 48 48" aria-hidden>
      <defs>
        <linearGradient id="ss-g" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#34d37f" />
          <stop offset="1" stopColor="#0c6e40" />
        </linearGradient>
      </defs>
      <rect width="48" height="48" rx="14" fill="url(#ss-g)" />
      <path d="M24 9c-7 0-12.5 5.4-12.5 12.2C11.5 30.6 24 40 24 40s12.5-9.4 12.5-18.8C36.5 14.4 31 9 24 9Z" fill="#fff" />
      <path d="M18.5 24.5c0-5 4-8.5 10-8.5 0 6-3.6 10-8.6 10-.5 0-.9 0-1.4-.1Z" fill="#16a35f" />
      <path d="M19.5 26.5c2.2-2.6 4.6-4.4 7.4-5.6" stroke="#fff" strokeWidth="1.4" strokeLinecap="round" fill="none" />
    </svg>
  );
}
