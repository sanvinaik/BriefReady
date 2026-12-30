import type { Result } from '../src/engine/guess';
import { SAMPLES } from '../src/engine/samples';

const BAKERY = SAMPLES[0]!.text;
const YOGA = SAMPLES[2]!.text;
const FURNITURE = SAMPLES[3]!.text;

/** [client message, draft sentence, the claim inside it, what the check should say]. */
export type Claim = [client: string, draft: string, claim: string, result: Result];

/** Written before the rules, then used to build them. */
export const TARGET: Claim[] = [
  // Bakery: 5 pages, modern, Priya sends photos, maybe a blog later, by 15 January
  [BAKERY, 'We will build a site with five pages.', 'five pages', 'match'],
  [BAKERY, 'The price covers an 8-page website.', '8-page website', 'different'],
  [BAKERY, 'It will be ready in two weeks.', 'two weeks', 'none'],
  [BAKERY, 'The design is fully responsive.', 'responsive', 'none'],
  [BAKERY, 'The package includes a blog.', 'blog', 'unsure'],
  [BAKERY, 'You will go live by January 15.', 'January 15', 'match'],
  [BAKERY, 'Launch is planned for 20 January.', '20 January', 'different'],
  [BAKERY, 'The total is ₹45,000.', '₹45,000', 'none'],
  [BAKERY, 'Priya will send the photos.', 'Priya will send the photos', 'match'],
  [BAKERY, 'We will take the photos ourselves.', 'We will take the photos', 'different'],
  [BAKERY, 'We will write the text for every page.', 'We will write the text', 'none'],
  [BAKERY, 'We also add an online shop.', 'online shop', 'none'],
  [BAKERY, 'There is a contact form too.', 'contact form', 'none'],
  [BAKERY, 'The site will be in English and Hindi.', 'Hindi', 'none'],
  [BAKERY, 'We connect it to Instagram.', 'Instagram', 'none'],
  [BAKERY, 'Basic SEO is included.', 'SEO', 'none'],
  [BAKERY, 'You get three months of support.', 'three months', 'none'],
  [BAKERY, 'You get a Home page and a menu page.', 'Home page', 'none'],
  [BAKERY, 'We include free hosting for a year.', 'hosting', 'none'],
  [BAKERY, 'Two rounds of revisions are included.', 'Two rounds of revisions', 'none'],
  // Yoga: named pages, bookings, contact form, no blog, $2,500, 1 March, has a domain, phones, Meera writes
  [YOGA, 'Students can book classes online.', 'book classes online', 'match'],
  [YOGA, 'We will set up a blog for news.', 'blog', 'different'],
  [YOGA, 'There will be no blog.', 'blog', 'match'],
  [YOGA, 'The cost is $2500 in total.', '$2500', 'match'],
  [YOGA, 'The cost is $3,200 in total.', '$3,200', 'different'],
  [YOGA, 'The site goes live on 1st March.', '1st March', 'match'],
  [YOGA, 'The layout is mobile-friendly.', 'mobile-friendly', 'match'],
  [YOGA, 'It works on tablets as well.', 'tablets', 'none'],
  [YOGA, 'We will write the text for you.', 'We will write the text', 'different'],
  [YOGA, 'We build the About page first.', 'About page', 'match'],
  [YOGA, 'You also get a pricing page.', 'pricing page', 'none'],
  [YOGA, 'We will register a new domain.', 'domain', 'different'],
  [YOGA, 'Stripe handles the payments.', 'Stripe', 'none'],
  // Furniture: 5 then 8 pages, no e-commerce for now, around ₹40,000, next Friday
  [FURNITURE, 'The site has 8 pages.', '8 pages', 'unsure'],
  [FURNITURE, 'Our quote is ₹40,000.', '₹40,000', 'unsure'],
  [FURNITURE, 'Our quote is 40k rupees.', '40k rupees', 'unsure'],
  [FURNITURE, 'It includes an online shop.', 'online shop', 'unsure'],
  [FURNITURE, 'It will be done by next Friday.', 'next Friday', 'unsure'],
  [FURNITURE, 'It will have a photo gallery.', 'photo gallery', 'none'],
  // Other wording
  ['We need it in Hindi and English.', 'Pages will be in Hindi.', 'Hindi', 'match'],
  ['We need a site in 14 days.', 'Delivery takes two weeks.', 'two weeks', 'unsure'],
  ['Our budget is 1.5 lakh rupees.', 'We can do this for ₹150,000.', '₹150,000', 'match'],
];

/** Written at the same time and never used to change a rule. The README reports how this one goes. */
export const HELD_OUT: Claim[] = [
  [BAKERY, 'Expect the finished thing within ten working days.', 'ten working days', 'none'],
  [BAKERY, 'Our plan covers all five of your pages.', 'five of your pages', 'match'],
  [BAKERY, 'Half is due up front, which is ₹20,000.', '₹20,000', 'none'],
  [BAKERY, 'We’ll have it online before the 15th of January.', '15th of January', 'match'],
  [BAKERY, 'Customers can place cake orders online.', 'orders online', 'none'],
  [BAKERY, 'It adapts to every screen size.', 'every screen size', 'none'],
  [BAKERY, 'Our photographer will shoot your products.', 'photographer', 'none'],
  [BAKERY, 'A WhatsApp button sits on every page.', 'WhatsApp', 'none'],
  [BAKERY, 'We throw in a logo redesign.', 'logo redesign', 'none'],
  [BAKERY, 'You can post recipes on the blog.', 'blog', 'unsure'],
  [YOGA, 'Visitors reach you through a contact form.', 'contact form', 'match'],
  [YOGA, 'We’ve left the blog out, as you asked.', 'blog', 'match'],
  [YOGA, 'We need Meera to write the text by mid-February.', 'mid-February', 'none'],
  [YOGA, 'Everything fits your $2.5k budget.', '$2.5k', 'match'],
  [YOGA, 'It looks great on phones.', 'phones', 'match'],
  [YOGA, 'We keep the domain you already have.', 'domain', 'match'],
  [YOGA, 'Members log in to see their classes.', 'log in', 'none'],
  [YOGA, 'Launch day is March 8.', 'March 8', 'different'],
  [FURNITURE, 'We suggest a one-page site.', 'one-page site', 'different'],
  [FURNITURE, 'The price is ₹55,000 plus tax.', '₹55,000', 'different'],
  [FURNITURE, 'Payments run through Razorpay.', 'Razorpay', 'none'],
  ['Please translate it to French.', 'We deliver French and German versions.', 'German', 'none'],
  ['We don’t have any photos.', 'You will provide the photos.', 'You will provide the photos', 'unsure'],
  ['It must meet WCAG AA.', 'The site meets WCAG AA.', 'WCAG AA', 'match'],
  ['My cousin will update the site.', 'We offer monthly maintenance.', 'monthly maintenance', 'different'],
];
