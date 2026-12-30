import type { ContextOptions } from './context';
import type { DecisionId, ReasonCode } from './types';

export type Detector = {
  decision: DecisionId;
  /** Words for the topic, used in questions about it: "a blog". */
  topic: string;
  pattern: RegExp;
  /** Set when the wording itself can never be a decision. */
  vague?: ReasonCode;
  partial?: true;
  /** Last look at a match. Return a reason to make it Unclear, or false to ignore it. */
  check?: (match: string, sentence: string, index: number) => ReasonCode | false | undefined;
  /** Two confirmed findings with different values contradict each other. */
  value?: (match: string) => string;
} & Pick<ContextOptions, 'ownsPossession' | 'ownsNegation'>;

export const rx = (s: string) => new RegExp(`(?<![\\p{L}\\p{N}_])(?:${s})(?![\\p{L}\\p{N}_])`, 'giu');

export const NUM: Record<string, number> = {
  one: 1, single: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12,
};
export const N = `\\d{1,3}|${Object.keys(NUM).join('|')}`;
export const MONTH =
  'jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sept?(?:ember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?';
const YEAR = '(?:,? 20\\d\\d)?';
const DAY = '\\d{1,2}(?:st|nd|rd|th)?';
export const DATE = `(?:the )?${DAY}(?: of)? (?:${MONTH})${YEAR}|(?:${MONTH}) ${DAY}${YEAR}|20\\d\\d-\\d\\d-\\d\\d|\\d{1,2}[/.]\\d{1,2}[/.](?:20)?\\d\\d`;
const DUE = 'by|before|no later than|until|due(?: on| by)?|deadline(?: is|:)?(?: on)?|(?:go(?:es)? |going )?live (?:on|by)|launch(?:es|ing)? (?:on|by)|ready (?:on|by|for)|needed (?:on|by)';
export const MONEY = '(?:₹|rs\\.?|inr|us\\$|\\$|£|€|usd|eur|gbp) ?\\d(?:[\\d,]*\\d)?(?:\\.\\d+)?(?: ?(?:k|lakhs?|thousand))?|\\d(?:[\\d,]*\\d)?(?:\\.\\d+)?(?: ?k)? ?(?:rupees|dollars|pounds|euros|lakhs?|usd|inr|eur|gbp)';
export const PAGE = 'home(?: ?page)?|about(?: us)?|contact(?: us)?|services|products|menu|gallery|portfolio|blog|faqs?|team|pricing|testimonials|news|events';
export const STUFF = 'photos?|photographs|pictures|images|text|copy|content|words|wording|videos?|descriptions';
export const LANGUAGE = 'english|hindi|marathi|gujarati|tamil|telugu|kannada|bengali|punjabi|urdu|malayalam|french|german|spanish|italian|portuguese|dutch|arabic|chinese|mandarin|japanese|korean|russian|polish|welsh';
export const SERVICE = 'instagram|facebook|whatsapp|youtube|stripe|razorpay|paypal|google (?:maps|calendar|sheets|analytics|reviews)|mailchimp|hubspot|calendly|shopify|zapier|salesforce|quickbooks|xero|notion|slack|tally|swiggy|zomato|our crm';

export const pageCount = (m: string) => {
  const n = m.toLowerCase().match(new RegExp(`\\d+|${Object.keys(NUM).join('|')}`))?.[0];
  return n ? String(NUM[n] ?? Number(n)) : '1';
};
export const plain = (m: string) => m.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();

export function dateValue(m: string) {
  const text = m.toLowerCase();
  const month = text.match(new RegExp(`\\b(${MONTH})\\b`))?.[1]?.slice(0, 3);
  const day = text.match(/\b(\d{1,2})(?:st|nd|rd|th)?\b/)?.[1];
  return month ? `${month} ${Number(day)}` : plain(text.replace(/^[a-z ]+/, ''));
}

