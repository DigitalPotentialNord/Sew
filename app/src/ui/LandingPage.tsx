/**
 * Landingpage: der kuratierte Einstieg in Organizer Studio.
 *
 * Die Produktbibliothek ist bewusst keine Spiegelung aller registrierten
 * Formen. Nur Vorlagen, deren Grundkonstruktion vollständig als flache,
 * faltbare 2D-Schnitte mit Modulplatzierungen, Zuschnitt und Nähfolge
 * vorliegt, werden hier empfohlen. Die übrigen Definitionen bleiben im
 * Store und im Projekt-Tab unverändert erhalten.
 *
 * Die Kartenillustration zeigt deshalb keine perspektivische Produktansicht,
 * sondern das tatsächlich konstruierte Hauptschnittteil mit Falz, Nähmaß und
 * Modulplatzierungen sowie die zugehörigen flachen Lagen.
 */
import { useCallback, useEffect, useMemo, useRef, type MouseEvent } from 'react';
import { construct, type ComputedPiece } from '../core/construction';
import { pieceVisualMarkings } from '../core/export';
import { PRODUCT_FORMS_ALL, defaultDimsFor, designView, formDef, normalizeBase } from '../core/forms';
import type { BaseFormDef } from '../core/form-types';
import { buildTemplate, type TemplateId } from '../core/project';
import type { BaseFormId } from '../core/types';
import { t } from '../i18n/de';
import { useStore } from '../state/store';
import { navigate } from './navigation';
import { Button } from './parts/primitives';
import { Icon } from './icons';

/**
 * Redaktionelle Allowlist der Landingpage — keine zweite Vorlagendefinition.
 * Die Reihenfolge kommt weiterhin aus `PRODUCT_FORMS_ALL`.
 *
 * Einzelprüfung 09.12.2026: Nur `jewelry-roll` besteht die verbindliche
 * 2D-Prüfung. Die räumlichen Taschen und die Vorlagen mit doppelten,
 * unzugeordneten oder unvollständig markierten Konstruktionsteilen bleiben
 * im Hintergrund verfügbar, werden aber nicht mehr hier empfohlen.
 */
const CURATED_PRODUCT_IDS: ReadonlySet<BaseFormId> = new Set<BaseFormId>(['jewelry-roll']);

/** Fertigmaß einer geschlossenen Form — mit Tiefe oder „flach“. */
function closedSize(d: { closedW: number; closedH: number; closedD: number }): string {
  return d.closedD > 0
    ? t('form.closedSizeValue', { w: d.closedW, h: d.closedH, d: d.closedD })
    : t('form.closedSizeFlat', { w: d.closedW, h: d.closedH });
}

interface CardData {
  readonly form: BaseFormDef;
  readonly name: string;
  readonly desc: string;
  readonly size: string;
  readonly features: readonly string[];
  readonly category: NonNullable<BaseFormDef['category']>;
}

function cardData(form: BaseFormDef): CardData {
  const name = t(form.nameKey);
  return {
    form,
    name,
    desc: t(form.descKey),
    size: closedSize(designView(normalizeBase(defaultDimsFor(form.id)))),
    features: (form.featureKeys ?? []).map((k) => t(k)),
    category: form.category ?? 'alltag',
  };
}

const PRODUCT_CARDS: readonly CardData[] = PRODUCT_FORMS_ALL.filter((form) => CURATED_PRODUCT_IDS.has(form.id)).map(cardData);

/**
 * Grundform/Produkt wählen: übergibt die tatsächliche Form-ID an die bestehende
 * Projektinitialisierung und öffnet die Sandbox.
 *
 * `newProject` ersetzt den aktuellen Stand durch genau EIN frisches Projekt mit
 * der gewählten Form. Ist der aktuelle Stand ungespeichert, stellt der Store
 * erst eine Rückfrage; dann bleibt die Landingpage sichtbar und `false`
 * signalisiert „noch nicht geöffnet“.
 */
export function selectFormTemplate(formId: BaseFormId): boolean {
  const store = useStore.getState();
  store.newProject({ preset: { name: t(formDef(formId).nameKey), form: formId } });
  if (useStore.getState().pendingDiscard) return false;
  store.toast(t('toast.loaded'), 'ok');
  navigate('sandbox');
  return true;
}

/** Bestätigte Verwerfen-Rückfrage: die gewählte Vorlage wird jetzt geladen. */
export function confirmFormTemplate(): void {
  useStore.getState().confirmPendingDiscard();
  if (!useStore.getState().pendingDiscard) navigate('sandbox');
}

