import { Hero } from "@/components/home/Hero";
import { DropTeaser, FlashSale, ForYou, Newsletter } from "@/components/home/Interactive";
import { Benefits, CategoryTiles, FittingPromo, PromoBanners } from "@/components/home/Sections";
import { ProductRail } from "@/components/product/ProductRail";
import { getBestSellers, getDrop, getNewArrivals } from "@/lib/catalog";

export default function HomePage() {
  return (
    <>
      <Hero />
      <Benefits />
      <div className="flex flex-col gap-20 pt-16 sm:gap-24">
        <ProductRail title="Drop 001" kicker="Prove no manequim 3D" products={getDrop()} href="/categoria/drop-001" />
        <CategoryTiles />
        <ForYou />
        <FittingPromo />
        <PromoBanners />
        <ProductRail title="Mais vendidos" kicker="O que todo mundo está levando" products={getBestSellers(12)} href="/categoria/novidades" />
        <FlashSale />
        <DropTeaser />
        <ProductRail title="Novidades" kicker="Acabou de chegar" products={getNewArrivals(12)} href="/categoria/novidades" />
        <Newsletter />
      </div>
    </>
  );
}
