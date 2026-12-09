/** Individuelle Mappe: die Eingaben werden als echte Projektwerte übernommen. */
import { useId, useMemo, useRef, useState } from 'react';
import { defaultDimsFor, designView, normalizeBase } from '../core/forms';
import { mm } from '../core/geometry';
import { LIMITS, PRACTICE } from '../core/practice';
import type { NewProjectPreset } from '../state/store';
import { t } from '../i18n/de';
import { Button, NumberField, Segmented, Switch } from './parts/primitives';
import { useFocusTrap } from './parts/focusTrap';

const DEFAULTS = defaultDimsFor('book');

export function CustomFolderDialog({
  onClose,
  onCreate,
}: {
  readonly onClose: () => void;
  readonly onCreate: (preset: NewProjectPreset) => void;
}): JSX.Element {
  const overlayRef = useRef<HTMLDivElement>(null);
  const titleId = useId();
  const descriptionId = useId();
  useFocusTrap(overlayRef, { onEscape: onClose });

  const [name, setName] = useState(t('custom.defaultName'));
  const [widthMm, setWidthMm] = useState(DEFAULTS.widthMm);
  const [heightMm, setHeightMm] = useState(DEFAULTS.heightMm);
  const [spineWidthMm, setSpineWidthMm] = useState(DEFAULTS.spineWidthMm);
  const [cornerRadiusMm, setCornerRadiusMm] = useState(DEFAULTS.cornerRadiusMm);
  const [hasLining, setHasLining] = useState(DEFAULTS.hasLining);
  const [seamAllowanceMm, setSeamAllowanceMm] = useState<number>(PRACTICE.seamAllowanceMm);
  const [fabricWidthMm, setFabricWidthMm] = useState(1400);
  const [pieceGapMm, setPieceGapMm] = useState<number>(PRACTICE.pieceGapMm);

  const preview = useMemo(() => {
    const base = normalizeBase({
      form: 'book',
      widthMm: mm(widthMm),
      heightMm: mm(heightMm),
      spineWidthMm: mm(spineWidthMm),
      cornerRadiusMm: mm(cornerRadiusMm),
      hasLining,
    });
    return designView(base);
  }, [widthMm, heightMm, spineWidthMm, cornerRadiusMm, hasLining]);

  const submit = (): void => {
    onCreate({
      name: name.trim() || t('custom.defaultName'),
      form: 'book',
      widthMm,
      heightMm,
      spineWidthMm,
      cornerRadiusMm,
      hasLining,
      seamAllowanceMm,
      fabricWidthMm,
      pieceGapMm,
    });
  };

  return (
    <div
      className="start-overlay custom-folder-overlay"
      role="dialog"
      aria-modal="true"
      aria-labelledby={titleId}
      aria-describedby={descriptionId}
      ref={overlayRef}
      tabIndex={-1}
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <form
        className="start-card custom-folder-card"
        onSubmit={(event) => {
          event.preventDefault();
          submit();
        }}
      >
        <p className="start-eyebrow">{t('custom.eyebrow')}</p>
        <h2 className="start-title" id={titleId}>{t('custom.title')}</h2>
        <p className="start-sub" id={descriptionId}>{t('custom.subtitle')}</p>

        <div className="custom-folder-fields">
          <div className="custom-folder-field custom-folder-field-wide">
            <label className="field-label" htmlFor="custom-folder-name">{t('proj.name')}</label>
            <input
              id="custom-folder-name"
              className="custom-folder-name"
              value={name}
              maxLength={80}
              required
              onChange={(event) => setName(event.target.value)}
            />
          </div>

          <NumberField
            label={t('custom.width')}
            value={widthMm}
            min={LIMITS.baseWidthMm.min}
            max={LIMITS.baseWidthMm.max}
            step={5}
            unit="mm"
            onChange={setWidthMm}
          />
          <NumberField
            label={t('custom.height')}
            value={heightMm}
            min={LIMITS.baseHeightMm.min}
            max={LIMITS.baseHeightMm.max}
            step={5}
            unit="mm"
            onChange={setHeightMm}
          />

          <div className="custom-folder-field custom-folder-field-wide">
            <Segmented
              label={t('custom.fold')}
              value={spineWidthMm > 0 ? 'with-fold' : 'without-fold'}
              options={[
                { value: 'with-fold', label: t('custom.withFold') },
                { value: 'without-fold', label: t('custom.withoutFold') },
              ]}
              onChange={(value) => setSpineWidthMm(value === 'with-fold' ? Math.max(2, DEFAULTS.spineWidthMm) : 0)}
            />
            {spineWidthMm > 0 ? (
              <NumberField
                label={t('custom.foldWidth')}
                value={spineWidthMm}
                min={2}
                max={90}
                step={2}
                unit="mm"
                help={t('custom.foldHint')}
                onChange={setSpineWidthMm}
              />
            ) : null}
          </div>

          <NumberField
            label={t('custom.cornerRadius')}
            value={cornerRadiusMm}
            min={LIMITS.cornerRadiusMm.min}
            max={LIMITS.cornerRadiusMm.max}
            step={2}
            unit="mm"
            onChange={setCornerRadiusMm}
          />
          <div className="custom-folder-switches">
            <Switch label={t('custom.lining')} checked={hasLining} onChange={setHasLining} />
          </div>

          <NumberField
            label={t('custom.seamAllowance')}
            value={seamAllowanceMm}
            min={LIMITS.seamAllowanceMm.min}
            max={LIMITS.seamAllowanceMm.max}
            unit="mm"
            onChange={setSeamAllowanceMm}
          />
          <NumberField
            label={t('custom.fabricWidth')}
            value={fabricWidthMm}
            min={LIMITS.fabricWidthMm.min}
            max={LIMITS.fabricWidthMm.max}
            step={10}
            unit="mm"
            onChange={setFabricWidthMm}
          />
          <NumberField
            label={t('custom.pieceGap')}
            value={pieceGapMm}
            min={LIMITS.pieceGapMm.min}
            max={LIMITS.pieceGapMm.max}
            unit="mm"
            onChange={setPieceGapMm}
          />
        </div>

        <p className="custom-folder-preview" role="status">
          {t('custom.preview', { w: preview.bookW, h: preview.bookH })}
        </p>
        <div className="custom-folder-actions">
          <Button variant="accent" icon="arrowRight" type="submit">{t('custom.create')}</Button>
          <Button variant="outline" onClick={onClose}>{t('custom.cancel')}</Button>
        </div>
      </form>
    </div>
  );
}