const PATTERN_INK = '#6f6555';
const PATTERN_SOFT = '#a89a82';
const PATTERN_STITCH = '#b7a98e';
const PATTERN_FABRIC = '#f1e6cf';
const PATTERN_LINING = '#f7efdd';
const PATTERN_BATTING = '#ece5f2';
const PATTERN_PAPER = '#f8f1e3';
const VE = 'non-scaling-stroke' as const;

interface Box {
  readonly x: number;
  readonly y: number;
  readonly w: number;
  readonly h: number;
}

function pieceFill(piece: ComputedPiece): string {
  if (piece.material === 'lining') return PATTERN_LINING;
  if (piece.material === 'batting') return PATTERN_BATTING;
  if (piece.material === 'interfacing') return '#e2e9e7';
  return PATTERN_FABRIC;
}

/** Ein flaches Schnittteil in seine Bildbox einpassen; Kontur und Markierungen kommen aus dem Export-Kern. */
function PatternPiece({
  piece,
  box,
  showPlacements = false,
}: {
  readonly piece: ComputedPiece;
  readonly box: Box;
  readonly showPlacements?: boolean;
}): JSX.Element {
  const markings = pieceVisualMarkings(piece);
  const scale = Math.min(box.w / Math.max(1, piece.w), box.h / Math.max(1, piece.h));
  const x = box.x + (box.w - piece.w * scale) / 2;
  const y = box.y + (box.h - piece.h * scale) / 2;
  return (
    <g transform={`translate(${x} ${y}) scale(${scale})`} data-piece-id={piece.id} data-piece-size={`${piece.w}x${piece.h}`}>
      <path d={markings.cutPath} fill={pieceFill(piece)} stroke={PATTERN_INK} strokeWidth={1.1} vectorEffect={VE} />
      {markings.sewPath ? (
        <path d={markings.sewPath} fill="none" stroke={PATTERN_STITCH} strokeWidth={0.8} strokeDasharray="3 2" vectorEffect={VE} />
      ) : null}
      {markings.foldPath ? (
        <path d={markings.foldPath} fill="none" stroke={PATTERN_SOFT} strokeWidth={1} strokeDasharray="5 2" vectorEffect={VE} />
      ) : null}
      {markings.spinePaths.map((d, index) => (
        <path key={`spine-${index}`} d={d} fill="none" stroke={PATTERN_SOFT} strokeWidth={1} strokeDasharray="5 2" vectorEffect={VE} />
      ))}
      {markings.crossPaths.map((d, index) => (
        <path key={`cross-${index}`} d={d} fill="none" stroke={PATTERN_SOFT} strokeWidth={1} strokeDasharray="5 2" vectorEffect={VE} />
      ))}
      {markings.zipPaths.map((d, index) => (
        <path key={`zip-${index}`} d={d} fill="none" stroke={PATTERN_INK} strokeWidth={0.9} strokeDasharray="1.5 1.5" vectorEffect={VE} />
      ))}
      {showPlacements
        ? markings.placements.map((placement, index) => (
            <rect
              key={`placement-${index}`}
              x={placement.rect.x}
              y={placement.rect.y}
              width={placement.rect.w}
              height={placement.rect.h}
              rx={1.5}
              fill="rgba(45, 110, 95, 0.08)"
              stroke="#2d6e5f"
              strokeWidth={0.8}
              strokeDasharray="3 2"
              vectorEffect={VE}
              data-placement={placement.label}
            >
              <title>{t(`mod.${placement.label}.name`)}</title>
            </rect>
          ))
        : null}
    </g>
  );
}

/** Ableitung der Kartenillustration aus denselben Schnittteilen, die der Planer exportiert. */
function FlatPatternIllustration({ formId, name }: { readonly formId: BaseFormId; readonly name: string }): JSX.Element {
  const preview = useMemo(() => {
    const construction = construct(buildTemplate(formId as TemplateId));
    const pieces = construction.pieces.filter((piece) => piece.kind === 'cut' && piece.w > 0 && piece.h > 0);
    const main = pieces.find((piece) => piece.id === 'panel-aussen') ?? pieces[0];
    const details = pieces
      .filter(
        (piece) =>
          piece.id !== main?.id &&
          (piece.role === 'lining' || piece.material === 'batting' || piece.role === 'closure'),
      )
      .slice(0, 3);
    return { main, details, pieceCount: pieces.length };
  }, [formId]);

  if (!preview.main) return <div className="tpl-card-illu" />;
  const detailBoxes: readonly Box[] = [
    { x: 326, y: 12, w: 142, h: 72 },
    { x: 326, y: 96, w: 142, h: 72 },
    { x: 326, y: 180, w: 142, h: 72 },
  ];
  return (
    <div className="tpl-card-illu">
      <svg
        viewBox="0 0 480 268"
        preserveAspectRatio="xMidYMid meet"
        className="tpl-illu"
        role="img"
        aria-label={name}
        data-template-illustration={formId}
        data-form-id={formId}
        data-view="flat"
        data-piece-count={preview.pieceCount}
      >
        <title>{name}</title>
        <rect x={0.5} y={0.5} width={479} height={267} rx={10} fill={PATTERN_PAPER} />
        <PatternPiece piece={preview.main} box={{ x: 12, y: 12, w: 300, h: 244 }} showPlacements />
        {preview.details.map((piece, index) => (
          <PatternPiece key={`${piece.id}-${index}`} piece={piece} box={detailBoxes[index] ?? { x: 326, y: 180, w: 142, h: 72 }} />
        ))}
      </svg>
    </div>
  );
}

