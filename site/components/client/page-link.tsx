"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";

/** Whether an address of the docs is a file: the browser opens it, the router has no page for it. */
export const isFile = (href: string) => /\.[a-z]+$/.test(href.split(/[?#]/)[0] ?? "");

/**
 * A link to a page of the docs, which is asked for when the pointer or the
 * focus comes on it. Next.js asks for every link in sight otherwise: some
 * forty requests a page seen, each one counted by the host.
 *
 * A part of the page already open is left to the browser, as with a plain
 * link. The router does not always scroll to it: it then looks for it in the
 * next page, which opens in its middle.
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
      onNavigate={(e) => {
        onNavigate?.(e);
        const { pathname, hash } = new URL(href, location.href);
        if (!hash || pathname !== location.pathname) return;
        e.preventDefault();
        // After the window that this click closes, if any: Base UI can put the page back where it was.
        setTimeout(() => location.assign(hash));
      }}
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
