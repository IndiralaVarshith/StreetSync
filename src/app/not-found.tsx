import Link from "next/link";

export default function NotFound() {
  return (
    <div className="mx-auto grid min-h-[70dvh] max-w-lg place-items-center p-6 text-center">
      <div>
        <div className="text-7xl">🧭</div>
        <h1 className="mt-4 text-3xl font-extrabold">This street doesn&apos;t exist</h1>
        <p className="mt-2 text-forest/60">The page you opened isn&apos;t here. It may have moved, or the link has a typo.</p>
        <div className="mt-6 flex flex-wrap justify-center gap-2">
          <Link href="/" className="btn-primary">Go home</Link>
          <Link href="/map" className="btn-outline">Open live map</Link>
          <Link href="/report/new" className="btn-outline">Report a problem</Link>
        </div>
      </div>
    </div>
  );
}
