'use client';

import Image from 'next/image';
import { useEffect, useState } from 'react';
import { heroImages } from '@/data/generatedPhotos';

const STORAGE_KEY = 'photography:home-banner';

export default function Hero() {
  // The server and the first browser render must use the same image.
  const [banner, setBanner] = useState({
    src: heroImages[0] || '',
    unoptimized: false,
    ready: false,
    failedSources: [] as string[],
  });

  useEffect(() => {
    let selected = {
      src: heroImages[Math.floor(Math.random() * heroImages.length)] || '',
      unoptimized: false,
    };
    try {
      const saved = JSON.parse(sessionStorage.getItem(STORAGE_KEY) || 'null');
      if (saved && heroImages.includes(saved.src)) {
        selected = { src: saved.src, unoptimized: saved.unoptimized === true };
      }
    } catch {
      // The banner also works when browser storage is unavailable.
    }
    setBanner({ ...selected, ready: true, failedSources: [] });
  }, []);

  useEffect(() => {
    if (!banner.ready || !banner.src) return;
    try {
      sessionStorage.setItem(STORAGE_KEY, JSON.stringify({
        src: banner.src,
        unoptimized: banner.unoptimized,
      }));
    } catch {
      // Storage is optional; image loading must not depend on it.
    }
  }, [banner.ready, banner.src, banner.unoptimized]);

  const handleImageError = () => {
    setBanner((current) => {
      if (current.src !== banner.src || current.unoptimized !== banner.unoptimized) return current;
      // If Next's optimizer fails, retry the original S3 image directly.
      if (!current.unoptimized) return { ...current, unoptimized: true };
      const failedSources = [...current.failedSources, current.src];
      return {
        ...current,
        src: heroImages.find((src) => !failedSources.includes(src)) || '',
        unoptimized: false,
        failedSources,
      };
    });
  };

  if (!banner.src) return null;

  return (
    <section className="bg-white px-4 pb-12 pt-20 md:px-8 lg:px-12">
      <div className="mx-auto max-w-[1600px]">
        <div className="relative h-[78svh] min-h-[460px] w-full overflow-hidden bg-neutral-50">
          <Image
            key={`${banner.src}-${banner.unoptimized}`}
            src={banner.src}
            alt="Photography"
            fill
            className="object-contain"
            priority
            sizes="(max-width: 1696px) 100vw, 1600px"
            unoptimized={banner.unoptimized}
            onError={handleImageError}
          />
        </div>
      </div>
    </section>
  );
}
