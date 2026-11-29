import { GROOM } from '@/lib/types';
import type { Metadata, Viewport } from 'next';
import { Bricolage_Grotesque, DM_Mono, Luckiest_Guy, Shrikhand } from 'next/font/google';
import './globals.css';

const shrikhand = Shrikhand({ weight: '400', subsets: ['latin'], variable: '--font-shrikhand' });
const bricolage = Bricolage_Grotesque({ subsets: ['latin'], variable: '--font-bricolage' });
const dmmono = DM_Mono({ weight: ['400', '500'], subsets: ['latin'], variable: '--font-dmmono' });
const luckiest = Luckiest_Guy({ weight: '400', subsets: ['latin'], variable: '--font-luckiest' });

export const metadata: Metadata = {
  title: `${GROOM}'s Last Quiz`,
  description: 'The bachelor quiz. Four rounds. The groom’s word is law.',
};
export const viewport: Viewport = { themeColor: '#0B1830', width: 'device-width', initialScale: 1, viewportFit: 'cover' };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${shrikhand.variable} ${bricolage.variable} ${dmmono.variable} ${luckiest.variable}`}>
      <body>{children}</body>
    </html>
  );
}