/** Eine kuratierte Produktkarte; die gesamte Karte ist neben dem Button ebenfalls Auswahlfläche. */
function FormCard({
  data,
  onChoose,
}: {
  readonly data: CardData;
  readonly onChoose: (id: BaseFormId) => void;
}): JSX.Element {
  const { form, name, desc, size, features } = data;
  return (
    <li className="landing-item">
      <article
        className="prod-card"
        data-template-id={form.id}
        data-form-id={form.id}
        data-hook-kind="product"
        data-category={data.category}
        data-curated="2d"
        aria-labelledby={`tpl-${form.id}-name`}
        onClick={(event: MouseEvent<HTMLElement>) => {
          if ((event.target as HTMLElement).closest('button')) return;
          onChoose(form.id);
        }}
      >
        <FlatPatternIllustration formId={form.id} name={name} />
        <div className="prod-card-body">
          <p className="prod-card-cat">{t(`landing.cat.${data.category}`)}</p>
          <h3 id={`tpl-${form.id}-name`} className="tpl-card-name">
            {name}
          </h3>
          <p className="tpl-card-desc">{desc}</p>
          {features.length > 0 ? (
            <ul className="prod-card-feats">
              {features.map((feature) => (
                <li key={feature}>{feature}</li>
              ))}
            </ul>
          ) : null}
          <p className="tpl-card-meta">{size}</p>
          <Button
            className="tpl-card-action"
            variant="outline"
            ariaLabel={`${t('landing.useProduct')} – ${name}`}
            onClick={() => onChoose(form.id)}
          >
            {t('landing.useProduct')}
            <Icon name="arrowRight" size={14} />
          </Button>
        </div>
      </article>
    </li>
  );
}

export function LandingPage(): JSX.Element {
  const headingRef = useRef<HTMLHeadingElement>(null);

  // Beim Betreten der Landingpage ist der Titel der sinnvolle Fokus-Anker
  // für Screenreader und Tastatur — ohne sichtbaren Fokusrahmen.
  useEffect(() => {
    headingRef.current?.focus({ preventScroll: true });
  }, []);

  const chooseForm = useCallback((id: BaseFormId): void => {
    selectFormTemplate(id);
  }, []);

  return (
    <div className="landing" data-testid="landing-page">
      <header className="landing-head">
        <div className="landing-brand">
          <span className="brand-mark" aria-hidden="true">
            OS
          </span>
          <span className="landing-brand-name">{t('app.name')}</span>
        </div>
        <Button variant="ghost" size="sm" icon="arrowRight" onClick={() => navigate('sandbox')}>
          {t('landing.openEditor')}
        </Button>
      </header>

      <main className="landing-main">
        <section className="landing-intro" aria-labelledby="landing-title">
          <p className="landing-eyebrow">{t('app.tagline')}</p>
          <h1 id="landing-title" ref={headingRef} tabIndex={-1} className="landing-title">
            {t('landing.title')}
          </h1>
          <p className="landing-sub">{t('landing.products.hint', { n: PRODUCT_CARDS.length })}</p>
        </section>

        <section className="landing-section" aria-labelledby="landing-products-title">
          <div className="landing-section-head">
            <h2 id="landing-products-title" className="landing-section-title">
              {t('landing.products.title')}
            </h2>
            <p className="landing-section-hint">
              {t(PRODUCT_CARDS.length === 1 ? 'landing.products.countOne' : 'landing.products.count', { n: PRODUCT_CARDS.length })}
            </p>
          </div>
          <ul
            className="landing-grid landing-grid-products"
            style={{ gridTemplateColumns: 'minmax(0, 420px)', justifyContent: 'center' }}
          >
            {PRODUCT_CARDS.map((card) => (
              <FormCard key={card.form.id} data={card} onChoose={chooseForm} />
            ))}
          </ul>
        </section>
      </main>
    </div>
  );
}
