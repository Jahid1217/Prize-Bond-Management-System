import type { Metadata } from "next";
import "./globals.css";
export const metadata: Metadata = {
  title: "Prize Bond Manager",
  description: "Prize bond number management and exact matching",
};
export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="en"><body>{children}</body></html>;
}