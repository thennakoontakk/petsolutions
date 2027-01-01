import type { Metadata } from 'next';

export const metadata: Metadata = {
  title: 'Products Catalog — Dog & Cat Supplies',
  description:
    'Browse PetSolutions.lk products in Sri Lanka: dog & cat food, bentonite cat litter, dewormers, supplements, and veterinary essentials with islandwide delivery.',
  alternates: {
    canonical: '/products',
  },
  openGraph: {
    title: 'Products Catalog | PetSolutions.lk',
    description:
      'Shop premium dog & cat food, litter, supplements, and veterinary care products online in Sri Lanka.',
    url: '/products',
    type: 'website',
  },
  twitter: {
    card: 'summary_large_image',
    title: 'Products Catalog | PetSolutions.lk',
    description:
      'Shop premium dog & cat food, litter, supplements, and veterinary care products online in Sri Lanka.',
  },
};

export default function ProductsLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return children;
}