/** "Priya will send the photos by 10 May" dates the photos, not the site. */
function siteDate(match: string, sentence: string, index: number): ReasonCode | undefined {
  if (/\b(?:send|provide|supply|share|deliver|event|sale|holiday|away|opens?|opened|starts?|started|founded|pay)\b/i.test(sentence.slice(0, index))) return 'other-subject';
  const slash = match.match(/\b(\d{1,2})[/.](\d{1,2})[/.]/);
  if (slash && Number(slash[1]) <= 12 && Number(slash[2]) <= 12 && slash[1] !== slash[2]) return 'ambiguous-date';
  return undefined;
}

function siteMoney(_: string, sentence: string): ReasonCode | false | undefined {
  if (/\bbudget\b/i.test(sentence)) return undefined;
  if (/\b(?:sells?|costs?|each|per|delivery|shipping|tickets?|orders?|products?|turnover|revenue|raised|fee|paid)\b/i.test(sentence)) return false;
  return /\b(?:spend|pay|afford|up to|max(?:imum)?|set aside|price)\b/i.test(sentence) ? undefined : 'other-subject';
}

const feature = (topic: string, words: string, extra: Partial<Detector> = {}): Detector => ({
  decision: 'features', topic, pattern: rx(words), ...extra,
});

export const DETECTORS: Detector[] = [
  // Pages and scope
  { decision: 'scope', topic: 'the number of pages', vague: 'approximate',
    pattern: rx(`(?:about|around|roughly|approximately|approx\\.?|at least|up to|max(?:imum)?) (?:${N})[- ]pages?|(?:${N}) ?(?:-|–|to|or) ?(?:${N})[- ]pages?`) },
  { decision: 'scope', topic: 'the number of pages', value: pageCount,
    pattern: rx(`(?:${N})[- ]?(?:page|pages|pager)(?: (?:web ?site|site))?(?! (?:pdf|document|brochure|menu|report|book|leaflet|flyer|essay))|landing page`) },
  { decision: 'scope', topic: 'the pages',
    pattern: rx(`(?:${PAGE})(?:(?:, and |, | and | & )[\\p{L}]+){1,12} pages`) },
  { decision: 'scope', topic: 'the pages',
    pattern: rx(`(?:${PAGE})(?: page)?(?:(?:, and |, & |, | and | & | \\+ )(?:an? |the )?(?:${PAGE})(?: pages?)?)+`),
    check: (m) => (/pages?\b|\bhome\b|\babout\b/i.test(m) ? undefined : false) },
  { decision: 'scope', topic: 'the size of the site', vague: 'vague',
    pattern: rx('(?:a few|several|some|a couple of|multiple|many) pages|(?:small|simple|basic|big|large|full|complete|proper) (?:web ?site|site)|(?:the )?usual pages') },
  { decision: 'scope', topic: 'a website', partial: true, pattern: rx('web ?site|web ?page|online presence') },

  // Main features
  feature('an online shop', 'online (?:shop|store)|web ?shop|e-?commerce(?: (?:site|store|shop))?|shopping cart|sell (?:[\\p{L}]+ ){0,3}online|online order(?:s|ing)|order(?:ing)? online'),
  feature('a shop', '(?<=(?:a|the|no|any|skip|without) )shop(?! (?:in|on|at|near|that|which|owner))', {
    check: (_, s) => (/\b(?:own|run|have|opened|opening|for)\b/i.test(s) ? false : undefined) }),
  feature('bookings', '(?:online )?(?:booking|appointment|reservation)s?(?: (?:system|form|page|calendar))?|book (?:[\\p{L}]+ ){0,3}online'),
  feature('logins', 'log-?ins?|sign-?ups?|user accounts?|customer accounts?|members?[- ](?:area|only|section)'),
  feature('a blog', 'blogs?|news (?:page|section)'),
  feature('a contact form', '(?:contact|enquiry|inquiry|quote) form'),
  feature('a photo gallery', '(?:photo |image )?gallery'),
  feature('a newsletter', 'newsletter(?: sign-?up)?|mailing list'),
  feature('online payments', '(?:online |card )payments?|pay online|checkout'),
  feature('search', 'search (?:bar|box|function|feature)'),
  feature('live chat', 'live chat|chat ?bot'),
  feature('a map', '(?:location |interactive |google )map|map of|(?<=an? )map'),
  feature('customer reviews', 'testimonials|customer reviews'),
  feature('downloads', 'downloadable [\\p{L}]+'),
  feature('features', '(?:all )?the usual (?:features|stuff|things)|basic features|cool features|user[- ]friendly|interactive|bells and whistles|and so on|etc', { vague: 'vague' }),

  // Content
  { decision: 'content', topic: 'who provides the content',
    pattern: rx(`(?:i|we|you|[\\p{L}]+|my [\\p{L}]+|our [\\p{L}]+)(?:['’]ll| will| can| (?:is|are) going to) (?:need to |be )?(?:send(?:ing)?|provid(?:e|ing)|suppl(?:y|ying)|writ(?:e|ing)|shar(?:e|ing)|tak(?:e|ing)|handl(?:e|ing)|do(?:ing)?) (?:you )?(?:(?:the|all|our|my|some|any|new|website|product|of) ){0,4}(?:${STUFF})(?: (?:and|&) (?:the )?(?:${STUFF}))?`) },
  { decision: 'content', topic: 'who provides the content', ownsPossession: true,
    pattern: rx(`(?:i|we)(?: already)? have (?:(?:all|the|our|of|some) ){0,3}(?:${STUFF})(?: (?:and|&) (?:the )?(?:${STUFF}))? ready`) },
  { decision: 'content', topic: 'the content', vague: 'incomplete', ownsNegation: true,
    pattern: rx(`(?:do not|don['’]?t|haven['’]?t) (?:have|got) (?:any |the |good )?(?:${STUFF})|no (?:${STUFF}) yet`) },

  // Branding
  { decision: 'branding', topic: 'the look', ownsPossession: true,
    pattern: rx('#[0-9a-f]{6}|(?:brand |our )?colou?rs (?:are|should be) [\\p{L}]+(?:(?:, | and |, and )[\\p{L}]+)*|(?:use|using|match) our (?:existing |current )?(?:logo|brand(?:ing)?(?: guidelines)?|colou?rs)|(?:look|feel|style|design) (?:just )?like [\\p{L}\\d-]+\\.(?:com|in|org|net|co)(?:\\.[a-z]{2})?|(?:have|send you|attached) (?:a|our|the) (?:logo|brand guidelines)') },
  { decision: 'branding', topic: 'the look', vague: 'vague',
    pattern: rx('modern|clean|professional(?:[- ]looking)?|sleek|beautiful|minimal(?:ist)?|fresh|elegant|premium|luxur(?:y|ious)|stylish|attractive|fancy|eye[- ]catching|trendy|classy|good[- ]looking|look(?:s)? (?:good|nice|great|cool)|on[- ]brand') },

  // Deadline
  { decision: 'deadline', topic: 'the deadline', value: dateValue, check: siteDate, pattern: rx(`(?:${DUE}) (?:${DATE})`) },
  { decision: 'deadline', topic: 'the deadline', vague: 'relative-date',
    pattern: rx(`(?:by |before |in |within |for )?(?:the )?(?:end of (?:the |this |next )?(?:day|week|month|year|quarter)|(?:this |next |coming )(?:week|month|year|monday|tuesday|wednesday|thursday|friday|saturday|sunday|spring|summer|autumn|winter))|(?:by|before) (?:tomorrow|monday|tuesday|wednesday|thursday|friday|saturday|sunday|christmas|diwali|easter|new year|summer|(?:${MONTH})(?! \\d))|(?:in|within) (?:a|an|${N}|a few|a couple of) (?:days?|weeks?|months?)`) },
  { decision: 'deadline', topic: 'the timing', vague: 'vague',
    pattern: rx('quickly|asap|as soon as possible|soon|urgent(?:ly)?|quick turnaround|fast turnaround|right away|no rush|no (?:fixed |real )?deadline|in a hurry'), ownsNegation: true },

  // Budget
  { decision: 'budget', topic: 'the budget', vague: 'approximate', ownsNegation: true,
    check: (m, s) => (siteMoney(m, s) === false ? false : undefined),
    pattern: rx(`(?:about|around|roughly|approximately|approx\\.?|~) ?(?:${MONEY})`) },
  { decision: 'budget', topic: 'the budget', check: siteMoney, ownsPossession: true, value: (m) => m.replace(/[^\d.k]/gi, '').toLowerCase(),
    pattern: rx(`(?:up to |max(?:imum)?(?: of)? |under )?(?:${MONEY})(?: ?(?:-|–|to) ?(?:${MONEY}|\\d[\\d,]*k?))?|budget(?: is|:| of)? \\d[\\d,]*k?(?![\\d,.]*\\d| ?(?:lakhs?|thousand|rupees|dollars|pounds|euros|usd|inr|eur|gbp))`) },
  { decision: 'budget', topic: 'the budget', vague: 'vague', ownsNegation: true, ownsPossession: true,
    pattern: rx('cheap(?:ly)?|affordable|(?:low|small|tight|limited|reasonable|flexible|decent) (?:budget|price|cost)|budget is (?:low|small|tight|limited|flexible)|(?:not|n[\'’]t) (?:too |very |be too )?expensive|no (?:fixed |set )?budget|on a budget') },

  // Hosting and domain
  { decision: 'hosting', topic: 'the domain and hosting', ownsPossession: true, ownsNegation: true,
    pattern: rx('(?:(?:already|do not|don[\'’]?t|haven[\'’]?t) )?(?:have|own|bought|got|registered|need) (?:a |the |our |any |to buy a )?(?:own )?(?:domain|hosting)(?: name)?(?: and (?:a |the )?(?:domain|hosting))?|(?:our )?domain is [\\p{L}\\d-]+(?:\\.[a-z]{2,})+|hosted (?:on|with|by) [\\p{L}\\d]+') },

  // Devices
  { decision: 'devices', topic: 'devices', ownsPossession: true,
    pattern: rx('mobile[- ](?:friendly|first)|responsive|works? (?:well |properly |great )?on (?:a |all |their |my )?(?:phones?|mobiles?|tablets?|laptops?|devices|desktop)(?:(?: and |, )(?:phones?|mobiles?|tablets?|laptops?|desktop|computers?))*|(?:most|all)(?: of)?(?: our| my)? (?:visitors|customers|clients|people|users) (?:will )?(?:use|are on|come from|visit on|browse on) (?:their |a )?(?:phones?|mobiles?|laptops?|computers?)') },

  // Languages
  { decision: 'languages', topic: 'languages',
    pattern: rx(`in (?:both )?(?:${LANGUAGE})(?:(?:, | and |, and | & )(?:${LANGUAGE}))*|(?:${LANGUAGE})(?: and (?:${LANGUAGE}))* versions?|translated? (?:in)?to (?:${LANGUAGE})(?: and (?:${LANGUAGE}))*`) },
  { decision: 'languages', topic: 'languages', vague: 'vague', pattern: rx('bilingual|multi-?lingual|(?:two|three|several|multiple|other|more) languages') },

  // Accessibility
  { decision: 'accessibility', topic: 'accessibility', pattern: rx('wcag(?: ?2(?:\\.\\d)?)?(?: ?(?:aaa|aa|a))?|screen readers?|section 508') },
  { decision: 'accessibility', topic: 'accessibility', vague: 'vague', pattern: rx('accessible|accessibility') },

  // Other services
  { decision: 'services', topic: 'other services', ownsPossession: true,
    pattern: rx(`(?:connect(?:ed|s)?|link(?:ed|s)?|integrat(?:e|es|ed|ion)|sync(?:ed|s)?|embed(?:ded)?|hook(?:ed)? up|show|pay(?:ments?)?) (?:[\\p{L}]+ ){0,4}(?:${SERVICE})|(?:${SERVICE}) (?:integration|feed|link|button|payments?|checkout|chat|embed)`) },

  // Upkeep
  { decision: 'upkeep', topic: 'upkeep',
    pattern: rx('(?:i|we|you|[\\p{L}]+|my [\\p{L}]+|our [\\p{L}]+)(?:[\'’]ll| will| can)? (?:update|maintain|manage|look after) (?:it|the (?:web ?)?site)(?: (?:ourselves|myself|after launch))?|(?:monthly|ongoing|yearly) (?:maintenance|support|updates)') },
  { decision: 'upkeep', topic: 'upkeep', vague: 'vague', pattern: rx('easy to (?:update|maintain|manage|edit)') },

  // What counts as finished
  { decision: 'finished', topic: 'what counts as finished', vague: 'vague',
    pattern: rx('(?:done |finished |complete )?when (?:it|everything|i|we)(?:[\'’]s|[\'’]m|[\'’]re| is| am| are)? (?:all )?(?:looks? )?(?:happy|good|right|great|ready|perfect|like it|love it)') },
  { decision: 'finished', topic: 'what counts as finished',
    pattern: rx('(?:done|finished|complete) when [^.!?;\\n]{3,80}|(?:i|we|[\\p{L}]+|my [\\p{L}]+|our [\\p{L}]+)(?:[\'’]ll| will| has to| have to| must) (?:approve|sign (?:it )?off)(?: (?:on )?(?:it|the (?:web ?)?site|the design|everything))?') },
];

