import type { Campus, Category, Condition } from './types';

export const CATS: Category[] = ['Books', 'Electronics', 'Hostel', 'Clothing', 'Other'];
export const CONDITIONS: Condition[] = ['Like new', 'Good', 'Fair'];
export const CAMPUSES: Campus[] = ['North Campus', 'City Campus', 'Lakeside Campus'];

export const FAQ: [string, string][] = [
  [
    'How do I buy something?',
    'Sign in, open an item, click Buy Now, and complete payment on Stripe Checkout in test mode. Your order is marked paid only after Stripe verifies the webhook.',
  ],
  [
    'How do I sell?',
    'Sign in, choose Sell an Item, fill in the details and publish. Your listing is stored in the database and appears on the marketplace right away.',
  ],
  [
    'Where do I collect my order?',
    'At the pickup spot listed on the item. Once payment is confirmed, schedule a pickup time and the seller marks it collected when you meet.',
  ],
  [
    'Are real cards charged?',
    'No. UniLoop runs in Stripe test mode for Merry Hacks. Use Stripe test card numbers to simulate a payment.',
  ],
];

export const TIPS: [string, string][] = [
  ['Meet in public', 'Pick busy campus spots such as the library or canteen.'],
  ['Check before you collect', 'Test electronics and flip through books at pickup.'],
  ['Keep details private', 'Never share passwords, OTPs, or card numbers.'],
];

export const DEMO_USERS = {
  seller: {
    id: '11111111-1111-4111-8111-111111111101',
    email: 'demo-seller@uniloop.campus',
    name: 'Priya M.',
    campus: 'North Campus' as Campus,
  },
  buyer: {
    id: '11111111-1111-4111-8111-111111111102',
    email: 'demo-buyer@uniloop.campus',
    name: 'Aarav S.',
    campus: 'City Campus' as Campus,
  },
};
