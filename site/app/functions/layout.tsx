import { Frame } from "@/components/sidebar";

export default function Layout({ children }: { children: React.ReactNode }) {
  return <Frame kind="functions">{children}</Frame>;
}
