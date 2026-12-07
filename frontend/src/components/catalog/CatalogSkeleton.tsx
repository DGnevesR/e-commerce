export function CatalogSkeleton() {
  return (
    <ul className="grid grid-cols-2 gap-x-3 gap-y-8 md:grid-cols-3 md:gap-x-5 lg:ml-[300px] xl:grid-cols-4" aria-hidden>
      {Array.from({ length: 8 }, (_, i) => (
        <li key={i}>
          <div className="aspect-[3/4] animate-pulse rounded-2xl bg-studio" />
          <div className="mt-3 h-4 w-3/4 rounded bg-studio" />
          <div className="mt-2 h-4 w-1/3 rounded bg-studio" />
        </li>
      ))}
    </ul>
  );
}
