import type { Metadata } from 'next';
import Header from '@/components/layout/Header';
import HeroBanner from '@/components/home/HeroBanner';
import WeeklyDeals from '@/components/home/WeeklyDeals';
import FeaturedProducts from '@/components/home/FeaturedProducts';
import BrandStory from '@/components/home/BrandStory';
import Testimonials from '@/components/home/Testimonials';
import NewsletterBanner from '@/components/home/NewsletterBanner';
import Footer from '@/components/layout/Footer';

export const revalidate = 300;

export const metadata: Metadata = {
  alternates: {
    canonical: '/',
  },
  openGraph: {
    type: 'website',
    url: '/',
    title: 'PetSolutions.lk — Premium Pet Care Products',
    description:
      "Sri Lanka's trusted online pet store. Shop premium food, treats, toys, and veterinary essentials for cats & dogs.",
  },
};

export default function Home() {
  return (
    <>
      <Header />
      <main className="min-h-screen bg-[#FEFCF3]">
        {/* 1. Original Preferred Hero Banner with Video & Marquee */}
        <HeroBanner />

        {/* 2. Curated Weekly Deals & Special Promotions */}
        <WeeklyDeals />

        {/* Featured Products 5-Column Grid */}
        <FeaturedProducts />

        {/* 7. Brand Story & Mission */}
        <BrandStory />

        {/* 8. Customer Testimonials & Reviews */}
        <Testimonials />

        {/* 9. Newsletter Subscription Banner */}
        <NewsletterBanner />
      </main>

      {/* 10. Original Preferred Comprehensive Footer */}
      <Footer />
    </>
  );
}
