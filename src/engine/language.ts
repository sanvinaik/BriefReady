const set = (s: string) => new Set(s.split(' '));

const ENGLISH = set(
  'the we our you your for and with is are it to of need needs want wants would like my have has can will by should please this that be new from not just looking build make website page pages site some all us them they business there if',
);
const OTHER = set(
  'el la los las una para con que por necesito necesitamos nuestro nuestra quiero sitio paginas páginas le les des du une pour avec nous notre je vous est et besoin der die das und wir ich ein eine für mit nicht brauchen unsere um uma nosso precisamos não com mujhe hume hamein ek chahiye ke ki ka hai liye mera meri hamari tak aur nahi mala aahe pahije sito per abbiamo bisogno di nostro een wij voor niet onze',
);

/** The rules only know English. When a message isn't, we say so instead of guessing. */
export function looksEnglish(text: string): boolean {
  const words = text.toLowerCase().match(/[\p{L}\p{M}]+/gu) ?? [];
  if (words.length === 0) return true;
  const foreignScript = words.filter((w) => !/^[\p{Script=Latin}\p{M}]+$/u.test(w)).length;
  if (foreignScript / words.length > 0.3) return false;
  let english = 0;
  let other = 0;
  for (const w of words) {
    if (ENGLISH.has(w)) english++;
    else if (OTHER.has(w)) other++;
  }
  if (other > english) return false;
  return words.length < 12 || english > 0;
}
