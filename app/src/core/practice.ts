/**
 * Praxiskonstanten — alle Werte, die auf Annahmen beruhen und in der Testnähung
 * kalibriert werden müssen. Siehe docs/engineering/construction-rules.md §7.
 */

export const PRACTICE = {
  version: '1.5.0',
  /** Standard-Nahtzugabe beim Anlegen eines Projekts (danach: ProjectSettings). */
  seamAllowanceMm: 10,
  /**
   * Physischer Sicherheitsabstand zwischen zwei Schnittteilkonturen auf dem Stoff (mm).
   * Gilt ZUSÄTZLICH zur bereits im Schnittteil enthaltenen Nahtzugabe (Freiraum für
   * Schere/Rollschneider und Markierungen). Standardwert 10 mm, im Projekt konfigurierbar.
   */
  pieceGapMm: 10,
  /**
   * Nutzbreiten-Faktor der Stoffbahn (0.98 = 2 % Webkantenabzug gesamt, je 1 % pro Kante).
   * Bei 110 / 140 / 150 cm ergeben sich 1078 / 1372 / 1470 mm echte Nutzbreite.
   */
  usableFabricRatio: 0.98,
  /**
   * Kauf-/Einlauf-/Anschnittreserve in % auf die aus dem 2D-Nesting resultierende
   * Netto-Stoffhöhe. Wird exakt einmal aufgeschlagen und strikt vom physischen
   * Sicherheitsabstand (pieceGapMm) sowie vom geometrischen Layout-Restanteil getrennt.
   */
  fabricWastePct: 22,
  /** Randabstand des Kanals zur Panelkante (Kanalnutzung). */
  edgeMarginMm: 10,
  /** Nahtluft je Nadel und Seite (M06). [H] — Testnähung. */
  needleClearanceMm: 2,
  /** Randnaht je Seite eines Nadelkanals (M06). [H] — Testnähung. */
  channelEdgeSeamMm: 5,
  /** Straffheit der Elastikschlaufen (M04). [H] — Testnähung. */
  elasticGripMm: 6,
  /** Mindest-Teilbreite eines Fachs (M02). */
  minSectionMm: 15,
  /** Mindestbreite, ab der ein Teil wendbar ist. */
  minTurnMm: 15,
  /** Stichlänge für die Garnverbrauchsschätzung. */
  stitchLengthMm: 3,
  /** Garnverbrauch ≈ Nahtlänge × Faktor. [H] */
  threadDensityFactor: 3.4,
  /** Einzugsreserve je Bandende (M04). */
  elasticTailMm: 10,
  /** Typische Breite von Einlage (H250) und Vlies — Meterware vs. Zuschnitte. [H] */
  interfacingWidthMm: 900,
  /** Typische Rollenbreite von Klarsicht-Vinylfolie (M17, Auswahl `vinyl`). [H] */
  vinylWidthMm: 1370,
  /**
   * Typische Rollenbreite von Fenster-Netzstoff (M17, Auswahl `netz`) — eigene
   * Materialart (`mesh`), getrennte Spezifikation, keine erfundene Folienstärke
   * oder Grammatur. Die Breite ist eine Kaufannahme [H], keine Materialeigenschaft.
   */
  meshWidthMm: 1370,
  /** Mindestlänge einer Reißverschlussöffnung. */
  minZipMm: 80,
  /** Nutzbare Mindest-Eingriffsöffnung nach Abzug von Endblenden + Schieberparkplatz. */
  minZipOpeningMm: 50,
  /** Endblende / Stoppzone pro Seite eines Reißverschlusses (mm). */
  zipEndTabMm: 12,
  /** Schieberparkplatz am Reißverschlussende (mm). */
  zipSliderParkingMm: 14,
  /** Maximale konstruktive Elastikband-Dehnung in % ohne Verzug des Trägerpanels. [H] */
  maxElasticStretchPct: 38,
  /** Mindest-Stegabstand (Riegelbreite) zwischen benachbarten Elastikschlaufen (mm). */
  minElasticBarTackMm: 4,
  /** Rand-/Befestigungszone je Seite beim Ringband mit Druckknopf (M09, Snap + Naht). */
  ringSnapEndZoneMm: 16,
  /** Rand-/Befestigungszone je Seite beim Ringband mit Bindeband (M09, Ankerlasche). */
  ringTieEndZoneMm: 14,
  /** Funktionale Obergrenze der frei überspannten Ringband-Länge (mm) gegen Durchhängen. */
  ringMaxFunctionalWidthMm: 220,
  /**
   * Bewegungsfreiheit + Fertigungstoleranz zwischen Bandquerschnitt und
   * Ringöffnung (M09). Ein Ring muss über das gepolsterte Band gleiten können;
   * ohne diese Reserve klemmen Ringe mit runden Innenseiten.
   */
  ringSlidingClearanceMm: 1.5,
  /**
   * Zuschlag je Seite für das reale Ringprofil über dem Innendurchmesser:
   * Ringschienen sind 1–2,5 mm stark, der Außendurchmesser ist nicht genormt
   * (ISO 8653 normt nur den Innenumfang). 1,5 mm ist der vorsichtige Mittelwert
   * für Platzbedarf und Ringabstand — eine Konstruktionsannahme, keine Normgröße.
   */
  ringProfileAllowanceMm: 1.5,
  /** Luft zwischen zwei aufgefädelten Ringen, damit sie sich nicht scheuern. */
  ringSlotGapMm: 2,
  /** Mindestbreite des gepolsterten Bands, damit Nähte tragen und das Band flach liegt. */
  ringMinBandWidthMm: 10,
  /** Maximal sinnvolle Polsterdicke im Ringband (Volumenvlies). */
  ringMaxPaddingMm: 12,
  /** Dicke einer Stofflage (Außenstoff/Futter) für Querschnittsrechnungen. */
  fabricLayerMm: 0.5,
  /** Mindestabstand zwischen Druckknopfrand und Bandkante (Ausreißschutz). */
  snapEdgeMarginMm: 2,
  /** Real erhältliche Druckknopf-Kappen (KAM-Snaps, Außendurchmesser in mm). */
  snapCapMm: [9.5, 12] as const,
  /** Randzone je Seite beim abknöpfbaren Ohrringstreifen mit Druckknöpfen (M10). */
  earringSnapEndZoneMm: 11,
  /** Randzone je Seite beim fest aufgesteppten Ohrringstreifen (M10). */
  earringStitchedEndZoneMm: 8,
  /** Funktionale Obergrenze der Ohrringstreifen-Höhe für Stecker/Creolen (mm). */
  earringMaxFunctionalHeightMm: 56,
  /** Funktionale Obergrenze der Ohrringstreifen-Länge (mm) gegen Verzug. */
  earringMaxFunctionalWidthMm: 220,
  /** Mindestabstand zwischen benachbarten Ketten gegen Verwickeln (M11, mm). */
  minChainPitchMm: 18,
  /** Randzone je Seite beim Kettenhalter (M11, mm). */
  chainEndZoneMm: 12,
  /** Ergonomische Mindest-Bogenlänge eines Hand-Tragegriffs (M20, mm). */
  minCarryHandleArcMm: 150,
  /** Einnähzugabe je Griffende in der Panelnaht (M20, mm). */
  handleAnchorTabMm: 20,
  /** Mindest-Passformspiel rund um einen herausnehmbaren Einsatz (M21, mm). */
  minInsertClearanceMm: 6,
  /** Toleranz für die Maßhaltigkeit im Druck (± mm bei 50 mm). */
  printToleranceMm: 0.5,
  /** Gefaltete Grunddicke der Panel-Lagen (Außenstoff + Futter + Einlage, doppelt im Falz). [H] */
  panelFoldBulkMm: 4,
  /** Sicherheitsreserve vertikal im Panel bevor V-G-17 warnt. [H] */
  minVerticalReserveMm: 4,
  /** Mindestüberstand einer Knopflasche über Bund + Knopf. [H] */
  buttonTabMarginMm: 10,
  /** Faltbreite pro Fachblatt im Faltmäppchen (mm). [H] */
  foldLeafPleatMm: 12,
  /** Mindest-Einnähzugabe einer Außen-Verschlusslasche in der Kantennaht (mm). */
  closureAnchorSeamMm: 10,

  // ── Produktformen (Aufhängung, Rollen, Isolierung) ────────────────────────
  // Alle Werte sind Modellannahmen [H] und an einer Testnaht zu prüfen. Sie
  // stehen hier zentral, weil Vorschau, Material und Zuschnitt dieselbe Zahl
  // brauchen — eine Formel an zwei Stellen ist schon einmal auseinandergelaufen.
  /** Nutzbare Innenlichte einer Aufhängeschlaufe am Kulturbeutel (mm). */
  toiletryHangLoopMm: 90,
  /** Dasselbe für die Karabinerhaken-Variante (mm). */
  toiletryHookLoopMm: 55,
  /** Breite des Aufhänge-/Tragegurtbands (mm) — entspricht 25 mm Gurtband. */
  hangWebbingWidthMm: 25,
  /** Dicke einer gerollten Lage (Stoff + Vlies), für den Rollendurchmesser (mm). */
  rollLayerMm: 3,
  /** Breite des Bindebands einer Rolle (mm). */
  rollTieWidthMm: 20,
  /** Überstand des Bindebands über dem Rollumfang je Seite (mm, zwei Enden). */
  rollTieTailMm: 260,
  /**
   * Standardlängen handelsüblicher Reißverschlüsse (mm). Ein RV wird auf
   * Länge gekauft, nicht auf Länge genäht — die Form rundet die benötigte
   * Öffnung deshalb auf die nächste lieferbare Länge AUF. Quelle: übliche
   * Endlos- und Konfektionsware im Nähhandel; die Liste ist bewusst kurz.
   */
  zipStandardLängenMm: [100, 120, 150, 180, 200, 220, 250, 300, 350, 400, 450, 500, 550, 600] as const,
  /** Zugabe je RV-Ende zum Fassen der Enden (mm). */
  zipEndOverlapMm: 8,
  /** Wandhöhe, ab der ein Tascheneinsatz frei steht (mm, 2 Lagen Filz). */
  insertMinStandHeightMm: 80,
  /** Durchmesser einer Getränkeflasche für den Flaschenhalter (mm). */
  bottleDiameterMm: 70,
  /** Höhe eines Flaschenhalters in der Einsatzwand (mm). */
  bottleHolderHeightMm: 90,
  /** Isolierlage eines Lunch-Organizers (mm) — Vlies + Folie, keine Norm. */
  insulationMm: 6,
  /** Innenhöhe, unter der eine Brotdose (60 mm) nicht mehr passt (mm). */
  lunchBoxHeightMm: 60,
  /** Standardmaß Reisepass nach ICAO 9303 (mm). */
  passportMm: { w: 125, h: 88 } as const,
  /** Innenzugabe um ein Passfach herum (mm je Seite). */
  passportClearanceMm: 6,
  /**
   * Sicherheitsrand der Innen-Layout-Rechnung (mm). Die Layout-Engine gibt
   * jeder Zeile die Resthöhe der Fläche; ohne diesen Rand sitzen Module bei
   * „passt genau“ auf der Rundungsgrenze und lösen V-G-14 aus.
   */
  layoutSafetyMm: 6,
} as const;

