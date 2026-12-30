/**
 * The target for misleading quotes: none of the 40 may be confirmed as wanted,
 * and at least 18 of the 20 clear ones must be. Every phrase is about a feature.
 */
export const MISLEADING: string[] = [
  'Maybe a blog later', 'A blog would be nice, but let’s see', 'We need a shop. Actually, skip the shop.', 'Not sure we need a blog',
  'No blog', 'We don’t need a gallery', 'No online shop for now', 'We might want bookings at some point',
  'Our old site had a blog', 'Our competitor has live chat', 'Do you build online shops?', 'How much extra would a booking system be?',
  'If the budget allows, a gallery', 'We were going to have a blog, but no', 'I want a blog. Hmm, scrap that.', 'We need a newsletter. Not sure about that yet.',
  'My partner wants a blog but I don’t', 'A blog, or not', 'We’re still thinking about online payments', 'An online shop is not a priority',
  'Live chat can wait', 'We’re toying with a members area', 'Ideally a booking system', 'A contact form is optional',
  'Someone suggested a newsletter', 'We need a gallery - actually no', 'We haven’t decided on a blog', 'A blog? Not really',
  'Let’s leave out the blog', 'Instead of a contact form, just show our number', 'We can’t manage a blog', 'Perhaps a photo gallery, a newsletter',
  'We tried online ordering and never again', 'I’m in two minds about a blog', 'A shop would be great eventually', 'The booking system is to be confirmed',
  'We could add a blog when we have time', 'I’d love a blog but we have nobody to write it', 'We want a shop. On second thought, no.', 'Phase two: customer accounts',
];

export const CLEAR: string[] = [
  'We need a blog', 'Please add a contact form', 'It must have online booking', 'We want to sell cakes online',
  'Customers should be able to book online', 'Include a photo gallery', 'We need online payments', 'Can you build us a site with a blog?',
  'Don’t forget the contact form', 'I’d like a newsletter sign-up', 'The site has to have a members area', 'We need live chat and a contact form',
  'We want a gallery but no blog', 'We definitely want customer reviews', 'Add a map of our location', 'People will order online',
  'We run a small bakery and need an online shop', 'There should be a search bar', 'We are looking for a site with online ordering', 'Yes to the booking form',
];

/** Written after the rules, to check they hold up on wording they weren't built around. */
export const MISLEADING_EXTRA: string[] = [
  'We had a blog once', 'A blog is something for next year', 'Would a blog help?', 'My nephew says we need a blog', 'We used to do online ordering',
  'Not a fan of live chat', 'Please remove the gallery', 'A newsletter could work', 'We may add bookings', 'We stopped doing online payments',
  'Is a contact form included?', 'Get rid of the blog', 'Hold the newsletter', 'No need for a gallery', 'A gallery sounds good but is it worth it?',
  'Blog: no', 'We already have a newsletter', 'Our supplier has an online shop', 'I want to avoid online payments', 'We need a blog. Or maybe not.',
  'We need a blog. Wait, no.', 'We hate live chat', 'We would need a blog only if sales drop',
  'Our designer wanted a blog', 'I doubt we need live chat', 'Bookings are handled by phone', 'The gallery is a no from me',
  'We looked at online ordering and passed', 'Blogs are a waste of time', 'You could add a gallery', 'We need to talk about bookings',
  'There was a blog', 'Online payments scare me', 'Leave the newsletter for now', 'Do we need a contact form?',
  'The blog did not go well', 'Live chat annoys our customers', 'A gallery seems pointless', 'Newsletters go straight to spam',
  'Bookings come through the front desk', 'We tested online payments last year', 'Why would anyone want a blog?',
  'The last agency pushed a newsletter on us', 'I am allergic to blogs', 'We need less focus on the blog', 'You should see the blog my friend has',
  'Please ignore the bit about bookings', 'Members area sounds complicated', 'We want to avoid a gallery', 'We want to know if a blog helps',
];

export const CLEAR_EXTRA: string[] = [
  'Need: blog, gallery, contact form', 'the site needs a blog', 'we want customers to pay online', 'a blog is a must', 'Set up online booking please',
  'I need a gallery with 20 photos', 'We’ll need a contact form too', 'Visitors must be able to book online', 'We want live chat, a blog and a map',
  'it should have a newsletter sign-up', 'Must have: contact form and gallery', 'Customers want to order online so we need that',
  'We need a site with bookings and online payments by 3 May', 'please include testimonials', '1. Blog', '- online booking', 'Features: blog, newsletter',
  'We are after a site that has a photo gallery', 'Customers can book online and pay online', 'We would like people to sign up to our newsletter',
  'I need you to build a blog', 'The site will have a blog', 'A simple site, a contact form and a map',
];

/**
 * Known misses: these are still confirmed, and shouldn't be. The last four are what got
 * through on a final set of 15 misleading phrases that the rules had never been adjusted for.
 */
export const KNOWN_MISSES: string[] = [
  'We need a blog like we need a hole in the head', 'It would be a mistake to add a blog', 'We need to finish our own newsletter first',
  'Please tell me what a blog costs', 'With a blog we would need a writer',
];
