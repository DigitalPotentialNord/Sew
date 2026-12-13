/**
 * Kontextuelle Eigenschaften — kompakt, nur was zum gewählten Modul gehört.
 *
 * Kein dauerhaftes großes Technikpanel: Primärwerte (Größe/Anzahl) oben,
 * Position und Material darunter, Fortgeschrittenes eingeklappt unter
 * „Weitere Einstellungen". Maße/Position Details nur im Expertenmodus.
 *
 * Echte Zwei-Wege-Bindung: jeder Regler schreibt in den Projekt-Stand.
 */
import { Fragment, useEffect, useMemo, useState, type CSSProperties } from 'react';
import { computeSpineBulk } from '../core/evaluation';
import { editableForms, designView, formDef, formSupportsPanels, normalizeBase } from '../core/forms';
import { mm } from '../core/geometry';
import { industrialSpec } from '../core/industrial';
import { derivedDimension, moduleDef } from '../core/modules';
import { paramRule } from '../core/parametric';
import { compatibleAnchorsForModule, suggestRepairMove, type AlignKind } from '../core/placement';
import { PANEL_LIMITS } from '../core/panels';
import { LIMITS, PRACTICE } from '../core/practice';
import type { BaseFormId, Finding, ModuleTypeId, ParamValue } from '../core/types';
import type { Side } from '../core/construction';
import { useStore, type FabricThemeId } from '../state/store';
import { fmtMm, t } from '../i18n/de';
import { Icon, ModuleIcon } from './icons';
import { Button, Collapsible, EmptyState, NumberField, Segmented, SelectField, Switch } from './parts/primitives';

export const FABRIC_THEMES: readonly {
  readonly id: FabricThemeId;
  readonly labelKey: string;
  readonly outer: string;
  readonly inner: string;
  readonly edge: string;
  readonly swatch: string;
}[] = [
  { id: 'linen', labelKey: 'props.theme.linen', outer: '#efe8db', inner: '#f7f3eb', edge: '#d5c9b5', swatch: '#dfd4c0' },
  { id: 'sage', labelKey: 'props.theme.sage', outer: '#dce4da', inner: '#eef3ed', edge: '#b5c4b2', swatch: '#a7bc9f' },
  { id: 'terracotta', labelKey: 'props.theme.terracotta', outer: '#ead8ce', inner: '#f7eee9', edge: '#cfa996', swatch: '#c9886b' },
  { id: 'navy', labelKey: 'props.theme.navy', outer: '#d5dde7', inner: '#eaf0f6', edge: '#a6b6c9', swatch: '#526b8c' },
  { id: 'rose', labelKey: 'props.theme.rose', outer: '#ebdcdc', inner: '#f7efef', edge: '#cfb5b6', swatch: '#c9979a' },
  { id: 'charcoal', labelKey: 'props.theme.charcoal', outer: '#dadcd9', inner: '#eceeed', edge: '#b0b5b1', swatch: '#61676a' },
];

const BASE_PRESETS: readonly { readonly id: string; readonly labelKey: string; readonly w: number; readonly h: number }[] = [
  { id: 'compact', labelKey: 'props.preset.compact', w: 180, h: 150 },
  { id: 'classic', labelKey: 'props.preset.classic', w: 240, h: 200 },
  { id: 'large', labelKey: 'props.preset.large', w: 280, h: 240 },
  { id: 'long', labelKey: 'props.preset.long', w: 240, h: 330 },
];

const ALIGN_LABELS: Record<AlignKind, string> = {
  left: 'props.align.left',
  'center-x': 'props.align.centerX',
  right: 'props.align.right',
  top: 'props.align.top',
  'center-y': 'props.align.centerY',
  bottom: 'props.align.bottom',
};

/** Felder, die selten gebraucht werden — landen unter „Weitere Einstellungen".
 *  Größe, Anzahl, Nadel- und Gegenstandsmaße bleiben primär (oben sichtbar),
 *  ebenso die ABGELEITETEN Werte: sie sind Lesetext, den man sehen will. */
const ADVANCED_KEYS = new Set([
  'steg', 'zugabe', 'verstaerkung', 'schraege', 'mitZug', 'mitKnopf',
  'saumbreite', 'lochAbstand', 'ueberlappung',
]);
// Hinweis: `polsterung` (M09) ist bewusst KEIN Fortgeschrittenen-Wert mehr — sie
// bestimmt die Dicke des Bandquerschnitts und damit die berechnete Bandbreite;
// im einfachen Modus muss sichtbar sein, warum das Band so breit ist.

