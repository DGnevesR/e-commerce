import { Hero } from "@/components/home/Hero";
import { DropTeaser, FlashSale, ForYou, Newsletter } from "@/components/home/Interactive";
import { Benefits, CategoryTiles, Lookbook, PromoBanners } from "@/components/home/Sections";
import { ProductRail } from "@/components/product/ProductRail";
import { getBestSellers, getNewArrivals } from "@/lib/catalog";

export default function HomePage() {
  return (
    <>
      <Hero />
      <Benefits />
      <div className="flex flex-col gap-20 pt-16 sm:gap-24">
        <CategoryTiles />
        <ForYou />
        <FlashSale />
        <PromoBanners />
        <ProductRail title="Mais vendidos" kicker="O que todo mundo está levando" products={getBestSellers(12)} href="/categoria/novidades" />
        <DropTeaser />
        <ProductRail title="Novidades" kicker="Acabou de chegar" products={getNewArrivals(12)} href="/categoria/novidades" />
        <Lookbook />
        <Newsletter />
      </div>
    </>
  );
}
