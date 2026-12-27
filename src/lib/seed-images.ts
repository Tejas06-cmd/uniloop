// Product photos supplied for the six matching demo listings.
const seedImages: Record<string, string> = {
  '22222222-2222-4222-8222-222222222201': '/images/calculator.jpg',
  '22222222-2222-4222-8222-222222222202': '/images/engineering-mathematics.jpg',
  '22222222-2222-4222-8222-222222222203': '/images/headphones.jpg',
  '22222222-2222-4222-8222-222222222204': '/images/study-lamp.jpg',
  '22222222-2222-4222-8222-222222222206': '/images/kettle.jpg',
  '22222222-2222-4222-8222-222222222207': '/images/backpack.jpg',
};

export function getSeedImage(id: string): string | null {
  return seedImages[id] ?? null;
}
