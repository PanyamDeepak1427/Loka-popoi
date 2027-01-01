'use client';
import dynamic from 'next/dynamic';

const StitchApp = dynamic(() => import('@/components/StitchApp'), { ssr: false });

export default function Home() {
  return <StitchApp />;
}