const whole = (s: string) => new RegExp(`^(?:${s})$`, 'iu');
const LIST = (item: string) => `(?:${item})(?:(?:, and |, | and | & )(?:${item}))*`;

/**
 * People answer a direct question in fewer words: "15 January", not "by 15 January".
 * These only run on an answer, and only for the decision that was asked about.
 */
export const ANSWER_DETECTORS: Detector[] = [
  { decision: 'scope', topic: 'the pages', pattern: rx(`${LIST(`(?:an? |the )?(?:${PAGE})(?: page)?`)}(?: pages?)?`) },
  { decision: 'deadline', topic: 'the deadline', value: dateValue, check: siteDate, pattern: rx(DATE) },
  { decision: 'branding', topic: 'the look', pattern: rx('(?:https?:\\/\\/)?(?:www\\.)?[\\p{L}\\d-]+(?:\\.[a-z]{2,})+(?:\\/[^\\s,]*)?') },
  { decision: 'languages', topic: 'languages', pattern: rx(`(?:only |just )?${LIST(LANGUAGE)}(?: only)?`) },
  { decision: 'services', topic: 'other services', pattern: rx(LIST(`(?:our )?(?:${SERVICE})`)) },
];

type ShortAnswer = Pick<Detector, 'decision' | 'topic' | 'pattern' | 'value'>;