export function Properties(): JSX.Element {
  const project = useStore((s) => s.project);
  const c = useStore((s) => s.construction);
  const sel = useStore((s) => s.session.selection);
  const expert = useStore((s) => s.session.mode === 'expert');
  const setParam = useStore((s) => s.setParam);
  const setPar = useStore((s) => s.setPar);
  const relocate = useStore((s) => s.relocate);
  const moveFree = useStore((s) => s.moveFree);
  const alignSelected = useStore((s) => s.alignSelected);
  const relocateToBest = useStore((s) => s.relocateToBest);
  const reorderInRow = useStore((s) => s.reorderInRow);
  const batchMoveToSide = useStore((s) => s.batchMoveToSide);
  const batchMoveToRow = useStore((s) => s.batchMoveToRow);
  const batchSetLocked = useStore((s) => s.batchSetLocked);
  const batchDuplicate = useStore((s) => s.batchDuplicate);
  const duplicate = useStore((s) => s.duplicate);
  const remove = useStore((s) => s.remove);
  const rotate = useStore((s) => s.rotate);
  const select = useStore((s) => s.select);
  const findings = c.findings;
  const unit = project.settings.unit;

  const singleId = sel.length === 1 ? sel[0] : undefined;
  const repairSuggestion = useMemo(() => {
    if (!singleId) return null;
    return suggestRepairMove(project, singleId, c);
  }, [project, singleId, c]);

  if (sel.length === 0) {
    return (
      <>
        <div className="props-compact-head">
          <span className="pane-title">{t('props.title')}</span>
        </div>
        <div className="props-compact-body">
          <EmptyState icon="sliders" title={t('props.none')} hint={t('props.noneHint')} />
          <RowStructureManager />
          <BaseProperties />
        </div>
      </>
    );
  }

  if (sel.length > 1) {
    const anyUnlocked = sel.some((mid) => !project.modules.find((m) => m.id === mid)?.locked);
    return (
      <>
        <div className="props-compact-head">
          <Button icon="arrowLeft" size="sm" onClick={() => select([])} title={t('props.clearSel')} ariaLabel={t('props.clearSel')} />
          <span className="props-compact-title">{t('props.multi', { n: sel.length })}</span>
        </div>
        <div className="props-compact-body">
          <div className="props-group-label">{t('side.label')}</div>
          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginBottom: 10 }}>
            <Button size="sm" variant="outline" onClick={() => batchMoveToSide(sel, 'left')}>{t('props.batchLeft')}</Button>
            <Button size="sm" variant="outline" onClick={() => batchMoveToSide(sel, 'right')}>{t('props.batchRight')}</Button>
          </div>
          <div className="props-group-label">{t('props.batchRow')}</div>
          <div className="seg" role="group" aria-label={t('props.batchRow')} style={{ marginBottom: 10 }}>
            {project.rows.map((r) => (
              <button key={r.id} type="button" onClick={() => batchMoveToRow(sel, r.id)}>
                {r.name}
              </button>
            ))}
          </div>
          <div className="props-group-label">{t('props.align')}</div>
          <div className="align-grid" role="group" aria-label={t('props.align')}>
            {(['left', 'center-x', 'right', 'top', 'center-y', 'bottom'] as const).map((k) => (
              <button key={k} type="button" className="align-btn" disabled={!anyUnlocked} onClick={() => alignSelected(k, sel)}>
                {t(ALIGN_LABELS[k])}
              </button>
            ))}
          </div>
          <div className="props-group-label">{t('props.actions')}</div>
          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
            <Button size="sm" variant="outline" icon="copy" onClick={() => batchDuplicate(sel)}>{t('props.batchDup')}</Button>
            <Button size="sm" variant="outline" icon={anyUnlocked ? 'lock' : 'unlock'} onClick={() => batchSetLocked(sel, anyUnlocked)}>
              {anyUnlocked ? t('props.batchLock') : t('props.batchUnlock')}
            </Button>
            <Button size="sm" icon="trash" variant="danger" onClick={() => remove(sel)}>{t('props.delete')}</Button>
          </div>
          <p className="hint" style={{ marginTop: 12 }}>{t('props.multiHint')}</p>
        </div>
      </>
    );
  }

  const id = sel[0]!;
  const inst = project.modules.find((m) => m.id === id);
  const placed = c.modules.find((m) => m.instanceId === id);
  if (!inst || !placed) {
    return (
      <>
        <div className="props-compact-head"><span className="pane-title">{t('props.title')}</span></div>
        <div className="props-compact-body"><EmptyState title={t('props.none')} /></div>
      </>
    );
  }
  const def = moduleDef(inst.typeId as ModuleTypeId);
  const idx = c.modules.filter((m) => m.rowId === placed.rowId).findIndex((m) => m.instanceId === id);
  // Flächen-Kontext (Regression C): Slot/Reihenfolge/Wechsel gelten je
  // FLÄCHE — `side` allein ist bei drei oder mehr Flächen nicht eindeutig.
  const panelList = c.panelLayout.panels;
  const panelBased = project.base.panels !== undefined && project.base.panels.length > 0;
  const channelOfInst = (m: { readonly side: Side; readonly panelId?: string }): string | null => {
    if (!panelBased || panelList.length === 0) return null;
    if (m.panelId && panelList.some((p) => p.id === m.panelId)) return m.panelId;
    return panelList[m.side === 'right' ? panelList.length - 1 : 0]!.id;
  };
  const curChannelId = channelOfInst(inst);
  const panelFor = (m: { readonly side: Side; readonly panelId?: string }) => {
    if (!panelBased || panelList.length === 0) return null;
    const direct = m.panelId ? panelList.find((p) => p.id === m.panelId) : undefined;
    if (direct) return direct;
    return panelList[m.side === 'right' ? panelList.length - 1 : 0]!;
  };
  const originOf = (m: { readonly side: Side; readonly panelId?: string }): number => {
    const pan = panelFor(m);
    if (pan) return pan.rect.x;
    const dv = designView(normalizeBase(project.base));
    return m.side === 'right' ? dv.rightOrigin : 0;
  };
  const sameSlot = panelBased
    ? project.modules.filter((m) => m.rowId === inst.rowId && channelOfInst(m) === curChannelId)
    : project.modules.filter((m) => m.rowId === inst.rowId && m.side === inst.side);
  const slotIdx = sameSlot.findIndex((m) => m.id === id);
  const modFindings = findings.filter((f) => f.subject.kind === 'module' && f.subject.id === id);

  // Felder nach Gruppe ordnen; Primärwerte oben, Fortgeschrittenes eingeklappt.
  // ABGELEITETE Felder bleiben primär (sie sind Lesetext, z. B. die berechnete
  // Kanalbreite bei M06 — der Nutzer sieht sie sich verändern).
  const groups = new Map<string, typeof def.fields>();
  for (const f of def.fields) {
    const g = f.groupKey ?? 'g.masse';
    groups.set(g, [...(groups.get(g) ?? []), f]);
  }
  const primaryGroups = [...groups.entries()]
    .map(([g, fs]) => [g, fs.filter((f) => !ADVANCED_KEYS.has(f.key))] as const)
    .filter(([, fs]) => fs.length > 0);
  const advancedFields = def.fields.filter((f) => ADVANCED_KEYS.has(f.key));

  const swapped = inst.rotation % 180 === 90;
  const rotateHint = swapped ? t('props.rotHint90', { deg: String(inst.rotation) }) : inst.rotation === 180 ? t('props.rotHint180') : null;
  // Bei 90°/270° belegt das Feld „Breite“ die vertikale Richtung und umgekehrt —
  // Beschriftung getauscht (+ Gradzahl), Werte bleiben die Konstruktions-Parameter.
  const fieldLabel = (f: (typeof def.fields)[number]): string => {
    // Nur echte Achsenfelder tauschen die Beschriftung: „Bandlänge“/„Bandbreite“
    // (M09) bzw. die berechnete Kanalbreite (M06) sind intrinsische Maße des
    // Moduls und werden durch die Drehung nicht zu Breite/Höhe der Fläche.
    if (swapped && !f.derived && (f.key === 'breite' || f.key === 'hoehe')) {
      const other = def.fields.find((x) => x.key === (f.key === 'breite' ? 'hoehe' : 'breite'));
      return `${t(other?.labelKey ?? (f.key === 'breite' ? 'f.hoehe' : 'f.breite'))} (${inst.rotation}°)`;
    }
    return t(f.labelKey);
  };

  const helpTextFor = (f: (typeof def.fields)[number]): string | undefined => {
    if (f.helpKey) return t(f.helpKey);
    const rule = paramRule(inst.typeId, f.key);
    return rule ? `${t(`prole.${rule.role}`)} · ${t(rule.reasonKey)}` : undefined;
  };

  const renderField = (f: (typeof def.fields)[number]): JSX.Element => {
    const value = inst.params[f.key];
    if (f.derived) {
      // Abgeleitete Maße kommen aus der Moduldefinition (Single Source of Truth),
      // nicht aus einer zweiten Rechnung in der UI.
      const derivedValue = f.key === 'breite' || f.key === 'hoehe' ? Math.round(derivedDimension(def, inst.params, f.key)) : 0;
      return <NumberField key={f.key} label={fieldLabel(f)} value={derivedValue} min={0} max={600} unit="mm" displayUnit={unit} derived help={t('props.derivedHint')} />;
    }
    if (f.kind === 'bool') {
      return <Switch key={f.key} label={fieldLabel(f)} checked={value === true} disabled={inst.locked} onChange={(v) => setParam(id, f.key, v)} />;
    }
    if (f.kind === 'enum') {
      const options = (f.options ?? []).map((o) => ({ value: o.value, label: t(o.labelKey) }));
      // Lange, normierte Wertelisten (z. B. 27 Ringgrößen) als Auswahlfeld —
      // 27 Segmente wären weder lesbar noch touch-tauglich.
      if (options.length > 6) {
        return <SelectField key={f.key} label={fieldLabel(f)} value={String(value)} disabled={inst.locked} options={options} help={helpTextFor(f)} onChange={(v) => setParam(id, f.key, v)} />;
      }
      return (
        <Segmented key={f.key} label={fieldLabel(f)} value={String(value)} disabled={inst.locked} options={options} onChange={(v) => setParam(id, f.key, v)} />
      );
    }
    const numeric = typeof value === 'number' ? value : 0;
    const isLength = f.kind === 'length';
    const rule = paramRule(inst.typeId, f.key);
    const helpText = f.helpKey ? t(f.helpKey) : rule ? `${t(`prole.${rule.role}`)} · ${t(rule.reasonKey)}` : undefined;
    return (
      <NumberField
        key={f.key}
        label={fieldLabel(f)}
        value={numeric}
        min={f.min ?? 0}
        max={f.max ?? 999}
        step={f.step ?? 1}
        unit={isLength ? 'mm' : undefined}
        displayUnit={isLength ? unit : 'mm'}
        help={helpText}
        slider={isLength && (f.max ?? 0) - (f.min ?? 0) > 40}
        disabled={inst.locked}
        onChange={(v: number) => setParam(id, f.key, v as ParamValue)}
      />
    );
  };

  return (
    <>
      <div className="props-compact-head">
        <Button icon="arrowLeft" size="sm" onClick={() => select([])} title={t('props.backToBase')} ariaLabel={t('props.backToBase')} />
        <span className="lib-icon" style={{ width: 24, height: 24 }}>
          <ModuleIcon icon={def.icon} size={14} />
        </span>
        <span className="props-compact-title">{t(def.nameKey)}</span>
        <Button icon="rotate" size="sm" onClick={() => rotate(id)} disabled={inst.locked} title={t('canvas.rotate')} ariaLabel={t('canvas.rotate')} />
        <Button icon="copy" size="sm" onClick={() => duplicate(id)} title={t('props.duplicate')} ariaLabel={t('props.duplicate')} />
        <Button icon="trash" size="sm" variant="danger" onClick={() => remove([id])} disabled={inst.locked} title={t('props.delete')} ariaLabel={t('props.delete')} />
      </div>
      <div className="props-compact-body">
        {inst.locked ? (
          <div className="locked-banner" role="status">
            <Icon name="lock" size={13} />
            <span style={{ flex: 1 }}>{t('place.lockedBlocked')}</span>
            <Button
              size="sm"
              variant="outline"
              icon="unlock"
              onClick={() => setPar((p) => ({ ...p, modules: p.modules.map((m) => (m.id === id ? { ...m, locked: false } : m)) }))}
            >
              {t('canvas.unlock')}
            </Button>
          </div>
        ) : null}

        {modFindings.filter((f) => f.severity !== 'info').length > 0 ? (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 6, marginBottom: 'var(--s3)' }}>
            {modFindings.filter((f) => f.severity !== 'info').map((f, i) => <InlineFinding key={`${f.ruleId}${i}`} finding={f} />)}
          </div>
        ) : null}

        {rotateHint ? (
          <p className="hint" role="status" style={{ margin: '0 0 var(--s2)', padding: '6px 8px', border: '1px solid var(--line-strong)', borderRadius: 6, background: 'var(--warn-soft)' }}>
            {rotateHint}
          </p>
        ) : null}

        {/* Funktionale Auslegung & Kapazität (Single Source of Truth aus Kern) */}
        {(() => {
          const pm = placed.parametric;
          const cap = pm.capacity;
          return (
            <div className={`param-card ${cap.fits ? 'ok' : 'warn'}`} role="region" aria-label={t('param.card.title')}>
              <div className="param-card-head">
                <span className="param-card-title">{t('param.card.title')}</span>
                <span className={`param-pill ${cap.fits ? 'ok' : 'warn'}`}>
                  {cap.fits ? t('param.card.ok') : t('param.card.limit')}
                </span>
              </div>
              <div className="param-summary">{t(pm.summaryKey, pm.summaryValues)}</div>
              <dl className="kv param-kv">
                <dt>{t('param.card.capacity')}</dt>
                <dd>{`${cap.current} / max. ${cap.maxAtCurrentSize} ${t(cap.unitKey)}`}</dd>
                <dt>{t('param.card.usable')}</dt>
                <dd>{`${fmtMm(pm.usableWidthMm, unit)} × ${fmtMm(pm.usableHeightMm, unit)}`}</dd>
                <dt>{t('param.card.bounds')}</dt>
                <dd>{`B ${pm.minFunctionalWidthMm}–${pm.maxFunctionalWidthMm} · H ${pm.minFunctionalHeightMm}–${pm.maxFunctionalHeightMm} mm`}</dd>
                <dt>{t('param.card.material')}</dt>
                <dd>{`${pm.material.effectiveBulkMm} mm · ${pm.material.layerCount} Lagen · ${t(pm.material.hardwareSummaryKey)}`}</dd>
                {cap.openingWidthMm !== undefined ? (
                  <>
                    <dt>{t('param.card.opening')}</dt>
                    <dd>{fmtMm(cap.openingWidthMm, unit)}</dd>
                  </>
                ) : null}
                {cap.stretchPct !== undefined ? (
                  <>
                    <dt>{t('param.card.stretch')}</dt>
                    <dd>{`${cap.stretchPct} %`}</dd>
                  </>
                ) : null}
              </dl>
              {pm.alternativeKey ? (
                <p className="param-alt" role="note">
                  {t(pm.alternativeKey, pm.alternativeValues ?? {})}
                </p>
              ) : null}
            </div>
          );
        })()}

        {/* Primärwerte: Größe / Anzahl */}
        {primaryGroups.map(([gkey, fields]) => (
          <div key={gkey}>
            <div className="props-group-label">{t(gkey)}</div>
            {fields.map(renderField)}
          </div>
        ))}

        {/* Position: bei Außen-Verschlussmodulen echte Snap-on-Außenkanten-Anker, sonst Innenfläche + 2D-Koordinaten */}
        <div className="props-group-label">{placed.exterior ? t('anchor.section') : t('props.position2')}</div>
        {placed.exterior ? (
          <ExteriorAnchorControls id={id} typeId={inst.typeId as ModuleTypeId} anchorId={placed.anchorId} locked={inst.locked} />
        ) : (
        <>
        <div className="field">
          <span className="field-label">{t('side.label')}</span>
          <div className="side-seg" role="group" aria-label={t('side.label')}>
            {panelBased ? (
              panelList.map((pan, i) => {
                const targetSide: Side = i === panelList.length - 1 ? 'right' : 'left';
                return (
                  <button
                    key={pan.id}
                    type="button"
                    aria-pressed={curChannelId === pan.id}
                    disabled={inst.locked}
                    onClick={() => {
                      if (placed.freePositioned) {
                        // Flächenlokalen X-Beibehalten, auf die Zielbreite klemmen.
                        const localX = Math.round(placed.rect.x - originOf(inst));
                        const maxX = Math.max(0, Math.round(pan.widthMm - placed.rect.w));
                        moveFree(id, {
                          side: targetSide,
                          xMm: Math.min(Math.max(0, localX), maxX),
                          yMm: Math.round(placed.rect.y),
                          panelId: pan.id,
                        });
                      } else {
                        const cnt = project.modules.filter(
                          (m) => m.rowId === inst.rowId && m.id !== id && channelOfInst(m) === pan.id,
                        ).length;
                        relocate(id, { side: targetSide, rowId: inst.rowId, index: cnt, panelId: pan.id });
                      }
                    }}
                  >
                    {pan.name}
                  </button>
                );
              })
            ) : (
              <>
                <button
                  type="button"
                  aria-pressed={inst.side === 'left'}
                  disabled={inst.locked}
                  onClick={() => {
                    const d = designView(normalizeBase(project.base));
                    const origin = inst.side === 'right' ? d.rightOrigin : 0;
                    const localX = Math.round(placed.rect.x - origin);
                    if (placed.freePositioned) moveFree(id, { side: 'left', xMm: localX, yMm: Math.round(placed.rect.y) });
                    else {
                      const cnt = project.modules.filter((m) => m.rowId === inst.rowId && m.side === 'left' && m.id !== id).length;
                      relocate(id, { side: 'left' as Side, rowId: inst.rowId, index: cnt });
                    }
                  }}
                >
                  {t('side.left')}
                </button>
                <button
                  type="button"
                  aria-pressed={inst.side === 'right'}
                  disabled={inst.locked}
                  onClick={() => {
                    const d = designView(normalizeBase(project.base));
                    const origin = inst.side === 'right' ? d.rightOrigin : 0;
                    const localX = Math.round(placed.rect.x - origin);
                    if (placed.freePositioned) moveFree(id, { side: 'right', xMm: localX, yMm: Math.round(placed.rect.y) });
                    else {
                      const cnt = project.modules.filter((m) => m.rowId === inst.rowId && m.side === 'right' && m.id !== id).length;
                      relocate(id, { side: 'right' as Side, rowId: inst.rowId, index: cnt });
                    }
                  }}
                >
                  {t('side.right')}
                </button>
              </>
            )}
          </div>
          <p className="hint">{t('side.hint')}</p>
        </div>

        {/* Freie 2D-Koordinaten (X, Y) innerhalb der gewählten Innenfläche */}
        {(() => {
          const d = designView(normalizeBase(project.base));
          // Flächenbezogen (Regression C): Ursprung und Grenzen der eigenen
          // FLÄCHE — nicht der globalen Seite.
          const ownPanel = panelFor(placed);
          const origin = ownPanel ? ownPanel.rect.x : placed.side === 'right' ? d.rightOrigin : 0;
          const faceW = ownPanel ? ownPanel.widthMm : d.faceW;
          const faceH = ownPanel ? ownPanel.heightMm : d.faceH;
          const localX = Math.round(placed.rect.x - origin);
          const localY = Math.round(placed.rect.y);
          // #106 (M-39): Die Felder müssen genau den Bereich anbieten, den die
          // freie Platzierung akzeptiert. Vorher war `min={0}` — 0 mm liegt
          // innerhalb des 10-mm-Rands, wurde vom Modell angenommen und erst
          // nachträglich als V-G-22 („steht über den Rand“) bestraft. `max`
          // berücksichtigte zudem nur den Rand, nicht die Nahtzugabe des
          // Moduls (V-G-24), sodass auch das obere Ende eine vorhersehbare
          // Warnung erzeugen konnte.
          const ea = placed.edgeAllowances;
          const margin = PRACTICE.edgeMarginMm;
          const minX = Math.max(margin, Math.ceil(ea.left));
          const minY = Math.max(margin, Math.ceil(ea.top));
          const maxX = Math.max(minX, Math.floor(faceW - Math.max(margin, ea.right) - placed.rect.w));
          const maxY = Math.max(minY, Math.floor(faceH - Math.max(margin, ea.bottom) - placed.rect.h));
          return (
            <div className="pos-xy-row">
              <NumberField
                label={t('props.posX')}
                value={localX}
                min={minX}
                max={maxX}
                step={1}
                unit="mm"
                displayUnit={unit}
                disabled={inst.locked}
                onChange={(nx) =>
                  moveFree(id, {
                    side: placed.side,
                    xMm: nx,
                    yMm: localY,
                    ...(ownPanel ? { panelId: ownPanel.id } : {}),
                  })
                }
              />
              <NumberField
                label={t('props.posY')}
                value={localY}
                min={minY}
                max={maxY}
                step={1}
                unit="mm"
                displayUnit={unit}
                disabled={inst.locked}
                onChange={(ny) =>
                  moveFree(id, {
                    side: placed.side,
                    xMm: localX,
                    yMm: ny,
                    ...(ownPanel ? { panelId: ownPanel.id } : {}),
                  })
                }
              />
            </div>
          );
        })()}

        {/* 6 Ausrichtungs-Schaltflächen auf der Innenfläche */}
        <div className="field">
          <span className="field-label">{t('props.align')}</span>
          <div className="align-grid" role="group" aria-label={t('props.align')}>
            {(['left', 'center-x', 'right', 'top', 'center-y', 'bottom'] as const).map((k) => (
              <button
                key={k}
                type="button"
                className="align-btn"
                disabled={inst.locked}
                onClick={() => alignSelected(k, [id])}
              >
                {t(ALIGN_LABELS[k])}
              </button>
            ))}
          </div>
        </div>
        <div className="field">
          <span className="field-label">{t('canvas.row')}</span>
          <div className="seg" role="group" aria-label={t('canvas.row')}>
            {project.rows.map((r) => (
              <button
                key={r.id}
                type="button"
                aria-pressed={placed.rowId === r.id}
                disabled={inst.locked}
                onClick={() => {
                  const cnt = project.modules.filter((m) => m.rowId === r.id && m.side === inst.side && m.id !== id).length;
                  relocate(id, { side: inst.side, rowId: r.id, index: cnt });
                }}
              >
                {r.name}
              </button>
            ))}
          </div>
        </div>
        {sameSlot.length > 1 ? (
          <div className="field">
            <span className="field-label">{t('props.order')} ({slotIdx + 1} / {sameSlot.length})</span>
            <div style={{ display: 'flex', gap: 6 }}>
              <Button
                size="sm"
                variant="outline"
                icon="arrowLeft"
                block
                disabled={inst.locked || slotIdx <= 0}
                onClick={() => void reorderInRow(id, -1)}
              >
                {t('props.moveEarlier')}
              </Button>
              <Button
                size="sm"
                variant="outline"
                icon="arrowRight"
                block
                disabled={inst.locked || slotIdx >= sameSlot.length - 1}
                onClick={() => void reorderInRow(id, 1)}
              >
                {t('props.moveLater')}
              </Button>
            </div>
          </div>
        ) : null}
        {repairSuggestion && !inst.locked ? (
          <div style={{ marginBottom: 10 }}>
            <Button size="sm" variant="outline" icon="sparkle" block onClick={() => void relocateToBest(id)}>
              {t('place.moveToBest')}
            </Button>
          </div>
        ) : null}
        </>
        )}
        {expert ? (
          <div className="kv" style={{ marginTop: 8 }}>
            <dt>x</dt><dd>{fmtMm(placed.rect.x, unit)}</dd>
            <dt>y</dt><dd>{fmtMm(placed.rect.y, unit)}</dd>
            <dt>{t('f.breite')} × {t('f.hoehe')}</dt><dd>{fmtMm(placed.rect.w, unit)} × {fmtMm(placed.rect.h, unit)}</dd>
            <dt>{t('canvas.rotate')}</dt><dd>{placed.rotation}°</dd>
            {placed.exterior ? (
              <>
                <dt>{t('anchor.section')}</dt>
                <dd>{placed.anchorId ?? '—'}</dd>
              </>
            ) : (
              <>
                <dt>Pos</dt>
                <dd>{idx + 1} / {c.modules.filter((m) => !m.exterior && m.rowId === placed.rowId).length}</dd>
              </>
            )}
          </div>
        ) : null}

        {/* Material: was dieses Modul an Schnittteilen bringt (Lesetext). */}
        <div className="props-group-label">{t('props.material')}</div>
        <PiecesForModule moduleId={id} />

        {/* Industriestandard-Nähdaten (DIN ISO 4915 / ISO 4916) */}
        {(() => {
          const spec = industrialSpec(inst.typeId as ModuleTypeId);
          const ea = placed.edgeAllowances;
          const stitchRange = `${spec.stitchLengthMm[0].toFixed(1).replace('.', ',')}–${spec.stitchLengthMm[1].toFixed(1).replace('.', ',')} mm`;
          return (
            <div style={{ marginTop: 'var(--s2)' }}>
              <Collapsible title={t('ind.sectionTitle')} defaultOpen={true}>
                <div className="ind-card">
                  <div className="ind-badges">
                    <span className="ind-badge">{spec.isoStitch}</span>
                    <span className="ind-badge">{spec.isoSeam}</span>
                  </div>
                  <div className="kv ind-kv">
                    <dt>{t('props.allowances')}</dt>
                    <dd>{`${ea.top} / ${ea.right} / ${ea.bottom} / ${ea.left} mm`}</dd>
                    <dt>{t('ind.stitchLen')}</dt>
                    <dd>{stitchRange}</dd>
                    <dt>{t('ind.topstitch')}</dt>
                    <dd>{`${spec.topstitchMm} mm`}</dd>
                    <dt>{t('ind.reinforcement')}</dt>
                    <dd>{t(spec.reinforcementKey)}</dd>
                    <dt>{t('ind.thread')}</dt>
                    <dd>{t(spec.threadKey)}</dd>
                    <dt>{t('ind.needleFoot')}</dt>
                    <dd>{t(spec.needleFootKey)}</dd>
                    <dt>{t('ind.edgeFinish')}</dt>
                    <dd>{t(spec.edgeFinishKey)}</dd>
                  </div>
                  <p className="ind-method"><strong>{t('ind.method')}:</strong> {t(spec.methodKey)}</p>
                  <p className="ind-qc"><strong>{t('ind.qc')}:</strong> {t(spec.qcKey)}</p>
                </div>
              </Collapsible>
            </div>
          );
        })()}

        {/* Aktionen: immer erreichbar für alle 16 Module */}
        <div className="props-group-label">{t('props.actions')}</div>
        <div style={{ display: 'flex', gap: 6, marginBottom: 10 }}>
          <Button
            variant="outline"
            size="sm"
            block
            icon={inst.locked ? 'unlock' : 'lock'}
            onClick={() => setPar((p) => ({ ...p, modules: p.modules.map((m) => (m.id === id ? { ...m, locked: !m.locked } : m)) }))}
          >
            {inst.locked ? t('canvas.unlock') : t('canvas.lock')}
          </Button>
          <Button
            variant="outline"
            size="sm"
            block
            icon="reset"
            disabled={inst.locked}
            onClick={() => {
              setPar((p) => ({
                ...p,
                modules: p.modules.map((m) => (m.id === id ? { ...m, params: { ...def.defaults }, rotation: 0 } : m)),
              }));
              select([id]);
            }}
          >
            {t('props.reset')}
          </Button>
        </div>

        {/* Fortgeschrittene Werte — eingeklappt, bis sie gebraucht werden. */}
        {advancedFields.length > 0 ? (
          <Collapsible title={t('props.advanced')} defaultOpen={false}>
            <p className="hint" style={{ marginTop: 0 }}>{t('props.advancedHint')}</p>
            {advancedFields.map(renderField)}
            {inst.typeId === 'M06' ? (
              <div className="formula">{'breite = paare × (stärke + 2 × 2 mm Nahtluft) + 2 × 5 mm\nhoehe  = nadellaenge + zugabe'}</div>
            ) : null}
          </Collapsible>
        ) : null}
      </div>
    </>
  );
}

