import type { Metadata } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: 'UniLoop — Campus deals. Second chances.',
  description:
    'A campus marketplace where students buy and sell second-hand essentials through Stripe Checkout.',
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <head>
        <link
          href="https://fonts.googleapis.com/css2?family=Inter:wght@600;700&family=DM+Sans:opsz,wght@9..40,400;9..40,500;9..40,700&family=Newsreader:ital,wght@0,400;0,500;1,400&display=swap"
          rel="stylesheet"
        />
      </head>
      <body>{children}</body>
    </html>
  );
}
