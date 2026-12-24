"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";

/** Whether an address of the docs is a file: the browser opens it, the router has no page for it. */
export const isFile = (href: string) => /\.[a-z]+$/.test(href.split(/[?#]/)[0] ?? "");

/**
 * A link to a page of the docs, which is asked for when the pointer or the
 * focus comes on it. Next.js asks for every link in sight otherwise: some
 * forty requests a page seen, each one counted by the host.
 */
export function PageLink({
  href,
  onPointerEnter,
  onFocus,
  onNavigate,
  ...rest
}: Omit<React.ComponentProps<typeof Link>, "href" | "prefetch"> & { href: string }) {
  const router = useRouter();
  if (isFile(href)) return <a href={href} onPointerEnter={onPointerEnter} onFocus={onFocus} {...rest} />;
  const ahead = () => {
    if (new URL(href, location.href).pathname !== location.pathname) router.prefetch(href);
  };
  return (
    <Link
      href={href}
      prefetch={false}
      onNavigate={onNavigate}
      onPointerEnter={(e) => {
        ahead();
        onPointerEnter?.(e);
      }}
      onFocus={(e) => {
        ahead();
        onFocus?.(e);
      }}
      {...rest}
    />
  );
}