function InlineFinding({ finding }: { finding: Finding }): JSX.Element {
  const applyFix = useStore((s) => s.applyFindingFix);
  const detailKey = `rule.${finding.ruleId}.detail`;
  const titleKey = `rule.${finding.ruleId}.title`;
  return (
    <div className="finding" style={{ border: '1px solid var(--line)', borderRadius: 6, background: finding.severity === 'error' ? 'var(--error-soft)' : 'var(--warn-soft)' }}>
      <span className={`dot ${finding.severity}`} />
      <div>
        <div className="finding-title">{t(titleKey)}</div>
        <div className="finding-detail">{t(detailKey, finding.values)}</div>
        {finding.fix ? (
          <div className="finding-actions">
            <Button size="sm" variant="outline" onClick={() => applyFix(finding)}>{fixLabel(finding)}</Button>
            <span className="finding-rule">{finding.ruleId}</span>
          </div>
        ) : null}
      </div>
    </div>
  );
}

export function fixLabel(finding: Finding): string {
  const fix = finding.fix;
  if (!fix) return t('fix.repair');
  switch (fix.kind) {
    case 'widenBase':
    case 'growHeight':
    case 'setFabricWidth':
    case 'setCornerRadius':
    case 'setSpineWidth':
      return t(`fix.${fix.kind}`, { toMm: Math.round(fix.toMm) });
    case 'setRotation':
      return t('fix.setRotation', { rotation: fix.rotation });
    case 'relocateModule':
      return t('fix.relocateModule');
    case 'moveModuleFree':
      return t('fix.moveModuleFree', { xMm: Math.round(fix.xMm), yMm: Math.round(fix.yMm) });
    case 'setParam': {
      const key = paramLabelKey(fix.key);
      const label = t(key);
      return t('fix.setParam', { key: label === key ? t('fix.parameter') : label, value: String(fix.value) });
    }
    case 'removeModule':
      return t('fix.removeModule');
    case 'addModule':
      return t('fix.addModule');
    case 'setAnchor':
      return t('fix.setAnchor');
    case 'setBaseDim':
      return t('fix.setBaseDim', { toMm: Math.round(fix.toMm) });
    case 'setBaseForm':
      return t('fix.setBaseForm');
    default:
      return t('fix.repair');
  }
}