/** Answers so short that the whole part has to match. */
export const SHORT_ANSWERS: ShortAnswer[] = [
  { decision: 'scope', topic: 'the number of pages', value: pageCount, pattern: whole(`(?:just |only )?(?:${N})`) },
  { decision: 'budget', topic: 'the budget', value: (m) => m.replace(/[^\d.k]/gi, '').toLowerCase(), pattern: whole('(?:up to |max(?:imum)? )?\\d[\\d,]*(?:\\.\\d+)? ?k?') },
  { decision: 'devices', topic: 'devices', pattern: whole('(?:on )?(?:mostly |mainly )?(?:(?:their |a )?(?:phones?|mobiles?|computers?|laptops?|desktops?|tablets?)|both)(?: (?:and|&) (?:phones?|mobiles?|computers?|laptops?|desktops?|tablets?))?') },
  { decision: 'content', topic: 'who provides the content', pattern: whole('(?:i|we|you|[\\p{L}]+|my [\\p{L}]+|our [\\p{L}]+)(?:[\'’]ll| will| can)(?: (?:do|send|write|provide|handle) (?:it|them|that|both|everything|all of it))?|me|us|i do|we do') },
  { decision: 'upkeep', topic: 'upkeep', pattern: whole('(?:i|we|you|[\\p{L}]+|my [\\p{L}]+|our [\\p{L}]+)(?:[\'’]ll| will| can) (?:do|handle|update|manage) (?:it|that|everything)') },
  { decision: 'finished', topic: 'what counts as finished', pattern: whole('when [^?]{6,80}') },
];

export const YES = whole('yes|yes please|yep|yeah|definitely|of course|absolutely');
export const NO = whole('no|no thanks|no thank you|nope|not needed|none|nothing');
/** Decisions where "yes" or "no" says enough on its own. */
export const YES_SETTLES: DecisionId[] = ['hosting'];
export const NO_SETTLES: DecisionId[] = ['hosting', 'services', 'accessibility'];