export const LIMITS = {
  baseWidthMm: { min: 80, max: 600 },
  baseHeightMm: { min: 80, max: 600 },
  /**
   * Bundweite der allgemeinen Bauformen. 90 mm ist der Deckel für Buchformen
   * mit Innenleben; darüber ist es kein Buch mehr.
   *
   * Produktformen mit echtem 3D-Körper (Lunch-Organizer, Taschen-Einsatz)
   * brauchen mehr — sie begrenzen sich selbst über ihre `dims` und nutzen
   * `schemaSpineWidthMm` als Speicher-Obergrenze. Die beiden Werte sind
   * absichtlich getrennt: die Bauform-Grenze ist eine Konstruktionsaussage,
   * die Schema-Grenze nur „was passt in eine Zahl“.
   */
  spineWidthMm: { min: 0, max: 90 },
  /** Speicher-Obergrenze für `base.spineWidthMm` (Produktformen nutzen sie aus). */
  schemaSpineWidthMm: { min: 0, max: 200 },
  cornerRadiusMm: { min: 0, max: 60 },
  fabricWidthMm: { min: 400, max: 2000 },
  seamAllowanceMm: { min: 4, max: 20 },
  pieceGapMm: { min: 2, max: 50 },
  maxRows: 8,
  maxModulesPerChannel: 24,
  maxClosures: 2,
  channelFillWarnPct: 98,
  channelFillInfoPct: 40,
  /** Ziel-Auslastung für den V-G-08-Verbreiterungs-Fix (≤ 95 % nach Anwendung). */
  channelFillTargetPct: 95,
} as const;