function paramLabelKey(key: string): string {
  return `f.${key}`;
}

function PiecesForModule({ moduleId }: { moduleId: string }): JSX.Element {
  const pieces = useStore((s) => s.construction.pieces);
  const unit = useStore((s) => s.project.settings.unit);
  const mine = pieces.filter((p) => p.sourceModuleId === moduleId);
  if (mine.length === 0) return <p className="hint">Kein eigenes Zuschnittteil (nur Längenmaterial).</p>;
  return (
    <div className="kv">
      {mine.map((p) => (
        <Fragment key={p.id}>
          <dt>{t(p.nameKey)}</dt>
          <dd>{p.kind === 'length' ? fmtMm(p.w, unit) : `${fmtMm(p.w, unit)} × ${fmtMm(p.h, unit)}`} · {p.count}×</dd>
        </Fragment>
      ))}
    </div>
  );
}

/** Zeilenname mit lokalem Entwurf: erlaubt Leerzeichen & Löschen, schreibt 1 Undo-Schritt bei Blur/Enter. */
function RowNameInput({
  value,
  ariaLabel,
  onCommit,
}: {
  readonly value: string;
  readonly ariaLabel: string;
  readonly onCommit: (name: string) => void;
}): JSX.Element {
  const [draft, setDraft] = useState(value);
  useEffect(() => {
    setDraft(value);
  }, [value]);

  const commit = (): void => {
    const clean = draft.trim().slice(0, 60);
    if (!clean) {
      setDraft(value);
      return;
    }
    if (clean !== value) onCommit(clean);
    else setDraft(clean);
  };

  return (
    <input
      className="row-mgr-name"
      type="text"
      value={draft}
      aria-label={ariaLabel}
      onChange={(e) => setDraft(e.target.value)}
      onBlur={commit}
      onKeyDown={(e) => {
        if (e.key === 'Enter') (e.target as HTMLInputElement).blur();
        if (e.key === 'Escape') {
          setDraft(value);
          (e.target as HTMLInputElement).blur();
        }
      }}
    />
  );
}

