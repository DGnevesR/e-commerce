import { discountPct } from "@/lib/catalog";
import { brl, installments, pixPrice } from "@/lib/pricing";

export function Price({ price, compareAt, size = "sm" }: { price: number; compareAt?: number; size?: "sm" | "lg" }) {
  const inst = installments(price);
  const off = discountPct({ price, compareAt });
  const lg = size === "lg";
  return (
    <div className={lg ? "space-y-1" : "space-y-0.5"}>
      <p className="flex flex-wrap items-baseline gap-x-2">
        {compareAt ? (
          <s className={`text-ink-soft ${lg ? "text-base" : "text-xs"}`}>
            <span className="sr-only">De </span>
            {brl(compareAt)}
          </s>
        ) : null}
        <span className={`font-semibold ${compareAt ? "text-sale" : ""} ${lg ? "text-3xl" : "text-[15px]"}`}>
          {compareAt ? <span className="sr-only">Por </span> : null}
          {brl(price)}
        </span>
        {off ? <span className={`font-mono text-sale ${lg ? "text-sm" : "text-[11px]"}`}>-{off}%</span> : null}
      </p>
      <p className={`text-ink-soft ${lg ? "text-sm" : "text-xs"}`}>
        {inst.count > 1 ? `${inst.count}x de ${brl(inst.value)} sem juros` : "à vista"}
      </p>
      {lg ? (
        <p className="text-sm">
          ou <strong>{brl(pixPrice(price))}</strong> no PIX <span className="text-ink-soft">(5% OFF)</span>
        </p>
      ) : null}
    </div>
  );
}
