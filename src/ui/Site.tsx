import { useState } from 'react';
import { picture, type Shape } from '../engine/picture';
import { STYLES, type StyleId } from '../engine/picks';
import type { Edits } from '../engine/outputs';
import type { Analysis } from '../engine/types';

const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

/** The website as far as anyone knows it: solid where it's decided, dashed where it isn't, blank where nobody has said. */
export function Site({ analysis, edits }: { analysis: Analysis; edits: Edits }) {
  const [still, setStill] = useState(false);
  const p = picture(analysis, edits);
  const moving = p.look.shape === 'dashed' || p.blog === 'dashed' || p.pages.versions.length > 1 || p.features.some((f) => f.shape === 'dashed');

  return (
    <figure className={`site${still ? ' still' : ''}`}>
      <div className="drawing" aria-hidden="true">
        <div className="tabs-row">
          <Pages pages={p.pages} />
          {p.blog && <span key={`blog-${p.blog}`} className={`part tab named ${p.blog}${p.blog === 'dashed' ? ' maybe' : ''}`}>Blog</span>}
        </div>
        <Look key={`look-${p.look.shape}-${p.look.style}`} shape={p.look.shape} style={p.look.style} />
        <div className="halves">
          <div key={`text-${p.text}`} className={`part words-part ${p.text}`}>
            <span className="tag">Text</span>
            {p.text !== 'blank' && <><i /><i /><i /></>}
          </div>
          <div key={`photos-${p.photos}`} className={`part photo-part ${p.photos}`}>
            <span className="tag">Photos</span>
            {p.photos !== 'blank' && <svg viewBox="0 0 60 30" preserveAspectRatio="xMidYMax meet"><path d="M2 28 20 9l12 12 8-8 18 15" /><circle cx="46" cy="7" r="3.5" /></svg>}
          </div>
        </div>
        {p.features.length > 0 && (
          <div className="features-row">
            {p.features.map((f) => (
              <span key={`${f.topic}-${f.shape}`} className={`part feature ${f.shape}${f.shape === 'dashed' ? ' maybe' : ''}`}>{cap(f.topic.replace(/^(?:an?|the) /, ''))}</span>
            ))}
          </div>
        )}
        <div className="others">
          {p.others.map((o) => <span key={`${o.id}-${o.shape}`} className={`part other ${o.shape}`}>{o.name}</span>)}
        </div>
      </div>
      <ul className="sr">{p.words.map((w) => <li key={w}>{w}</li>)}</ul>
      <figcaption>
        <p><strong>A picture of what’s decided, not a design.</strong> Solid is decided, dashed is unclear, hatched is not mentioned.</p>
        {moving && <button className="on-dark motion-only" onClick={() => setStill(!still)}>{still ? 'Play' : 'Pause'}</button>}
      </figcaption>
    </figure>
  );
}

function Pages({ pages }: { pages: ReturnType<typeof picture>['pages'] }) {
  const { shape, names, versions } = pages;
  if (names.length > 0) return names.map((n) => <span key={n} className={`part tab named ${shape}`}>{cap(n)}</span>);
  if (versions.length === 0) return <span key={shape} className={`part tab wide ${shape}`}>Pages</span>;
  return (
    <span className={versions.length > 1 ? 'versions' : 'version'}>
      {versions.slice(0, 2).map((n) => (
        <span className="version" key={n}>{Array.from({ length: n }, (_, i) => <span key={i} className={`part tab ${shape}`} />)}</span>
      ))}
    </span>
  );
}

function Look({ shape, style }: { shape: Shape; style?: StyleId }) {
  const layouts = style ? [style] : shape === 'dashed' ? STYLES.map((s) => s.id) : [];
  return (
    <div className={`part look ${shape}`}>
      <span className="tag">Look</span>
      {layouts.map((id) => <div key={id} className={`layout ${id}`}><i /><i /><i /></div>)}
    </div>
  );
}

/** A small working page in each style, so "modern" has something to point at. */
export function StyleSample({ id }: { id: StyleId }) {
  return (
    <span className={`sample ${id}`} aria-hidden="true">
      <span className="s-nav"><b>Your name</b><i /><i /></span>
      <span className="s-head">Your headline goes here</span>
      <span className="s-text">A sentence about what you do.</span>
      <span className="s-button">Button</span>
    </span>
  );
}
