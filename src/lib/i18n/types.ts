import type { RoofMaterialKey } from '../rainwiseMath';

export type SupportedLanguage = 'en' | 'kn' | 'hi';

export interface LanguageOption {
  code: SupportedLanguage;
  nativeLabel: string;
  englishLabel: string;
}

export const LANGUAGE_OPTIONS: LanguageOption[] = [
  { code: 'en', nativeLabel: 'English', englishLabel: 'English' },
  { code: 'kn', nativeLabel: 'ಕನ್ನಡ', englishLabel: 'Kannada' },
  { code: 'hi', nativeLabel: 'हिन्दी', englishLabel: 'Hindi' },
];

export interface TranslationDict {
  common: {
    months: [
      string,
      string,
      string,
      string,
      string,
      string,
      string,
      string,
      string,
      string,
      string,
      string,
    ];
    roofMaterials: Record<
      RoofMaterialKey,
      {
        label: string;
        shortLabel: string;
        waterQualityNote: string;
        maintenanceNote: string;
      }
    >;
    retry: string;
    refresh: string;
    remove: string;
    removing: string;
    loading: string;
  };
  nav: {
    overview: string;
    about: string;
    calculator: string;
    dashboard: string;
    maintenance: string;
    profile: string;
    contact: string;
    signIn: string;
    signOut: string;
    signingOut: string;
    languageLabel: string;
    openMenu: string;
    closeMenu: string;
  };
  footer: {
    tagline: string;
    archiveCredit: string;
    harvestingGuide: string;
    maintenanceSchedule: string;
    contactUs: string;
  };
  home: {
    kicker: string;
    heroTitle: string;
    heroSubtitle: string;
    openCalculator: string;
    createAccount: string;
    stat1Label: string;
    stat2Title: string;
    stat2Label: string;
    stat3Label: string;
  };
  scene3d: {
    showControls: string;
    hideControls: string;
    roofFinish: string;
    fallbackNotice: string;
    presets: {
      overview: string;
      roof: string;
      first_flush: string;
      tank: string;
    };
  };
  video3d: {
    kicker: string;
    title: string;
    subtitle: string;
    play: string;
    pause: string;
    replay: string;
    stagePrefix: string;
    liveTankLabel: string;
    liveRainLabel: string;
    chapters: [
      { title: string; caption: string },
      { title: string; caption: string },
      { title: string; caption: string },
      { title: string; caption: string },
    ];
  };
  contact: {
    kicker: string;
    title: string;
    subtitle: string;
    coordinatorRole: string;
    emailLabel: string;
    phoneLabel: string;
    formTitle: string;
    nameLabel: string;
    namePlaceholder: string;
    emailInputLabel: string;
    emailPlaceholder: string;
    messageLabel: string;
    messagePlaceholder: string;
    sendBtn: string;
    sentSuccess: string;
    errRequired: string;
    openEmailClient: string;
  };
  weather: {
    title: string;
    subtitle: string;
    placeholder: string;
    myLocation: string;
    locating: string;
    check: string;
    checking: string;
    updated: string;
    rainfallProb: string;
    airQuality: string;
    catchmentReadiness: string;
    sources: string;
    noPrecipSummary: string;
    noAqiNotes: string;
    geoUnsupported: string;
    geoFailed: string;
    minCharsError: string;
  };
  awareness: {
    methodsHeading: string;
    methodsSubtitle: string;
    methodLabel: string;
    bestSuitedFor: string;
    careFocus: string;
    methods: [
      { number: string; title: string; summary: string; bestFor: string; maintenance: string },
      { number: string; title: string; summary: string; bestFor: string; maintenance: string },
      { number: string; title: string; summary: string; bestFor: string; maintenance: string },
    ];
    coeffHeading: string;
    coeffSubtitle: string;
    colMaterial: string;
    colCoeff: string;
    colGuidance: string;
    colInspection: string;
    checklistHeading: string;
    checklistItems: [
      { component: string; cadence: string; action: string },
      { component: string; cadence: string; action: string },
      { component: string; cadence: string; action: string },
      { component: string; cadence: string; action: string },
    ];
    safeUseHeading: string;
    safeUseItems: [
      { title: string; body: string },
      { title: string; body: string },
      { title: string; body: string },
    ];
  };
  about: {
    kicker: string;
    title: string;
    p1: string;
    p2: string;
    ctaCalc: string;
    ctaMaint: string;
    archKicker: string;
    archTitle: string;
    diagramStep1: string;
    diagramStep2: string;
    diagramStep2Sub: string;
    diagramStep3: string;
    diagramStep3Sub: string;
    diagramStep4: string;
    diagramStep4Sub: string;
    diagramFootLeft: string;
    methodKicker: string;
    methodTitle: string;
    methodSubtitle: string;
    methodologySteps: [
      { index: string; title: string; body: string; meta: string },
      { index: string; title: string; body: string; meta: string },
      { index: string; title: string; body: string; meta: string },
      { index: string; title: string; body: string; meta: string },
    ];
    whoKicker: string;
    whoTitle: string;
    whoSubtitle: string;
    useCases: [
      { title: string; detail: string },
      { title: string; detail: string },
      { title: string; detail: string },
      { title: string; detail: string },
    ];
    closingTitle: string;
    closingSubtitle: string;
    closingCta: string;
  };
  calculator: {
    pageTitle: string;
    pageSubtitle: string;
    formTitle: string;
    formSubtitle: string;
    locationLabel: string;
    locationPlaceholder: string;
    periodLabel: string;
    periodAvgOption: string;
    findPlace: string;
    searching: string;
    confirmPromptPrefix: string;
    confirmPromptAvg: string;
    confirmPromptSuffix: string;
    fetchingRainPrefix: string;
    fetchingRainAvg: string;
    fetchingRainSuffix: string;
    editManually: string;
    editRainfallBtn: string;
    hideMonthlyEditor: string;
    monthlyRainfallHeading: string;
    totalLabel: string;
    roofLengthLabel: string;
    roofWidthLabel: string;
    calculatedAreaLabel: string;
    roofMaterialLabel: string;
    demandLabel: string;
    lossLabel: string;
    tariffLabel: string;
    calculateBtn: string;
    calculatingBtn: string;
    saveHistoryBtn: string;
    savingBtn: string;
    signInToSave: string;
    signInRequired: string;
    savedMsg: string;
    offlineNote: string;
    modelTitle: string;
    modelSubtitle: string;
    resultsHeadingPrefix: string;
    resultsDisclaimer: string;
    copySummary: string;
    copiedSummary: string;
    exportJson: string;
    downloadPdf: string;
    pdfDownloaded: string;
    printBtn: string;
    kpiGross: string;
    kpiUsable: string;
    kpiDailySuffix: string;
    kpiDemandPctSuffix: string;
    kpiTank: string;
    kpiTankSub: string;
    kpiCost: string;
    kpiSavingsPrefix: string;
    kpiPaybackSuffix: string;
    methodCardTitle: string;
    waterQualityPrefix: string;
    assumptionsTitle: string;
    labelFormula: string;
    labelSystemLoss: string;
    labelTankSizing: string;
    labelCostEstimate: string;
    chartMonthlyTitle: string;
    chartSourceLabel: string;
    chartPeriodLabel: string;
    chartUnitsLabel: string;
    chartSeriesUsable: string;
    chartSeriesRainfall: string;
    chartSeriesDemand: string;
    chartMaterialTitle: string;
    chartRoofSuffix: string;
    chartYieldUnit: string;
    chartTooltipYield: string;
    estimateRoofImage: string;
    estimatingRoof: string;
    estimateSuccess: string;
    chartYearlyTitle: string;
    allYearsTotalRain: string;
    allYearsTotalWater: string;
    yearCol: string;
    rainCol: string;
    usableWaterCol: string;
    showAllYearsBtn: string;
    hideAllYearsBtn: string;
    ipLocationNote: string;
  };
  dashboard: {
    kickerPrefix: string;
    title: string;
    subtitle: string;
    viewHistoryBtn: string;
  };
  profile: {
    kickerPrefix: string;
    defaultTitle: string;
    subtitle: string;
    newCalcBtn: string;
    openMaintenanceBtn: string;
    defaultsTitle: string;
    defaultsSubtitle: string;
    fullNameLabel: string;
    primaryLocationLabel: string;
    primaryLocationPlaceholder: string;
    householdSizeLabel: string;
    waterTariffLabel: string;
    saveProfileBtn: string;
    savingProfileBtn: string;
    savedSuccess: string;
    nameEmptyError: string;
    portfolioTitle: string;
    portfolioSubtitle: string;
    savedSiteSingular: string;
    savedSitePlural: string;
    combinedPotential: string;
    totalRoof: string;
    combinedSavings: string;
    emptyPortfolio: string;
    historyTitle: string;
    historySubtitle: string;
    emptyHistory: string;
    runFirstBtn: string;
    usableSuffix: string;
    tankSuffix: string;
    openSnapshot: string;
    themeTitle: string;
    themeSubtitle: string;
    themeLightLabel: string;
    themeDarkLabel: string;
    themeActiveLabel: string;
  };
  maintenance: {
    pageKicker: string;
    pageTitle: string;
    pageSubtitle: string;
    title: string;
    syncedNote: string;
    localNote: string;
    subtitle: string;
    checkAlerts: string;
    enableAlerts: string;
    alertsBlocked: string;
    statOverdue: string;
    statDueSoon: string;
    statScheduled: string;
    statCompletions: string;
    quickTemplates: string;
    taskNameLabel: string;
    taskNamePlaceholder: string;
    componentLabel: string;
    dueDateLabel: string;
    intervalLabel: string;
    notesPlaceholder: string;
    addTaskBtn: string;
    addingBtn: string;
    filterAll: string;
    filterAttention: string;
    filterScheduled: string;
    filterCompleted: string;
    emptyTitle: string;
    emptyFilteredTitle: string;
    emptyHint: string;
    nextDuePrefix: string;
    repeatsPrefix: string;
    loggedPrefix: string;
    logDonePrefix: string;
    statusCompleted: string;
    statusOverduePrefix: string;
    statusDueToday: string;
    statusDueInPrefix: string;
    statusInPrefix: string;
    components: Record<'gutter' | 'first_flush' | 'filter' | 'tank' | 'pump', string>;
    presets: [
      { title: string; notes: string },
      { title: string; notes: string },
      { title: string; notes: string },
      { title: string; notes: string },
    ];
    formNameError: string;
    formIntervalError: string;
  };
  auth: {
    supabaseMissingTitle: string;
    supabaseMissingBody1: string;
    supabaseMissingBody2: string;
    supabaseMissingLink: string;
    supabaseMissingBody3: string;
    loginTitle: string;
    loginSubtitle: string;
    emailLabel: string;
    passwordLabel: string;
    passwordPlaceholder: string;
    signInBtn: string;
    signingInBtn: string;
    forgotPasswordLink: string;
    newToRainwise: string;
    createAccountLink: string;
    registerTitle: string;
    registerSubtitle: string;
    fullNameLabel: string;
    passwordMinLabel: string;
    passwordMinPlaceholder: string;
    confirmPasswordLabel: string;
    confirmPasswordPlaceholder: string;
    createAccountBtn: string;
    creatingAccountBtn: string;
    alreadyAccount: string;
    signInLink: string;
    confirmEmailNotice: string;
    forgotTitle: string;
    forgotSubtitle: string;
    sendRecoveryBtn: string;
    sendingLinkBtn: string;
    recoverySentNotice: string;
    backToSignIn: string;
    resetTitle: string;
    resetSubtitle: string;
    newPasswordLabel: string;
    confirmNewPasswordLabel: string;
    updatePasswordBtn: string;
    updatingBtn: string;
    passwordUpdatedNotice: string;
    errMissingCreds: string;
    errNameShort: string;
    errPasswordShort: string;
    errPasswordMismatch: string;
  };
  voice: {
    openButton: string;
    title: string;
    subtitle: string;
    startBtn: string;
    stopBtn: string;
    muteBtn: string;
    unmuteBtn: string;
    connecting: string;
    listening: string;
    muted: string;
    idle: string;
    textPlaceholder: string;
    sendText: string;
    youLabel: string;
    assistantLabel: string;
    close: string;
    readyHint: string;
    speaking: string;
    thinking: string;
    transcribing: string;
    voiceActive: string;
    voiceMuted: string;
    tapToSpeak: string;
    stopAndSend: string;
    micDenied: string;
    noSpeechHeard: string;
  };
}
