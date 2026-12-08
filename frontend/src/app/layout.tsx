import type { Metadata, Viewport } from "next";
import { Archivo, JetBrains_Mono } from "next/font/google";
import { CartDrawer } from "@/components/cart/CartDrawer";
import { FlyToCart } from "@/components/cart/FlyToCart";
import { AccountSync } from "@/components/layout/AccountSync";
import { AnnouncementBar } from "@/components/layout/AnnouncementBar";
import { Footer } from "@/components/layout/Footer";
import { Header } from "@/components/layout/Header";
import { MobileBottomNav } from "@/components/layout/MobileBottomNav";
import { MotionProvider } from "@/components/layout/MotionProvider";
import { StoreHydrator } from "@/components/layout/StoreHydrator";
import { Toaster } from "@/components/ui/Toaster";
import { site } from "@/data/site";
import "./globals.css";

const archivo = Archivo({ subsets: ["latin"], axes: ["wdth"], variable: "--font-archivo", display: "swap" });
const mono = JetBrains_Mono({ subsets: ["latin"], variable: "--font-jetbrains", display: "swap" });

export const metadata: Metadata = {
  metadataBase: new URL(process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000"),
  title: { default: `${site.name} — ${site.tagline}`, template: `%s · ${site.name}` },
  description: site.description,
  openGraph: { siteName: site.name, locale: "pt_BR", type: "website" },
};

export const viewport: Viewport = { themeColor: "#f3f3f1" };

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="pt-BR" className={`${archivo.variable} ${mono.variable}`}>
      <body className="flex min-h-dvh flex-col">
        <MotionProvider>
          <a href="#conteudo" className="skip-link">
            Pular para o conteúdo
          </a>
          <StoreHydrator />
          <AccountSync />
          <AnnouncementBar />
          <Header />
          <main id="conteudo" className="flex-1 pb-16 lg:pb-0">
            {children}
          </main>
          <Footer />
          <CartDrawer />
          <FlyToCart />
          <MobileBottomNav />
          <Toaster />
        </MotionProvider>
      </body>
    </html>
  );
}