function RowStructureManager(): JSX.Element {
  const project = useStore((s) => s.project);
  const c = useStore((s) => s.construction);
  const addRowAction = useStore((s) => s.addRowAction);
  const removeRowAction = useStore((s) => s.removeRowAction);
  const renameRowAction = useStore((s) => s.renameRowAction);
  const moveRowOrder = useStore((s) => s.moveRowOrder);
  const select = useStore((s) => s.select);
  const toggleSelect = useStore((s) => s.toggleSelect);
  const setHovered = useStore((s) => s.setHovered);
  const unit = project.settings.unit;

  return (
    <div style={{ borderTop: '1px solid var(--line)', marginTop: 'var(--s3)', paddingTop: 'var(--s2)' }}>
      <Collapsible title={`${t('props.rows')} (${project.rows.length})`} defaultOpen={true}>
        <div className="row-mgr-list">
          {project.rows.map((row, rowIdx) => {
            const mods = project.modules.filter((m) => m.rowId === row.id && !moduleDef(m.typeId as ModuleTypeId).exterior);
            const hasLocked = mods.some((m) => m.locked);
            return (
              <div key={row.id} className="row-mgr-card">
                <div className="row-mgr-head">
                  <RowNameInput
                    value={row.name}
                    ariaLabel={`${t('canvas.row')} ${rowIdx + 1}`}
                    onCommit={(name) => renameRowAction(row.id, name)}
                  />
                  <Button
                    size="sm"
                    icon="arrowUp"
                    disabled={rowIdx === 0}
                    onClick={() => moveRowOrder(row.id, -1)}
                    title={t('props.rowMoveUp')}
                    ariaLabel={t('props.rowMoveUp')}
                  />
                  <Button
                    size="sm"
                    icon="arrowDown"
                    disabled={rowIdx >= project.rows.length - 1}
                    onClick={() => moveRowOrder(row.id, 1)}
                    title={t('props.rowMoveDown')}
                    ariaLabel={t('props.rowMoveDown')}
                  />
                  <Button
                    size="sm"
                    icon="trash"
                    variant="danger"
                    disabled={project.rows.length <= 1 || hasLocked}
                    onClick={() => removeRowAction(row.id)}
                    title={hasLocked ? t('place.lockedBlocked') : t('props.rowDelete')}
                    ariaLabel={hasLocked ? t('place.lockedBlocked') : t('props.rowDelete')}
                  />
                </div>
                {mods.length === 0 ? (
                  <div className="row-mgr-empty">{t('props.rowEmpty')}</div>
                ) : (
                  <div className="row-mgr-mods">
                    {mods.map((m) => {
                      const def = moduleDef(m.typeId as ModuleTypeId);
                      const placed = c.modules.find((pm) => pm.instanceId === m.id);
                      const hasErr = c.findings.some((f) => f.severity === 'error' && f.subject.kind === 'module' && f.subject.id === m.id);
                      const hasWarn = !hasErr && c.findings.some((f) => f.severity === 'warn' && f.subject.kind === 'module' && f.subject.id === m.id);
                      return (
                        <button
                          key={m.id}
                          type="button"
                          className={`layer-row ${hasErr ? 'has-error' : hasWarn ? 'has-warn' : ''}`}
                          onClick={(e) => (e.shiftKey ? toggleSelect(m.id) : select([m.id]))}
                          onMouseEnter={() => setHovered(m.id)}
                          onMouseLeave={() => setHovered(null)}
                        >
                          <ModuleIcon icon={def.icon} size={13} />
                          <span className="layer-row-name">{t(def.nameKey)}</span>
                          <span className={`layer-side-tag ${m.side}`}>{m.side === 'left' ? 'L' : 'R'}</span>
                          {placed ? (
                            <span className="layer-dim">{fmtMm(placed.rect.w, unit)}×{fmtMm(placed.rect.h, unit)}</span>
                          ) : null}
                          {m.locked ? <Icon name="lock" size={11} /> : null}
                          {hasErr ? <span className="dot error" /> : hasWarn ? <span className="dot warn" /> : null}
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })}
        </div>
        <div style={{ marginTop: 8 }}>
          <Button
            size="sm"
            variant="outline"
            icon="plus"
            block
            disabled={project.rows.length >= LIMITS.maxRows}
            onClick={addRowAction}
          >
            {t('props.rowAdd')}
          </Button>
        </div>
      </Collapsible>
    </div>
  );
}

function ExteriorAnchorControls({
  id,
  typeId,
  anchorId,
  locked,
}: {
  readonly id: string;
  readonly typeId: ModuleTypeId;
  readonly anchorId?: string;
  readonly locked: boolean;
}): JSX.Element {
  const project = useStore((s) => s.project);
  const snapToAnchor = useStore((s) => s.snapToAnchor);
  const snapToolActive = useStore((s) => s.session.snapToolActive);
  const toggleSnapTool = useStore((s) => s.toggleSnapTool);
  const compat = useMemo(() => compatibleAnchorsForModule(project, typeId), [project, typeId]);
  // #117: Nur tatsächlich anwendbare Anker anbieten. Vorher fiel die Liste auf
  // ALLE Anker der Grundform zurück, sobald kein einziger kompatibel war — im
  // strict placement war dann jede angebotene Option vorhersehbar ungültig
  // (Auswahl sprang zurück, erst der Toast erklärte den Konflikt). Gibt es
  // keinen kompatiblen Anker, erklärt die Oberfläche die fehlende
  // Konstruktionsvoraussetzung, statt eine Sackgasse anzubieten.
  const list = compat;
  const currentId = anchorId ?? list[0]?.id ?? '';

  return (
    <div className="anchor-panel" data-testid="exterior-anchor-controls">
      <p className="hint" style={{ marginTop: 0, marginBottom: 8 }}>{t('anchor.hint')}</p>
      {list.length === 0 ? (
        <p className="hint anchor-none" role="status">{t('anchor.noneCompatible', { typ: t(moduleDef(typeId).nameKey) })}</p>
      ) : null}
      {list.length > 0 ? (
        <SelectField
          label={t('anchor.section')}
          value={currentId}
          disabled={locked}
          options={list.map((a) => ({ value: a.id, label: t(a.labelKey) }))}
          onChange={(nextAid) => {
            snapToAnchor(id, nextAid);
          }}
        />
      ) : null}
      <div style={{ marginTop: 6, marginBottom: 8 }}>
        <Button
          size="sm"
          variant="outline"
          icon="snap"
          block
          active={snapToolActive}
          onClick={() => toggleSnapTool()}
        >
          {t('anchor.snapTool')}
        </Button>
      </div>
    </div>
  );
}

export function BaseFormFields({ showPresets = true }: { readonly showPresets?: boolean }): JSX.Element {
  const project = useStore((s) => s.project);
  const setPar = useStore((s) => s.setPar);
  const setBaseForm = useStore((s) => s.setBaseForm);
  const c = useStore((s) => s.construction);
  const setBaseDim = useStore((s) => s.setBaseDim);
  const addPanel = useStore((s) => s.addPanel);
  const removePanel = useStore((s) => s.removePanel);
  const resizePanel = useStore((s) => s.resizePanel);
  const setBaseOption = useStore((s) => s.setBaseOption);
  const autoFitSpine = useStore((s) => s.autoFitSpine);
  const unit = project.settings.unit;

  const norm = useMemo(() => normalizeBase(project.base), [project.base]);
  // Panelbasiert sind widthMm (Σ) und heightMm (max) ABGELEITET — Eingabe
  // gesperrt, Anzeige mit „berechnet“-Badge (Regression B).
  const panelBased = project.base.panels !== undefined && project.base.panels.length > 0;
  // Die Flächen-Sektion gehört nur zu Formen mit linearer Flächen-Kette; ein
  // vorhandener Flächenbestand bleibt verwaltbar (Altprojekte).
  const panelCapable = formSupportsPanels(norm.form) || panelBased;
  const fDef = useMemo(() => formDef(norm.form), [norm.form]);
  const d = useMemo(() => designView(norm), [norm]);
  const closed = { w: d.closedW, h: d.closedH, d: d.closedD };
  const bulk = useMemo(
    () => computeSpineBulk(project.modules, project.base.hasLining),
    [project.modules, project.base.hasLining],
  );
  const spineSpec = fDef.dims.find((x) => x.key === 'spineWidthMm' && !x.derived);
  const needSpine = spineSpec ? Math.max(spineSpec.min, Math.min(spineSpec.max, bulk.requiredSpineMm)) : bulk.requiredSpineMm;

  return (
    <>
      <SelectField
        label={t('form.section')}
        value={norm.form}
        help={t(editableForms(norm.form).find(f => f.id === norm.form)!.descKey)}
        options={editableForms(norm.form).map((f) => ({ value: f.id, label: t(f.nameKey) }))}
        onChange={(v) => setBaseForm(v as BaseFormId)}
      />
      <div className="form-closed-readout" data-testid="closed-size-readout">
        <span className="form-closed-label">{t('form.closedSize')}</span>
        <strong>
          {closed.d > 0
            ? t('form.closedSizeValue', { w: Math.round(closed.w), h: Math.round(closed.h), d: Math.round(closed.d) })
            : t('form.closedSizeFlat', { w: Math.round(closed.w), h: Math.round(closed.h) })}
        </strong>
      </div>

      {showPresets && norm.form === 'book' && !panelBased ? (
        <div className="field" style={{ marginTop: 8 }}>
          <span className="field-label">{t('props.presets')}</span>
          <div className="preset-grid">
            {BASE_PRESETS.map((pr) => {
              const active = project.base.widthMm === pr.w && project.base.heightMm === pr.h;
              return (
                <button
                  key={pr.id}
                  type="button"
                  className={`preset-chip ${active ? 'active' : ''}`}
                  aria-pressed={active}
                  onClick={() => setPar((p) => ({ ...p, base: { ...p.base, widthMm: mm(pr.w), heightMm: mm(pr.h) } }))}
                >
                  <span>{t(pr.labelKey)}</span>
                  <span className="preset-dim">{fmtMm(pr.w, unit)} × {fmtMm(pr.h, unit)}</span>
                </button>
              );
            })}
          </div>
        </div>
      ) : null}

      {fDef.dims.map((dim) => {
        const panelDerived = panelBased && (dim.key === 'widthMm' || dim.key === 'heightMm');
        const val =
          dim.key === 'widthMm' && dim.derived
            ? d.faceW
            : (norm[dim.key] ?? dim.min);
        return (
          <Fragment key={dim.key}>
            <NumberField
              label={t(dim.labelKey)}
              value={Math.round(val)}
              min={dim.min}
              max={dim.max}
              step={dim.step}
              unit="mm"
              displayUnit={unit}
              derived={Boolean(dim.derived) || panelDerived}
              help={dim.helpKey ? t(dim.helpKey) : undefined}
              slider={!dim.derived && !panelDerived && dim.max - dim.min >= 80}
              onChange={panelDerived ? undefined : (v) => setBaseDim(dim.key, v)}
            />
            {dim.key === 'spineWidthMm' && !dim.derived && project.modules.length > 0 && norm.form === 'book' ? (
              <div style={{ marginTop: -4, marginBottom: 10 }}>
                <Button
                  size="sm"
                  variant="outline"
                  icon="sparkle"
                  block
                  disabled={Math.round(project.base.spineWidthMm) === needSpine}
                  onClick={autoFitSpine}
                  title={t('props.spineAutoHint', { mm: needSpine })}
                >
                  {t('props.spineAuto')} ({fmtMm(needSpine, unit)})
                </Button>
              </div>
            ) : null}
          </Fragment>
        );
      })}

      {/* Flächen-Konstruktion: nur bei Formen mit linearer Flächen-Kette
          (`formSupportsPanels`). Bestandsprojekte, die bereits Flächen tragen,
          behalten die Sektion, damit sich die Flächen weiter verwalten lassen. */}
      {panelCapable ? (
        <div className="panel-snap-section" style={{ marginTop: 10, paddingTop: 10, borderTop: '1px solid var(--border)' }}>
          <div style={{ fontSize: 12, fontWeight: 600, marginBottom: 6 }}>
            {c.panelLayout.mode === 'roll'
              ? t('panels.mode.roll')
              : t('panels.mode.fold', { count: c.panelLayout.panels.length })}
          </div>
          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
            <Button
              size="sm"
              variant="outline"
              icon="plus"
              disabled={c.panelLayout.panels.length >= PANEL_LIMITS.maxPanels}
              onClick={() => addPanel('left')}
            >
              {t('panels.addLeft')}
            </Button>
            <Button
              size="sm"
              variant="outline"
              icon="plus"
              disabled={c.panelLayout.panels.length >= PANEL_LIMITS.maxPanels}
              onClick={() => addPanel('right')}
            >
              {t('panels.addRight')}
            </Button>
          </div>

          {/* Einzelflächen individuell konfigurieren (Regression C/E): die
              Gesamtmaße widthMm/heightMm sind ABGELEITET — konfiguriert wird
              je Fläche; unzulässige Werte werden von resizePanel geklemmt. */}
          {panelBased ? (
            <div style={{ marginTop: 8, display: 'grid', gap: 8 }}>
              {c.panelLayout.panels.map((pan) => (
                <div key={pan.id} style={{ display: 'flex', gap: 6, alignItems: 'flex-end' }}>
                  <span style={{ flex: 1, fontSize: 12, fontWeight: 600, paddingBottom: 6 }}>{pan.name}</span>
                  <div style={{ width: 104 }}>
                    <NumberField
                      label={t('panels.width')}
                      value={Math.round(pan.widthMm)}
                      min={PANEL_LIMITS.minWidthMm}
                      max={PANEL_LIMITS.maxWidthMm}
                      step={5}
                      unit="mm"
                      displayUnit={unit}
                      onChange={(v) => resizePanel(pan.id, v, pan.heightMm)}
                    />
                  </div>
                  <div style={{ width: 104 }}>
                    <NumberField
                      label={t('panels.height')}
                      value={Math.round(pan.heightMm)}
                      min={PANEL_LIMITS.minHeightMm}
                      max={PANEL_LIMITS.maxHeightMm}
                      step={5}
                      unit="mm"
                      displayUnit={unit}
                      onChange={(v) => resizePanel(pan.id, pan.widthMm, v)}
                    />
                  </div>
                  {/* Jede Fläche ist einzeln entfernbar (auch eine mittlere) —
                      belegte Flächen melden das ehrlich per Toast. */}
                  <Button
                    size="sm"
                    variant="ghost"
                    icon="trash"
                    disabled={c.panelLayout.panels.length <= 1}
                    title={t('panels.remove')}
                    ariaLabel={t('panels.removeOne', { name: pan.name })}
                    onClick={() => removePanel(pan.id)}
                  />
                </div>
              ))}
              <p className="hint" style={{ margin: 0 }}>{t('panels.sizeHint')}</p>
              <p className="hint" style={{ margin: 0 }}>{t('panels.minHint')}</p>
            </div>
          ) : null}
        </div>
      ) : null}

      {fDef.options.map((opt) => {
        const curVal = norm.options?.[opt.key] ?? opt.default;
        if (opt.kind === 'bool') {
          return (
            <Switch
              key={opt.key}
              label={t(opt.labelKey)}
              checked={curVal === true}
              onChange={(v) => setBaseOption(opt.key, v)}
            />
          );
        }
        if (opt.kind === 'enum') {
          return (
            <Segmented
              key={opt.key}
              label={t(opt.labelKey)}
              value={String(curVal)}
              options={(opt.options ?? []).map((ch) => ({ value: ch.value, label: t(ch.labelKey) }))}
              onChange={(v) => setBaseOption(opt.key, v)}
            />
          );
        }
        return (
          <NumberField
            key={opt.key}
            label={t(opt.labelKey)}
            value={typeof curVal === 'number' ? curVal : Number(opt.default)}
            min={opt.min ?? 0}
            max={opt.max ?? 10}
            step={opt.step ?? 1}
            help={opt.helpKey ? t(opt.helpKey) : undefined}
            onChange={(v) => setBaseOption(opt.key, v)}
          />
        );
      })}

      <Switch label={t('proj.lining')} checked={project.base.hasLining} onChange={(v) => setPar((p) => ({ ...p, base: { ...p.base, hasLining: v } }))} />
    </>
  );
}

function BaseProperties(): JSX.Element {
  const project = useStore((s) => s.project);
  const fabricTheme = useStore((s) => s.session.fabricTheme);
  const setFabricTheme = useStore((s) => s.setFabricTheme);
  const setPar = useStore((s) => s.setPar);
  const swapSides = useStore((s) => s.swapSides);
  const unit = project.settings.unit;

  return (
    <div style={{ borderTop: '1px solid var(--line)', marginTop: 'var(--s2)', paddingTop: 'var(--s2)' }}>
      <Collapsible title={t('props.base')}>
        <BaseFormFields showPresets={true} />

        {project.modules.length > 0 ? (
          <div style={{ marginTop: 8 }}>
            <Button size="sm" variant="outline" icon="swap" block onClick={swapSides}>
              {t('props.swapSides')}
            </Button>
          </div>
        ) : null}

        <div className="field" style={{ marginTop: 12 }}>
          <span className="field-label">{t('props.fabricTheme')}</span>
          <div className="theme-swatches" role="radiogroup" aria-label={t('props.fabricTheme')}>
            {FABRIC_THEMES.map((th) => (
              <button
                key={th.id}
                type="button"
                role="radio"
                aria-checked={fabricTheme === th.id}
                className={`theme-swatch ${fabricTheme === th.id ? 'active' : ''}`}
                style={{ '--swatch': th.swatch } as CSSProperties}
                title={t(th.labelKey)}
                aria-label={t(th.labelKey)}
                onClick={() => setFabricTheme(th.id)}
              />
            ))}
          </div>
        </div>
      </Collapsible>
      <Collapsible title={t('props.settings')} defaultOpen={false}>
        <Segmented
          label={t('props.unit')}
          value={project.settings.unit}
          options={[
            { value: 'mm', label: t('props.unitMm') },
            { value: 'cm', label: t('props.unitCm') },
          ]}
          onChange={(v) => setPar((p) => ({ ...p, settings: { ...p.settings, unit: v === 'cm' ? 'cm' : 'mm' } }))}
        />
        <NumberField label={t('proj.seam')} value={project.settings.seamAllowanceMm} min={4} max={20} step={1} unit="mm" displayUnit={unit} onChange={(v) => setPar((p) => ({ ...p, settings: { ...p.settings, seamAllowanceMm: v } }))} />
        <NumberField label={t('proj.fabric')} value={project.settings.fabricWidthMm} min={LIMITS.fabricWidthMm.min} max={LIMITS.fabricWidthMm.max} step={10} unit="mm" displayUnit={unit} onChange={(v) => setPar((p) => ({ ...p, settings: { ...p.settings, fabricWidthMm: v } }))} />
      </Collapsible>
    </div>
  );
}

export function selectionBBox(p: { modules: { instanceId: string; rect: { x: number; y: number; w: number; h: number } }[]; }, sel: readonly string[]) {
  const rects = p.modules.filter((m) => sel.includes(m.instanceId)).map((m) => ({ x: mm(m.rect.x), y: mm(m.rect.y), w: mm(m.rect.w), h: mm(m.rect.h) }));
  // bbox wird hier nicht mehr gebraucht (die Canvas berechnet ihre eigene), aber
  // die Signatur bleibt, um bestehende Importe nicht zu brechen.
  return rects.length ? rects : null;
}

export { Icon };
