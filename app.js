let ENTRIES = [];
let SUKTA_PAGES = [];
let SUKTA_COLLECTIONS = [];
let SUKTA_CHHANDA_METADATA = {};
let COMMUNITY_PUBLISHED_SUKTAS = [];
let CURRENT_COLLECTION_ID = null;
let COLLECTION_LIST_OPEN = false;
let CURRENT_PAGE_INDEX = 0;
let LOADED_LAST_PAGE_INDEX = 0;     // last sukta appended to #results while scrolling
let INFINITE_SCROLL_ACTIVE = false; // true only while browsing (not showing search results)
let searchDebounceTimer = null;
let SHOW_PADA_PATHA = localStorage.getItem("rigvedaShowPadaPatha") === "true";

const AUDIO_BASE_URL = "https://pub-140c76b322564ab590b25a26eb22ca6d.r2.dev/";
let MANTRA_AUDIO_PATHS = {};
let audioIndexPromise = null;

async function loadMantraAudioIndex() {
  if (!audioIndexPromise) {
    audioIndexPromise = (async () => {
      try {
        const response = await fetch("audio.json", { cache: "no-store" });
        if (!response.ok) throw new Error(`HTTP ${response.status}`);
        const audioIndex = await response.json();
        MANTRA_AUDIO_PATHS = audioIndex && typeof audioIndex === "object" && !Array.isArray(audioIndex)
          ? audioIndex
          : {};
      } catch (error) {
        MANTRA_AUDIO_PATHS = {};
        console.warn("[Audio] Could not load audio.json; audio controls will be hidden:", error);
      }
    })();
  }
  return audioIndexPromise;
}
const SAVED_SCRIPT = localStorage.getItem("rigvedaScript");
let CURRENT_SCRIPT = ["devanagari", "kannada", "telugu"].includes(SAVED_SCRIPT)
  ? SAVED_SCRIPT
  : "devanagari";

let CURRENT_UI_LANGUAGE = localStorage.getItem("rigvedaUiLanguage") || "mr";

const UI_TRANSLATIONS = {
  mr: {
    settings: "सेटिंग्ज", clearCachedData: "संचित माहिती पुसा", confirmClearCachedData: "ऋग्वेदाची सर्व JSON माहिती आणि सूक्तानि नकाशे पुसून नवीन माहिती डाउनलोड करायची? तुमची वैयक्तिक सेटिंग्ज कायम राहतील.", installApp: "⬇ ॲप", scrollInterval: "एका ऋचेसाठी वेळ:", audioPlaybackSpeed: "ध्वनीचा वेग:", seconds: "सेकंद", clearCachedData: "संचित माहिती पुसा", confirmClearCachedData: "ऋग्वेदाची सर्व JSON माहिती आणि सूक्तानि नकाशे पुसून नवीन माहिती डाउनलोड करायची? तुमची वैयक्तिक सेटिंग्ज कायम राहतील.", fontSize: "अक्षरांचा आकार:", theme: "वाचनाची रंगसंगती:", dark: "गडद", light: "पांढरी", sepia: "पिवळी", continueReading: "वाचन पुढे सुरू ठेवा",
    language: "भाषा:", previous: "← मागे", next: "पुढे →", padaPatha: "पदपाठ दाखवा",
    previousSukta: "← मागील सूक्त", nextSukta: "पुढील सूक्त →",
    share: "दुवा पाठवा", go: "जा", copy: "मजकूर नक्कल करा",
    searchPlaceholder: "मंत्र शोधा...", reportIssue: "त्रुटी कळवा", reportIssueMessage: "नमस्कार, ऋग्वेद संहिता संकेतस्थळाबाबत मला एक त्रुटी कळवायची आहे: ", script: "लिपी:", linkCopied: "दुवा नक्कल केला!",
    mandala: "मंडल", sukta: "सूक्त",
    autoScrollStart: "▶ स्वयंस्क्रोल सुरू करा", autoScrollPause: "Ⅱ थांबवा",
    autoScrollStartLabel: "स्वयंस्क्रोल सुरू करा", autoScrollPauseLabel: "स्वयंस्क्रोल थांबवा",
    copy: "मजकूर नक्कल करा", floatingJump: "जा", copyEmpty: "नक्कल करण्यासाठी मजकूर नाही", copiedLines: "ओळी क्लिपबोर्डवर नक्कल केल्या!", navigationExpand: "उघडा", navigationCollapse: "बंद करा", filter: "शोध निकष", filterTitle: "शोध निकष", all: "सर्व", ashtaka: "अष्टक", adhyaya: "अध्याय", mandalaLabel: "मंडल", suktaLabel: "सूक्त", mantra: "मंत्र", varga: "वर्ग", rikMode: "मंडल/सूक्त", ashtakaMode: "अष्टक/अध्याय/वर्ग", ashtakaTab: "अष्टक / अध्याय", clear: "निकष काढा", apply: "निकष लागू करा", collections: "सूक्तानि", backToCollections: "← सूक्त सूची", backToSamhita: "← ऋग्वेद संहिता", collectionUnavailable: "या सूक्तातील मंत्र सापडले नाहीत", collectionMembership: "सूक्तानि:", showLinkedSuktani: "संबंधित सूक्तानि दाखवा", seriousReadingMode: "गंभीर वाचन", storageUsage: "संचय वापर:", storageUnavailable: "संचय माहिती उपलब्ध नाही", clearAudioCache: "ध्वनी संचय पुसा", confirmClearAudioCache: "आधी साठवलेल्या सर्व मंत्रध्वनी फाइल्स पुसायच्या? त्या पुन्हा ऐकताना डाउनलोड होतील.", showSuktaMetadata: "सूक्त ऋषि, देवता व छन्द दाखवा", audioUsageNotice: "ही ध्वनिमुद्रणे केवळ संदर्भासाठी आहेत. मंत्रांचा अभ्यास व पठण गुरुंच्या मार्गदर्शनाखालीच करावे. केवळ ऐकून मंत्रांचे अनुकरण करण्याचा प्रयत्न करू नये. ध्वनिमुद्रणांचे सौजन्य: वेदमूर्ती डॉ. श्रेयस चारुदत्त कुऱ्हेकर, जगद्गुरु श्री देवनाथ वेद विद्यालय."
  },
  en: {
    settings: "Settings", clearCachedData: "Clear cached data", confirmClearCachedData: "Clear all Rigveda JSON data and Suktani mappings, then download fresh copies? Your app settings will be kept.", installApp: "⬇ App", scrollInterval: "Time per richa:", audioPlaybackSpeed: "Audio playback speed:", seconds: "seconds", clearCachedData: "Clear cached data", confirmClearCachedData: "Clear all Rigveda JSON data and Suktani mappings, then download fresh copies? Your app settings will be kept.", fontSize: "Font size:", theme: "Reading theme:", dark: "Dark", light: "White", sepia: "Yellow", continueReading: "Continue reading",
    language: "Language:", previous: "← Previous", next: "Next →", padaPatha: "Show Padapatha",
    previousSukta: "← Previous Sukta", nextSukta: "Next Sukta →",
    share: "Share link", go: "Go", copy: "Copy text",
    searchPlaceholder: "Search mantras...", reportIssue: "Report Issue", reportIssueMessage: "Hello, I would like to report an issue with the Rigveda Samhita website: ", script: "Script:", linkCopied: "Link copied!",
    mandala: "Mandala", sukta: "Sukta",
    autoScrollStart: "▶ Auto-scroll", autoScrollPause: "Ⅱ Pause",
    autoScrollStartLabel: "Start mantra auto-scroll", autoScrollPauseLabel: "Pause mantra auto-scroll",
    copy: "Copy text", floatingJump: "Jump", copyEmpty: "Nothing to copy", copiedLines: "lines copied to clipboard!", navigationExpand: "Expand", navigationCollapse: "Collapse", filter: "Search filters", filterTitle: "Search filters", all: "All", ashtaka: "Ashtaka", adhyaya: "Adhyaya", mandalaLabel: "Mandala", suktaLabel: "Sukta", mantra: "Mantra", varga: "Varga", rikMode: "Mandala/Sukta", ashtakaMode: "Ashtaka/Adhyaya/Varga", ashtakaTab: "Ashtaka / Adhyaya", clear: "Clear filters", apply: "Apply filters", collections: "Suktas", backToCollections: "← All Suktas", backToSamhita: "← Rigveda Samhita", collectionUnavailable: "No mantras found for this sukta", collectionMembership: "Also in:", showLinkedSuktani: "Show linked Suktani", seriousReadingMode: "Serious reading mode", storageUsage: "Storage used:", storageUnavailable: "Storage information unavailable", clearAudioCache: "Clear audio cache", confirmClearAudioCache: "Clear all cached mantra audio files? They will be downloaded again when played.", showSuktaMetadata: "Show Sukta Rishi, Devata and Chhanda", audioUsageNotice: "These audio recordings are for reference only. Mantras should be studied and recited under the guidance of a Guru. Do not try to imitate the mantras by listening alone. Audio courtesy: Vedamurti Dr. Shreyas Charudatta Kurhekar, Jagadguru Shri Devanath Veda Vidyalaya."
  },
  te: {
    settings: "సెట్టింగ్‌లు", clearCachedData: "కాష్ చేసిన డేటాను తొలగించండి", confirmClearCachedData: "అన్ని ఋగ్వేద JSON డేటా మరియు సూక్తాని మ్యాపింగ్‌లను తొలగించి, తాజా డేటాను డౌన్‌లోడ్ చేయాలా? మీ యాప్ సెట్టింగ్‌లు అలాగే ఉంటాయి.", installApp: "⬇ యాప్", scrollInterval: "ఒక్క ఋచకు సమయం:", audioPlaybackSpeed: "ఆడియో వేగం:", seconds: "సెకన్లు", clearCachedData: "కాష్ చేసిన డేటాను తొలగించండి", confirmClearCachedData: "అన్ని ఋగ్వేద JSON డేటా మరియు సూక్తాని మ్యాపింగ్‌లను తొలగించి, తాజా డేటాను డౌన్‌లోడ్ చేయాలా? మీ యాప్ సెట్టింగ్‌లు అలాగే ఉంటాయి.", fontSize: "అక్షరాల పరిమాణం:", theme: "చదివే రంగు:", dark: "డార్క్", light: "తెలుపు", sepia: "పసుపు", continueReading: "చదవడం కొనసాగించండి",
    language: "భాష:", previous: "← వెనుకకు", next: "తదుపరి →", padaPatha: "పదపాఠాన్ని చూపించు",
    previousSukta: "← మునుపటి సూక్తం", nextSukta: "తదుపరి సూక్తం →",
    share: "లింక్‌ను పంపండి", go: "వెళ్ళండి", copy: "పాఠ్యాన్ని కాపీ చేయండి",
    searchPlaceholder: "మంత్రాన్ని వెతకండి...", reportIssue: "లోపాన్ని నివేదించండి", reportIssueMessage: "నమస్కారం, ఋగ్వేద సంహిత వెబ్‌సైట్‌లోని ఒక సమస్యను తెలియజేయాలనుకుంటున్నాను: ", script: "లిపి:", linkCopied: "లింక్ కాపీ చేయబడింది!",
    mandala: "మండలం", sukta: "సూక్తం",
    autoScrollStart: "▶ ఆటో స్క్రోల్ ప్రారంభించండి", autoScrollPause: "Ⅱ ఆపండి",
    autoScrollStartLabel: "ఆటో స్క్రోల్ ప్రారంభించండి", autoScrollPauseLabel: "ఆటో స్క్రోల్ ఆపండి",
    copy: "పాఠ్యాన్ని కాపీ చేయండి", floatingJump: "వెళ్ళండి", copyEmpty: "కాపీ చేయడానికి ఏమీ లేదు", copiedLines: "పంక్తులు క్లిప్‌బోర్డ్‌కు కాపీ చేయబడ్డాయి!", navigationExpand: "తెరవండి", navigationCollapse: "మూసివేయండి", filter: "శోధన వడపోతలు", filterTitle: "శోధన వడపోతలు", all: "అన్నీ", ashtaka: "అష్టకం", adhyaya: "అధ్యాయం", mandalaLabel: "మండలం", suktaLabel: "సూక్తం", mantra: "మంత్రం", varga: "వర్గం", rikMode: "మండలం/సూక్తం", ashtakaMode: "అష్టకం/అధ్యాయం/వర్గం", ashtakaTab: "అష్టకం / అధ్యాయం", clear: "వడపోతలను తొలగించండి", apply: "వడపోతలను వర్తింపజేయండి", collections: "సూక్తాలు", backToCollections: "← సూక్తాల జాబితా", backToSamhita: "← ఋగ్వేద సంహిత", collectionUnavailable: "ఈ సూక్తంలో మంత్రాలు కనబడలేదు", collectionMembership: "ఇతర సూక్తాలు:", showLinkedSuktani: "సంబంధిత సూక్తాలను చూపించు", seriousReadingMode: "గంభీర పఠన విధానం", storageUsage: "నిల్వ వినియోగం:", storageUnavailable: "నిల్వ సమాచారం అందుబాటులో లేదు", clearAudioCache: "ఆడియో కాష్‌ను తొలగించండి", confirmClearAudioCache: "క్యాష్‌లో ఉన్న అన్ని మంత్ర ఆడియో ఫైళ్లను తొలగించాలా? మళ్లీ వినేటప్పుడు అవి డౌన్‌లోడ్ అవుతాయి.", showSuktaMetadata: "సూక్త ఋషి, దేవత, ఛందస్సు చూపించు", audioUsageNotice: "ఈ ఆడియో రికార్డింగ్‌లు సూచన కోసం మాత్రమే. మంత్రాలను గురువు మార్గదర్శకత్వంలోనే అధ్యయనం చేసి పఠించాలి. కేవలం విని మంత్రాలను అనుకరించడానికి ప్రయత్నించవద్దు. Audio courtesy: Vedamurti Dr. Shreyas Charudatta Kurhekar, Jagadguru Shri Devanath Veda Vidyalaya."
  },
  kn: {
    settings: "ಸೆಟ್ಟಿಂಗ್‌ಗಳು", clearCachedData: "ಕ್ಯಾಶ್ ಮಾಡಿದ ಡೇಟಾವನ್ನು ತೆರವುಗೊಳಿಸಿ", confirmClearCachedData: "ಎಲ್ಲಾ ಋಗ್ವೇದ JSON ಡೇಟಾ ಮತ್ತು ಸೂಕ್ತಾನಿ ಮ್ಯಾಪಿಂಗ್‌ಗಳನ್ನು ತೆರವುಗೊಳಿಸಿ, ಹೊಸ ಡೇಟಾವನ್ನು ಡೌನ್‌ಲೋಡ್ ಮಾಡಬೇಕೇ? ನಿಮ್ಮ ಆ್ಯಪ್ ಸೆಟ್ಟಿಂಗ್‌ಗಳು ಉಳಿಯುತ್ತವೆ.", installApp: "⬇ ಆ್ಯಪ್", scrollInterval: "ಒಂದು ಋಚೆಗೆ ಸಮಯ:", audioPlaybackSpeed: "ಆಡಿಯೊ ವೇಗ:", seconds: "ಸೆಕೆಂಡುಗಳು", clearCachedData: "ಕ್ಯಾಶ್ ಮಾಡಿದ ಡೇಟಾವನ್ನು ತೆರವುಗೊಳಿಸಿ", confirmClearCachedData: "ಎಲ್ಲಾ ಋಗ್ವೇದ JSON ಡೇಟಾ ಮತ್ತು ಸೂಕ್ತಾನಿ ಮ್ಯಾಪಿಂಗ್‌ಗಳನ್ನು ತೆರವುಗೊಳಿಸಿ, ಹೊಸ ಡೇಟಾವನ್ನು ಡೌನ್‌ಲೋಡ್ ಮಾಡಬೇಕೇ? ನಿಮ್ಮ ಆ್ಯಪ್ ಸೆಟ್ಟಿಂಗ್‌ಗಳು ಉಳಿಯುತ್ತವೆ.", fontSize: "ಅಕ್ಷರದ ಗಾತ್ರ:", theme: "ಓದುವ ಬಣ್ಣ:", dark: "ಡಾರ್ಕ್", light: "ಬಿಳಿ", sepia: "ಹಳದಿ", continueReading: "ಓದುವುದನ್ನು ಮುಂದುವರಿಸಿ",
    language: "ಭಾಷೆ:", previous: "← ಹಿಂದೆ", next: "ಮುಂದೆ →", padaPatha: "ಪದಪಾಠ ತೋರಿಸಿ",
    previousSukta: "← ಹಿಂದಿನ ಸೂಕ್ತ", nextSukta: "ಮುಂದಿನ ಸೂಕ್ತ →",
    share: "ಲಿಂಕ್ ಕಳುಹಿಸಿ", go: "ಹೋಗಿ", copy: "ಪಠ್ಯ ನಕಲಿಸಿ",
    searchPlaceholder: "ಮಂತ್ರವನ್ನು ಹುಡುಕಿ...", reportIssue: "ದೋಷ ವರದಿ ಮಾಡಿ", reportIssueMessage: "ನಮಸ್ಕಾರ, ಋಗ್ವೇದ ಸಂಹಿತಾ ವೆಬ್‌ಸೈಟ್‌ನಲ್ಲಿನ ಒಂದು ಸಮಸ್ಯೆಯನ್ನು ವರದಿ ಮಾಡಲು ಬಯಸುತ್ತೇನೆ: ", script: "ಲಿಪಿ:", linkCopied: "ಲಿಂಕ್ ನಕಲಿಸಲಾಗಿದೆ!",
    mandala: "ಮಂಡಲ", sukta: "ಸೂಕ್ತ",
    autoScrollStart: "▶ ಸ್ವಯಂ ಸ್ಕ್ರೋಲ್ ಪ್ರಾರಂಭಿಸಿ", autoScrollPause: "Ⅱ ವಿರಾಮ",
    autoScrollStartLabel: "ಸ್ವಯಂ ಸ್ಕ್ರೋಲ್ ಪ್ರಾರಂಭಿಸಿ", autoScrollPauseLabel: "ಸ್ವಯಂ ಸ್ಕ್ರೋಲ್ ವಿರಾಮಗೊಳಿಸಿ",
    copy: "ಪಠ್ಯ ನಕಲಿಸಿ", floatingJump: "ಹೋಗಿ", copyEmpty: "ನಕಲಿಸಲು ಏನೂ ಇಲ್ಲ", copiedLines: "ಸಾಲುಗಳನ್ನು ಕ್ಲಿಪ್‌ಬೋರ್ಡ್‌ಗೆ ನಕಲಿಸಲಾಗಿದೆ!", navigationExpand: "ತೆರೆಯಿರಿ", navigationCollapse: "ಮುಚ್ಚಿರಿ", filter: "ಹುಡುಕಾಟ ಫಿಲ್ಟರ್‌ಗಳು", filterTitle: "ಹುಡುಕಾಟ ಫಿಲ್ಟರ್‌ಗಳು", all: "ಎಲ್ಲಾ", ashtaka: "ಅಷ್ಟಕ", adhyaya: "ಅಧ್ಯಾಯ", mandalaLabel: "ಮಂಡಲ", suktaLabel: "ಸೂಕ್ತ", mantra: "ಮಂತ್ರ", varga: "ವರ್ಗ", rikMode: "ಮಂಡಲ/ಸೂಕ್ತ", ashtakaMode: "ಅಷ್ಟಕ/ಅಧ್ಯಾಯ/ವರ್ಗ", ashtakaTab: "ಅಷ್ಟಕ / ಅಧ್ಯಾಯ", clear: "ಫಿಲ್ಟರ್‌ಗಳನ್ನು ತೆರವುಗೊಳಿಸಿ", apply: "ಫಿಲ್ಟರ್‌ಗಳನ್ನು ಅನ್ವಯಿಸಿ", collections: "ಸೂಕ್ತಗಳು", backToCollections: "← ಋಗ್ವೇದ ಸಂಹಿತೆ", backToSamhita: "← ಋಗ್ವೇದ ಸಂಹಿತೆ", collectionUnavailable: "ಈ ಸೂಕ್ತದಲ್ಲಿ ಮಂತ್ರಗಳು ಕಂಡುಬಂದಿಲ್ಲ", collectionMembership: "ಇತರ ಸೂಕ್ತಗಳು:", showLinkedSuktani: "ಸಂಬಂಧಿತ ಸೂಕ್ತಗಳನ್ನು ತೋರಿಸಿ", seriousReadingMode: "ಗಂಭೀರ ಓದುವಿಕೆ", storageUsage: "ಸಂಗ್ರಹ ಬಳಕೆ:", storageUnavailable: "ಸಂಗ್ರಹ ಮಾಹಿತಿ ಲಭ್ಯವಿಲ್ಲ", clearAudioCache: "ಆಡಿಯೊ ಕ್ಯಾಶ್ ತೆರವುಗೊಳಿಸಿ", confirmClearAudioCache: "ಕ್ಯಾಶ್‌ನಲ್ಲಿರುವ ಎಲ್ಲಾ ಮಂತ್ರ ಆಡಿಯೊ ಫೈಲ್‌ಗಳನ್ನು ತೆರವುಗೊಳಿಸಬೇಕೇ? ಮತ್ತೆ ಕೇಳುವಾಗ ಅವು ಡೌನ್‌ಲೋಡ್ ಆಗುತ್ತವೆ.", showSuktaMetadata: "ಸೂಕ್ತ ಋಷಿ, ದೇವತೆ ಮತ್ತು ಛಂದಸ್ಸು ತೋರಿಸಿ", audioUsageNotice: "ಈ ಧ್ವನಿಮುದ್ರಣಗಳು ಉಲ್ಲೇಖಕ್ಕಾಗಿ ಮಾತ್ರ. ಮಂತ್ರಗಳನ್ನು ಗುರುಗಳ ಮಾರ್ಗದರ್ಶನದಲ್ಲಿ ಅಧ್ಯಯನ ಮಾಡಿ ಪಠಿಸಬೇಕು. ಕೇವಲ ಕೇಳಿ ಮಂತ್ರಗಳನ್ನು ಅನುಕರಿಸಲು ಪ್ರಯತ್ನಿಸಬೇಡಿ. Audio courtesy: Vedamurti Dr. Shreyas Charudatta Kurhekar, Jagadguru Shri Devanath Veda Vidyalaya."
  }
};

function syncJumpModeTabs() {
  const currentMode = document.getElementById("jumpMode")?.value || "rik";
  const jumpModeRik = document.getElementById("jumpModeRik");
  const jumpModeAshtaka = document.getElementById("jumpModeAshtaka");
  [[jumpModeRik, "rik"], [jumpModeAshtaka, "ashtaka"]].forEach(([button, mode]) => {
    if (!button) return;
    const selected = currentMode === mode;
    button.classList.toggle("active", selected);
    button.setAttribute("aria-selected", String(selected));
  });
}

const READER_POSITION_KEY = "rigvedaLastReadPosition";
const READER_FONT_SIZE_KEY = "rigvedaReaderFontSize";
const READER_THEME_KEY = "rigvedaReaderTheme";

function updateReaderControlLabels() {
  const t = UI_TRANSLATIONS[CURRENT_UI_LANGUAGE] || UI_TRANSLATIONS.mr;
  const interval = document.getElementById("autoScrollInterval");
  const intervalOutput = document.getElementById("autoScrollIntervalValue");
  if (interval && intervalOutput) intervalOutput.textContent = `${interval.value} ${t.seconds}`;
  const audioSpeed = document.getElementById("audioPlaybackSpeed");
  const audioSpeedOutput = document.getElementById("audioPlaybackSpeedValue");
  if (audioSpeed && audioSpeedOutput) audioSpeedOutput.textContent = `${Number(audioSpeed.value).toFixed(2)}×`;
  const fontSize = document.getElementById("readerFontSize");
  const fontOutput = document.getElementById("readerFontSizeValue");
  if (fontSize && fontOutput) fontOutput.textContent = `${fontSize.value} px`;
  const theme = document.getElementById("readerTheme");
  if (theme) {
    const labels = { dark: t.dark, light: t.light, sepia: t.sepia };
    Array.from(theme.options).forEach(option => {
      option.textContent = labels[option.value] || option.value;
    });
  }
}

function applyReaderTheme(theme, persist = false) {
  const allowed = ["dark", "light", "sepia"];
  const selected = allowed.includes(theme) ? theme : "sepia";
  document.body.classList.remove("reader-theme-dark", "reader-theme-light", "reader-theme-sepia");
  document.body.classList.add(`reader-theme-${selected}`);
  const select = document.getElementById("readerTheme");
  if (select) select.value = selected;
  if (persist) localStorage.setItem(READER_THEME_KEY, selected);
}

function applyReaderFontSize(value, persist = false) {
  const size = Math.max(18, Math.min(36, Number(value) || 24));
  document.documentElement.style.setProperty("--reader-font-size", `${size}px`);
  const slider = document.getElementById("readerFontSize");
  if (slider) slider.value = String(size);
  if (persist) localStorage.setItem(READER_FONT_SIZE_KEY, String(size));
  updateReaderControlLabels();
  realignNavigationTarget();
}

function applySeriousReadingMode(enabled, persist = false) {
  const active = Boolean(enabled);
  // Keep the mode on the document root as well as body. This survives
  // reader view/body-class transitions and gives the layout rules a stable
  // ancestor even when navigation modes update body classes.
  document.documentElement.classList.toggle("serious-reading-mode", active);
  document.body.classList.toggle("serious-reading-mode", active);
  const toggle = document.getElementById("seriousReadingModeToggle");
  if (toggle) toggle.checked = active;
  if (persist) localStorage.setItem("rigvedaSeriousReadingMode", String(active));
  realignNavigationTarget();
}

function loadReaderPreferences() {
  const savedFontSize = localStorage.getItem(READER_FONT_SIZE_KEY);
  const savedTheme = localStorage.getItem(READER_THEME_KEY) || "sepia";
  const seriousReadingMode = localStorage.getItem("rigvedaSeriousReadingMode") === "true";
  applyReaderFontSize(savedFontSize || 24);
  applyReaderTheme(savedTheme);
  applySeriousReadingMode(seriousReadingMode);
}

function saveReadingPosition() {
  if (!INFINITE_SCROLL_ACTIVE || !SUKTA_PAGES[CURRENT_PAGE_INDEX]) return;
  const stickyHeader = document.querySelector(".sticky-topbar-head");
  const probe = (stickyHeader ? stickyHeader.getBoundingClientRect().bottom : 0) + 24;
  const cards = Array.from(document.querySelectorAll("#results .sukta-section .mantra"));
  const current = cards.find(card => card.getBoundingClientRect().bottom > probe) || cards[0];
  const page = SUKTA_PAGES[CURRENT_PAGE_INDEX];
  if (!page) return;
  const position = {
    mandala: page.mandala,
    sukta: page.sukta,
    ref: current?.getAttribute("data-ref") || null,
    offset: current ? Math.round(current.getBoundingClientRect().top - probe) : 0,
    savedAt: Date.now()
  };
  try { localStorage.setItem(READER_POSITION_KEY, JSON.stringify(position)); }
  catch (error) { console.warn("[Reader] Could not save reading position:", error); }
}

function showContinueReadingIfAvailable() {
  const button = document.getElementById("continueReadingButton");
  if (!button) return;
  const params = new URLSearchParams(window.location.search);
  if (params.has("mandala") || params.has("sukta")) {
    button.hidden = true;
    return;
  }
  try {
    const saved = JSON.parse(localStorage.getItem(READER_POSITION_KEY) || "null");
    const pageIndex = saved ? PAGE_INDEX.get(`${Number(saved.mandala)}-${Number(saved.sukta)}`) : null;
    button.hidden = pageIndex == null || pageIndex < 0;
    button.dataset.pageIndex = button.hidden ? "" : String(pageIndex);
    button.dataset.ref = saved?.ref || "";
    button.dataset.offset = String(Number(saved?.offset) || 0);
  } catch (_) {
    button.hidden = true;
  }
}

function continueReading() {
  const button = document.getElementById("continueReadingButton");
  const pageIndex = Number(button?.dataset.pageIndex);
  if (!button || button.hidden || !Number.isInteger(pageIndex) || !SUKTA_PAGES[pageIndex]) return;
  const ref = button.dataset.ref;
  const offset = Number(button.dataset.offset) || 0;
  CURRENT_PAGE_INDEX = pageIndex;
  updateUrlFromCurrentPage();
  renderBrowseMode();
  button.hidden = true;
  requestAnimationFrame(() => {
    const card = ref
      ? document.querySelector(`#results .mantra[data-ref="${cssEscape(ref)}"]`)
      : null;
    if (card) {
      const stickyHeader = document.querySelector(".sticky-topbar-head");
      const probe = (stickyHeader ? stickyHeader.getBoundingClientRect().bottom : 0) + 24;
      window.scrollBy({ top: card.getBoundingClientRect().top - probe - offset, behavior: "auto" });
      card.classList.add("highlight");
      window.setTimeout(() => card.classList.remove("highlight"), 1800);
    }
    fillIfNeeded();
  });
}

function applyUiLanguage() {
  const language = UI_TRANSLATIONS[CURRENT_UI_LANGUAGE] ? CURRENT_UI_LANGUAGE : "mr";
  CURRENT_UI_LANGUAGE = language;
  const t = UI_TRANSLATIONS[language];
  const setText = (id, value) => {
    const element = document.getElementById(id);
    if (element) element.textContent = value;
  };
  setText("padaPathaLabel", t.padaPatha);
  setText("suktasToggle", t.collections);
  setText("headerInstallButton", t.installApp);
  setText("settingsInstallButton", t.installApp);
  setText("settingsToggle", "⚙");
  setText("settingsPanelTitle", t.settings);
  setText("clearCachedDataBtn", t.clearCachedData);
  setText("storageUsageLabel", t.storageUsage);
  setText("clearAudioCacheBtn", t.clearAudioCache);
  setText("audioPlaybackSpeedLabel", t.audioPlaybackSpeed);
  setText("autoScrollIntervalLabel", t.scrollInterval);
  setText("showLinkedSuktaniLabel", t.showLinkedSuktani);
  setText("showSuktaMetadataLabel", t.showSuktaMetadata);
  setText("seriousReadingModeLabel", t.seriousReadingMode);
  setText("readerFontSizeLabel", t.fontSize);
  setText("readerThemeLabel", t.theme);
  setText("continueReadingButton", t.continueReading);
  updateReaderControlLabels();
  refreshStorageUsage();
  setText("prevTop", t.previous);
  setText("nextTop", t.next);
  setText("prevBottom", t.previousSukta);
  setText("nextBottom", t.nextSukta);
  setText("shareBtn", t.share);
  setText("jumpGo", t.go);
  setText("reportIssueLink", "🐞 " + t.reportIssue);
  const reportIssueLink = document.getElementById("reportIssueLink");
  if (reportIssueLink) {
    const message = t.reportIssueMessage || UI_TRANSLATIONS.en.reportIssueMessage;
    reportIssueLink.href = "https://wa.me/919869202194?text=" + encodeURIComponent(message);
  }
  const search = document.getElementById("search");
  if (search) search.placeholder = t.searchPlaceholder;
  setText("uiLanguageLabel", t.language);
  setText("scriptLabel", t.script);
  const selector = document.getElementById("uiLanguageSelect");
  if (selector && selector.value !== language) selector.value = language;
  setText("floatingJumpLabel", t.floatingJump);
  const navigationToggle = document.getElementById("navigationToggle");
  if (navigationToggle) {
    // The navigation panel's action button is always labelled "Go".
    // Opening the panel must not change its label to "Close".
    setText("navigationToggleLabel", t.go);
    navigationToggle.setAttribute("aria-label", t.go);
  }
  setText("filterModalTitle", t.filterTitle);
  setText("filterAshtakaLabel", t.ashtaka + ":");
  setText("filterAdhyayaLabel", t.adhyaya + ":");
  setText("filterMandalaLabel", t.mandalaLabel + ":");
  setText("clearFiltersBtn", t.clear);
  setText("applyFiltersBtn", t.apply);
  setText("jumpModeRik", t.rikMode);
  setText("jumpModeAshtaka", t.ashtakaTab);
  syncJumpModeTabs();
  const jumpModeSelect = document.getElementById("jumpMode");
  if (jumpModeSelect) {
    jumpModeSelect.querySelector('option[value="rik"]').textContent = t.rikMode;
    jumpModeSelect.querySelector('option[value="ashtaka"]').textContent = t.ashtakaMode;
  }
  ["filterAshtaka", "filterAdhyaya", "filterMandala"].forEach((id) => {
    const selectElement = document.getElementById(id);
    if (selectElement && selectElement.options.length) selectElement.options[0].textContent = t.all;
  });
  ADHYAYA_DROPDOWN_CACHE.clear();
  const selectedAshtaka = document.getElementById("filterAshtaka")?.value || "";
  if (selectedAshtaka) populateAdhyayaDropdown(selectedAshtaka);
  updateFilterButton();
  updateJumpModeUI();
  updatePadaToggleButton();
  syncAutoScrollButtons(autoScrollTimer !== null);
  if (INFINITE_SCROLL_ACTIVE && SUKTA_PAGES.length) updatePageInfo();
}

const DATA_FILES = {
  devanagari: "rigveda.json",
  kannada: "rigveda_kannada.json",
  telugu: "rigveda_telugu.json"
};
const DATA_CACHE = {};
let RIK_INDEX = new Map();       // "06.064.04" -> entry
let ASHTAKA_INDEX = new Map();   // "5.1.05.04" -> entry
let PAGE_INDEX = new Map();      // "6-64" -> pageIndex

const MAX_RESULTS = 200;

// Search performance diagnostics are opt-in: append ?perf=1 to a preview URL.
const SEARCH_PERF_ENABLED = new URLSearchParams(window.location.search).has("perf");
let searchWorker = null;
let searchWorkerReady = null;
let searchWorkerRequestId = 0;
const searchWorkerPending = new Map();

function logSearchPerf(label, details) {
  if (SEARCH_PERF_ENABLED) console.info("[SearchPerf]", label, details);
}

function initializeSearchWorker() {
  if (typeof Worker === "undefined") return;

  if (searchWorker) searchWorker.terminate();
  searchWorker = null;
  searchWorkerReady = null;
  for (const pending of searchWorkerPending.values()) {
    pending.reject(new Error("Search worker was restarted"));
  }
  searchWorkerPending.clear();

  const startedAt = performance.now();
  try {
    const worker = new Worker("./search-worker.js");
    searchWorker = worker;
    searchWorkerReady = new Promise((resolve, reject) => {
      worker.onmessage = (event) => {
        const message = event.data || {};
        if (message.type === "ready") {
          logSearchPerf("worker index ready", {
            entries: message.entryCount,
            milliseconds: Number((performance.now() - startedAt).toFixed(2))
          });
          resolve(true);
          return;
        }
        if (message.type === "result" || message.type === "error") {
          const pending = searchWorkerPending.get(message.id);
          if (!pending) return;
          searchWorkerPending.delete(message.id);
          if (message.type === "error") pending.reject(new Error(message.error || "Search worker failed"));
          else pending.resolve(message.indexes || []);
        }
      };
      worker.onerror = (event) => {
        const error = new Error(event.message || "Search worker failed");
        reject(error);
        for (const pending of searchWorkerPending.values()) pending.reject(error);
        searchWorkerPending.clear();
        worker.terminate();
        if (searchWorker === worker) searchWorker = null;
      };
      worker.postMessage({
        type: "init",
        entries: ENTRIES.map((item) => ({
          ref: item.ref,
          compactLatinRef: item.compactLatinRef,
          compactLatinText: item.compactLatinText
        }))
      });
    });
    // Attach a handler immediately; search falls back to the main thread if
    // worker creation or initialization is unavailable.
    searchWorkerReady.catch(() => {});
  } catch (error) {
    console.warn("[Search] Worker unavailable; using main-thread search:", error);
    searchWorker = null;
    searchWorkerReady = null;
  }
}

async function runWorkerFuzzySearch(query, allowed) {
  if (!searchWorker || !searchWorkerReady) return null;
  await searchWorkerReady;
  if (!searchWorker) return null;

  const id = ++searchWorkerRequestId;
  return new Promise((resolve, reject) => {
    searchWorkerPending.set(id, { resolve, reject });
    searchWorker.postMessage({ type: "search", id, query, allowed, maxResults: MAX_RESULTS });
  });
}

function searchFuzzyEntriesOnMainThread(query, allowed) {
  const candidates = [];
  for (const item of ENTRIES) {
    const refScore = fuzzySubstringScore(query, item.compactLatinRef, allowed);
    const textScore = fuzzySubstringScore(query, item.compactLatinText, allowed);
    const score = Math.min(refScore, textScore);
    if (score <= allowed) candidates.push({ item, score });
  }
  candidates.sort((a, b) => {
    if (a.score !== b.score) return a.score - b.score;
    return a.item.ref.localeCompare(b.item.ref);
  });
  return candidates.slice(0, MAX_RESULTS).map((candidate) => candidate.item);
}

let CURRENT_FILTERS = {
  ashtaka: "",
  adhyaya: "",
  mandala: ""
};

let LAST_SEARCH_RESULTS = [];
let LAST_SEARCH_MODE = null;
let LAST_SEARCH_QUERY = "";

let ADHYAYA_DROPDOWN_CACHE = new Map();

// Rigveda Mapping: Mandala index (1 to 10) -> Total Suktas
const rikSuktaMapping = {
  1: 191, 2: 43, 3: 62, 4: 58, 5: 87, 
  6: 75, 7: 104, 8: 103, 9: 114, 10: 191
};

const MAX_MANTRA_FALLBACK = 100;

// Vasishtha-Dveshinī flagged mantras (Mandala.Sukta.Mantra)
const VASISHTHA_DVESHINI = new Set([
  "3.53.21", "3.53.22", "3.53.23", "3.53.24"
]);

const topbar = document.getElementById("topbar");

// Show the deployed app version in the pinned title row.
(async () => {
  const versionLabel = document.getElementById("appVersion");
  if (!versionLabel) return;
  try {
    const response = await fetch("./version.json", { cache: "no-store" });
    if (!response.ok) throw new Error("Version file unavailable");
    const versionData = await response.json();
    const cacheVersion = versionData?.cache_version;
    if (typeof cacheVersion === "string" && cacheVersion.trim()) {
      const displayVersion = cacheVersion.replace(/^rigveda-/i, "");
      versionLabel.textContent = displayVersion;
      versionLabel.title = "App version " + displayVersion;
    }
  } catch (error) {
    console.warn("[App] Could not read app version:", error);
  }
})();

// Reserve space for the expanded fixed header so it never covers the
// first visible mantra. Keep the reader content stationary when the panel
// opens or closes while the user is already scrolled down.
function syncExpandedHeaderSpace() {
  if (!topbar) return;

  const headerHeight = parseFloat(
    getComputedStyle(document.documentElement)
      .getPropertyValue("--reader-header-height")
  ) || 0;
  const panelHeight = topbar.classList.contains("collapsed")
    ? 0
    : topbar.getBoundingClientRect().height;
  const nextHeight = headerHeight + panelHeight;
  const previousHeight = Number(
    document.documentElement.dataset.readerReservedHeight || headerHeight
  );
  const delta = nextHeight - previousHeight;

  document.documentElement.style.setProperty(
    "--reader-expanded-header-height",
    `${panelHeight}px`
  );
  document.documentElement.dataset.readerReservedHeight = String(nextHeight);

  // Changing the reserved space shifts document content. Compensate only
  // after scrolling so the mantra under the reader does not jump.
  if (Math.abs(delta) > 0.5 && window.scrollY > 0) {
    window.scrollBy(0, delta);
  }
}

if (topbar) {
  const headerSpaceObserver = new ResizeObserver(() => {
    requestAnimationFrame(syncExpandedHeaderSpace);
  });
  headerSpaceObserver.observe(topbar);
  window.addEventListener("resize", syncExpandedHeaderSpace, { passive: true });
  requestAnimationFrame(syncExpandedHeaderSpace);
}

const stickyHeader = document.querySelector(".sticky-topbar-head");

// Tap the pinned title row to reveal search/navigation when collapsed.
// Settings and other interactive controls retain their own click behaviour.
if (stickyHeader && topbar) {
  stickyHeader.addEventListener("click", (event) => {
    if (!topbar.classList.contains("collapsed")) return;
    if (event.target.closest("#settingsToggle, #readerSettingsPanel, a, button, select, input")) return;
    // Expanding changes the reserved header height and may adjust scrollY.
    // Ignore that programmatic scroll so the auto-collapse handler does not
    // immediately hide the search bar again.
    headerToggleLockUntil = Date.now() + 800;
    lastHeaderScrollY = window.scrollY;
    topbar.classList.remove("collapsed");
    requestAnimationFrame(() => {
      syncExpandedHeaderSpace();
      lastHeaderScrollY = window.scrollY;
    });
  });
}

// Collapse the expanded controls when the reader begins scrolling.
let lastHeaderScrollY = window.scrollY;
let headerToggleLockUntil = 0;

window.addEventListener("scroll", () => {
  const currentY = window.scrollY;
  const moved = Math.abs(currentY - lastHeaderScrollY);
  lastHeaderScrollY = currentY;

  if (moved < 2 || !topbar || topbar.classList.contains("collapsed")) return;
  // Keep the header expanded while the guided tour is pointing out controls.
  if (document.body.classList.contains("first-tour-active")) return;
  // Keep the full navigation/search header available on the Suktani list:
  // users need its existing share and navigation controls on this route.
  if (document.body.classList.contains("suktani-list-view")) return;
  if (Date.now() < headerToggleLockUntil) return;

  topbar.classList.add("collapsed");
}, { passive: true });


function syncHeaderFieldsFromCurrentPage() {
  const page = SUKTA_PAGES[CURRENT_PAGE_INDEX];
  if (!page) return;

  const jumpMode = document.getElementById("jumpMode")?.value || "rik";
  const jump1 = document.getElementById("jump1");
  const jump2 = document.getElementById("jump2");
  const jump3 = document.getElementById("jump3");

  if (!jump1 || !jump2 || !jump3) return;

  if (jumpMode === "rik") {
    jump1.value = String(page.mandala ?? 1);
    jump2.value = String(page.sukta ?? 1);
    jump3.value = "1";
  } else {
    const firstItem = page.items?.[0];
    jump1.value = String(firstItem?.ashtaka ?? 1);
    jump2.value = String(firstItem?.adhyaya ?? 1);
    // A zero/missing Varga in the current page metadata must not prefill
    // the navigation field; Varga numbering starts at 1.
    const currentVarga = Number(firstItem?.varga);
    jump3.value = String(Number.isInteger(currentVarga) && currentVarga > 0 ? currentVarga : 1);
  }
}

function formatStorageBytes(bytes) {
  const value = Number(bytes);
  if (!Number.isFinite(value) || value < 0) return "—";
  if (value < 1024 * 1024) return `${(value / 1024).toFixed(0)} KB`;
  if (value < 1024 * 1024 * 1024) return `${(value / (1024 * 1024)).toFixed(1)} MB`;
  return `${(value / (1024 * 1024 * 1024)).toFixed(2)} GB`;
}

async function refreshStorageUsage() {
  const output = document.getElementById("storageUsageValue");
  if (!output) return;
  const t = UI_TRANSLATIONS[CURRENT_UI_LANGUAGE] || UI_TRANSLATIONS.en;
  try {
    if (!navigator.storage?.estimate) throw new Error("Storage estimate unavailable");
    const estimate = await navigator.storage.estimate();
    if (typeof estimate.usage !== "number") throw new Error("Storage usage unavailable");
    output.textContent = typeof estimate.quota === "number"
      ? `${formatStorageBytes(estimate.usage)} / ${formatStorageBytes(estimate.quota)}`
      : formatStorageBytes(estimate.usage);
    output.title = t.storageUsage;
  } catch (error) {
    output.textContent = t.storageUnavailable;
    output.removeAttribute("title");
  }
}

async function clearAudioCache() {
  const t = UI_TRANSLATIONS[CURRENT_UI_LANGUAGE] || UI_TRANSLATIONS.en;
  if (!window.confirm(t.confirmClearAudioCache)) return;
  const button = document.getElementById("clearAudioCacheBtn");
  if (button) button.disabled = true;
  try {
    if ("caches" in window) await caches.delete("rigveda-audio-v1");
    await refreshStorageUsage();
  } catch (error) {
    console.error("[Audio] Could not clear audio cache:", error);
    setStatus("Could not clear audio cache. Please try again.");
  } finally {
    if (button) button.disabled = false;
  }
}

async function clearCachedData() {
  const t = UI_TRANSLATIONS[CURRENT_UI_LANGUAGE] || UI_TRANSLATIONS.en;
  if (!window.confirm(t.confirmClearCachedData)) return;

  const button = document.getElementById("clearCachedDataBtn");
  if (button) button.disabled = true;

  try {
    const clearInPage = async () => {
      if (!("caches" in window)) return;
      const dataFilePattern = /(?:^|\/)(?:rigveda(?:_kannada|_telugu)?\.json|suktas\.json|audio\.json)$/;
      for (const cacheName of await caches.keys()) {
        const cache = await caches.open(cacheName);
        for (const request of await cache.keys()) {
          if (dataFilePattern.test(new URL(request.url).pathname)) {
            await cache.delete(request);
          }
        }
      }
    };

    const controller = navigator.serviceWorker?.controller;
    if (controller) {
      await new Promise((resolve, reject) => {
        const timeout = window.setTimeout(() => {
          navigator.serviceWorker.removeEventListener("message", onMessage);
          clearInPage().then(resolve, reject);
        }, 8000);
        const onMessage = (event) => {
          if (event.data?.type !== "DATA_CACHE_CLEARED") return;
          window.clearTimeout(timeout);
          navigator.serviceWorker.removeEventListener("message", onMessage);
          resolve();
        };
        navigator.serviceWorker.addEventListener("message", onMessage);
        controller.postMessage({ type: "CLEAR_DATA_CACHE" });
      });
    } else {
      await clearInPage();
    }

    // Drop the in-memory copies as well; preserve all user preferences in localStorage.
    Object.keys(DATA_CACHE).forEach((key) => delete DATA_CACHE[key]);
    SUKTA_COLLECTIONS = [];
    ENTRIES = [];
    SUKTA_PAGES = [];
    RIK_INDEX.clear();
    ASHTAKA_INDEX.clear();
    PAGE_INDEX.clear();
    ADHYAYA_DROPDOWN_CACHE.clear();
    if (searchWorker) searchWorker.terminate();
    searchWorker = null;
    searchWorkerReady = null;
    searchWorkerPending.clear();

    window.location.reload();
  } catch (error) {
    console.error("[Cache] Could not clear cached data:", error);
    if (button) button.disabled = false;
    setStatus("Could not clear cached data. Please try again.");
  }
}

async function loadData(script = CURRENT_SCRIPT) {
  try {
    await suktaCollectionsReady;
    await loadMantraAudioIndex();
    CURRENT_SCRIPT = script;

    setStatus(`Loading ${getScriptName(script)}...`);

    // Use already downloaded data if available
    if (DATA_CACHE[script]) {
      applyLoadedData(DATA_CACHE[script]);
      return;
    }

    const filename = DATA_FILES[script];

    if (!filename) {
      throw new Error(`Unknown script: ${script}`);
    }

    const res = await fetch(filename, { cache: "no-store" });

    if (!res.ok) {
      throw new Error(`HTTP ${res.status}`);
    }

    const data = await res.json();

    // Cache the downloaded dataset
    DATA_CACHE[script] = data;

    applyLoadedData(data);

  } catch (err) {
    setStatus(`Error: ${err.message}`);
    console.error(err);
  }
}

function applyLoadedData(data) {
  const indexStartedAt = performance.now();
  ENTRIES = flattenFlatRigvedaData(data);
  const suktasToggle = document.getElementById("suktasToggle");
  if (suktasToggle) suktasToggle.disabled = SUKTA_COLLECTIONS.length === 0 || ENTRIES.length === 0;
  SUKTA_PAGES = buildSuktaPages(ENTRIES);
  buildIndexes();
  logSearchPerf("main-thread index built", {
    entries: ENTRIES.length,
    milliseconds: Number((performance.now() - indexStartedAt).toFixed(2))
  });
  initializeSearchWorker();

  if (SUKTA_PAGES.length === 0) {
    setStatus("No data found");
    return;
  }

  populateFilterDropdowns();
  ADHYAYA_DROPDOWN_CACHE.clear();

  updateScriptFont();
  updatePadaToggleButton();
  updateJumpModeUI();

  const hasExplicitLocation = loadPageFromUrl();
  const restoredSuktaniRoute = restoreSuktaniRouteFromLocation();
  if (!restoredSuktaniRoute) {
    if (COLLECTION_LIST_OPEN) renderSuktaCollectionList(false);
    else if (CURRENT_COLLECTION_ID) renderSuktaCollectionReader(false);
    else renderBrowseMode();
    showContinueReadingIfAvailable();
    if (hasExplicitLocation) document.getElementById("continueReadingButton")?.setAttribute("hidden", "");
  }
}

function getScriptName(script) {
  switch (script) {
    case "kannada":
      return "Kannada";
    case "telugu":
      return "Telugu";
    default:
      return "Devanagari";
  }
}


function setStatus(message) {
  const status = document.getElementById("status");
  if (status) status.textContent = message;
}

function flattenFlatRigvedaData(data) {
  const entries = [];

  for (const [ref, value] of Object.entries(data || {})) {
    const rikNum = String(value?.rik_num ?? ref ?? "").trim();
    const ashtakaRef = String(value?.ashtaka_ref ?? "").trim();
    const anuvakaRef = String(value?.anuvaka_ref ?? "").trim();

    const text = String(
      value?.text ??
      value?.samh_dev_acc ??
      ""
    ).trim();

    const padaPatha = String(
      value?.pada_dev_acc ??
      value?.pada_patha ??
      ""
    ).trim();

    const isParishishta = value?.is_parishisht === true;
    const rikParsed = isParishishta
      ? { mandala: null, sukta: null, mantra: null }
      : parseRikRef(rikNum);
    const isKhanda = value?.is_khanda === true;
    // Parishishta entries deliberately have no Ashtaka/Adhyaya/Varga metadata.
    const ashtakaParsed = isParishishta
      ? { ashtaka: null, adhyaya: null, varga: null, richa: null }
      : parseAshtakaRef(ashtakaRef);

    entries.push(makeEntryObject({
      ref: rikNum || String(ref),
      rikNum,
      ashtakaRef,
      anuvakaRef,
      text,
      padaPatha,
      audio: String(MANTRA_AUDIO_PATHS[rikNum || String(ref)] ?? "").trim(),

      mandala: rikParsed.mandala,
      sukta: rikParsed.sukta,
      mantra: rikParsed.mantra,

      ashtaka: ashtakaParsed.ashtaka,
      adhyaya: ashtakaParsed.adhyaya,
      varga: ashtakaParsed.varga,
      ashtakaRicha: ashtakaParsed.richa,
      is_khanda: isKhanda,
      is_parishisht: isParishishta,
      parishisht_after: isParishishta ? String(value?.parishisht_after ?? "").trim() : "",
      parishisht_title: isParishishta ? String(value?.parishisht_title ?? "").trim() : "",
      entryId: rikParsed.mantra ?? 0,
    }));
  }

  entries.sort((a, b) => {
    if ((a.mandala ?? Infinity) !== (b.mandala ?? Infinity)) {
      return (a.mandala ?? Infinity) - (b.mandala ?? Infinity);
    }
    if ((a.sukta ?? Infinity) !== (b.sukta ?? Infinity)) {
      return (a.sukta ?? Infinity) - (b.sukta ?? Infinity);
    }
    return (a.mantra ?? Infinity) - (b.mantra ?? Infinity);
  });

  return entries;
}

function makeEntryObject({
  ref,
  rikNum,
  ashtakaRef,
  anuvakaRef,
  text,
  padaPatha,
  audio,
  mandala,
  sukta,
  mantra,
  ashtaka,
  adhyaya,
  varga,
  ashtakaRicha,
  is_khanda,
  is_parishisht,
  parishisht_after,
  parishisht_title,
  entryId
}) {
  // Search index is always built from the Devanagari form, so every
  // display script (and every query script) shares one index.
  const searchRef = normalizeForSearch(ref);
  const searchText = normalizeForSearch(toDevanagari(text));
  const latinRef = normalizeLatinQuery(ref);
  const latinText = transliterateForSearch(toDevanagari(text));

  return {
    ref,
    rikNum,
    ashtakaRef,
    anuvakaRef,
    text,
    padaPatha,
    audio,

    mandala,
    sukta,
    mantra,

    ashtaka,
    adhyaya,
    varga,
    ashtakaRicha,
    is_khanda,
    is_parishisht,
    parishisht_after,
    parishisht_title,

    entryId,

    searchRef,
    searchText,
    compactRef: compactForSearch(searchRef),
    compactText: compactForSearch(searchText),

    latinRef,
    latinText,
    compactLatinRef: compactForSearch(latinRef),
    compactLatinText: compactForSearch(latinText),
  };
}

function parseRikRef(ref) {
  const m = String(ref ?? "").match(/^(\d+)\.(\d+)\.(\d+)$/);
  if (!m) {
    return {
      mandala: null,
      sukta: null,
      mantra: null,
    };
  }

  return {
    mandala: Number(m[1]),
    sukta: Number(m[2]),
    mantra: Number(m[3]),
  };
}

function parseAshtakaRef(ref) {
  const m = String(ref ?? "").match(/^(\d+)\.(\d+)\.(\d+)\.(\d+)$/);
  if (!m) {
    return {
      ashtaka: null,
      adhyaya: null,
      varga: null,
      richa: null,
    };
  }

  return {
    ashtaka: Number(m[1]),
    adhyaya: Number(m[2]),
    varga: Number(m[3]),
    richa: Number(m[4]),
  };
}

function buildSuktaPages(entries) {
  const map = new Map();

  // Parishishta entries are rendered as their own anchored sections, never
  // grouped into the preceding canonical Sukta.
  for (const item of entries) {
    if (item.is_parishisht) continue;
    const key = `${item.mandala}-${item.sukta}`;

    if (!map.has(key)) {
      map.set(key, {
        key,
        mandala: item.mandala,
        sukta: item.sukta,
        items: [],
      });
    }

    map.get(key).items.push(item);
  }

  const pages = [...map.values()];

  pages.sort((a, b) => {
    if ((a.mandala ?? Infinity) !== (b.mandala ?? Infinity)) {
      return (a.mandala ?? Infinity) - (b.mandala ?? Infinity);
    }
    return (a.sukta ?? Infinity) - (b.sukta ?? Infinity);
  });

  for (const page of pages) {
    page.items.sort((a, b) => (a.mantra ?? Infinity) - (b.mantra ?? Infinity));
  }

  return pages;
}

function buildIndexes() {
  RIK_INDEX = new Map();
  ASHTAKA_INDEX = new Map();
  PAGE_INDEX = new Map();

  for (const item of ENTRIES) {
    if (item.rikNum) {
      RIK_INDEX.set(normalizeDotRef(item.rikNum), item);
    }
    if (item.ashtakaRef && !item.is_parishisht) {
      ASHTAKA_INDEX.set(normalizeDotRef(item.ashtakaRef), item);
    }
  }

  SUKTA_PAGES.forEach((page, index) => {
    PAGE_INDEX.set(`${page.mandala}-${page.sukta}`, index);
  });
}

function populateFilterDropdowns() {
  const ashtakaSet = new Set();
  const mandalaSet = new Set();
  const adhyayaByAshtaka = new Map();

  for (const entry of ENTRIES) {
    if (entry.ashtaka) {
      ashtakaSet.add(entry.ashtaka);
      if (!adhyayaByAshtaka.has(entry.ashtaka)) {
        adhyayaByAshtaka.set(entry.ashtaka, new Set());
      }
      if (entry.adhyaya) {
        adhyayaByAshtaka.get(entry.ashtaka).add(entry.adhyaya);
      }
    }
    if (entry.mandala) {
      mandalaSet.add(entry.mandala);
    }
  }

  const ashtakaSelect = document.getElementById("filterAshtaka");
  const ashtakaValues = Array.from(ashtakaSet).sort((a, b) => a - b);
  for (const val of ashtakaValues) {
    const option = document.createElement("option");
    option.value = val;
    option.textContent = val;
    ashtakaSelect.appendChild(option);
  }

  const mandalaSelect = document.getElementById("filterMandala");
  const mandalaValues = Array.from(mandalaSet).sort((a, b) => a - b);
  for (const val of mandalaValues) {
    const option = document.createElement("option");
    option.value = val;
    option.textContent = val;
    mandalaSelect.appendChild(option);
  }

  window.ADHYAYA_BY_ASHTAKA = adhyayaByAshtaka;
}

function populateAdhyayaDropdown(ashtaka) {
  const adhyayaSelect = document.getElementById("filterAdhyaya");
  if (!adhyayaSelect) return;
  const t = UI_TRANSLATIONS[CURRENT_UI_LANGUAGE] || UI_TRANSLATIONS.en;
  const allOption = '<option value="">' + t.all + '</option>';
  if (!ashtaka || !window.ADHYAYA_BY_ASHTAKA) { adhyayaSelect.innerHTML = allOption; return; }
  const values = window.ADHYAYA_BY_ASHTAKA.get(Number(ashtaka));
  if (!values) { adhyayaSelect.innerHTML = allOption; return; }
  const sortedValues = Array.from(values).sort((x, y) => x - y);
  adhyayaSelect.innerHTML = allOption + sortedValues.map((value) => '<option value="' + value + '">' + value + '</option>').join("");
}

function filterSearchResults(results) {
  if (!CURRENT_FILTERS.ashtaka && !CURRENT_FILTERS.adhyaya && !CURRENT_FILTERS.mandala) {
    return results;
  }

  return results.filter((item) => {
    if (CURRENT_FILTERS.ashtaka && Number(item.ashtaka) !== Number(CURRENT_FILTERS.ashtaka)) {
      return false;
    }
    if (CURRENT_FILTERS.adhyaya && Number(item.adhyaya) !== Number(CURRENT_FILTERS.adhyaya)) {
      return false;
    }
    if (CURRENT_FILTERS.mandala && Number(item.mandala) !== Number(CURRENT_FILTERS.mandala)) {
      return false;
    }
    return true;
  });
}

function updateFilterButton() {
  const btn = document.getElementById("filterBtn");
  if (!btn) return;
  const count = Object.values(CURRENT_FILTERS).filter(v => v !== "").length;
  const t = UI_TRANSLATIONS[CURRENT_UI_LANGUAGE] || UI_TRANSLATIONS.en;
  if (count > 0) {
    btn.classList.add("active");
    btn.setAttribute("data-count", count);
    btn.textContent = t.filter + " (" + count + ")";
  } else {
    btn.classList.remove("active");
    btn.removeAttribute("data-count");
    btn.textContent = t.filter;
  }
}

function setupFilterModal() {
  const filterBtn = document.getElementById("filterBtn");
  const filterModal = document.getElementById("filterModal");
  const closeBtn = document.getElementById("closeFilterModal");
  const applyBtn = document.getElementById("applyFiltersBtn");
  const clearBtn = document.getElementById("clearFiltersBtn");
  const ashtakaSelect = document.getElementById("filterAshtaka");

  filterBtn.addEventListener("click", () => {
    filterModal.classList.remove("hidden");
  });

  closeBtn.addEventListener("click", () => {
    filterModal.classList.add("hidden");
  });

  filterModal.addEventListener("click", (e) => {
    if (e.target === filterModal) {
      filterModal.classList.add("hidden");
    }
  });

  ashtakaSelect.addEventListener("change", (e) => {
    const adhyayaSelect = document.getElementById("filterAdhyaya");
    if (e.target.value) {
      adhyayaSelect.disabled = false;
      populateAdhyayaDropdown(e.target.value);
      adhyayaSelect.value = "";
    } else {
      adhyayaSelect.disabled = true;
      adhyayaSelect.innerHTML = '<option value="">All</option>';
    }
  });

  applyBtn.addEventListener("click", () => {
    CURRENT_FILTERS.ashtaka = document.getElementById("filterAshtaka").value;
    CURRENT_FILTERS.adhyaya = document.getElementById("filterAdhyaya").value;
    CURRENT_FILTERS.mandala = document.getElementById("filterMandala").value;

    updateFilterButton();
    filterModal.classList.add("hidden");

    const search = document.getElementById("search");
    const rawQuery = search ? search.value.trim() : "";

    if (rawQuery && LAST_SEARCH_RESULTS.length > 0) {
      const filteredResults = filterSearchResults(LAST_SEARCH_RESULTS);
      renderSearchMode(rawQuery, LAST_SEARCH_MODE, filteredResults);
    }
  });

  clearBtn.addEventListener("click", () => {
    document.getElementById("filterAshtaka").value = "";
    document.getElementById("filterAdhyaya").value = "";
    document.getElementById("filterAdhyaya").disabled = true;
    document.getElementById("filterMandala").value = "";

    CURRENT_FILTERS.ashtaka = "";
    CURRENT_FILTERS.adhyaya = "";
    CURRENT_FILTERS.mandala = "";

    updateFilterButton();
    filterModal.classList.add("hidden");

    const search = document.getElementById("search");
    const rawQuery = search ? search.value.trim() : "";

    if (rawQuery && LAST_SEARCH_RESULTS.length > 0) {
      renderSearchMode(rawQuery, LAST_SEARCH_MODE, LAST_SEARCH_RESULTS);
    }
  });
}

// Helper function to populate data-lists with options up to max limit
function populateDatalist(datalistId, maxLimit) {
  const datalistElement = document.getElementById(datalistId);
  if (!datalistElement) return;
  datalistElement.innerHTML = '';
  for (let i = 1; i <= maxLimit; i++) {
    const option = document.createElement('option');
    option.value = i;
    datalistElement.appendChild(option);
  }
}
function updateScriptFont() {
  document.body.classList.remove(
    "script-devanagari",
    "script-kannada",
    "script-telugu"
  );

  document.body.classList.add(`script-${CURRENT_SCRIPT}`);
}
// Shared controller for small floating menus/popovers. On mobile it portals
// the panel to body and adds a dismissible backdrop so header overflow cannot
// clip it. Reuse this for future anchored floating menus.
function createFloatingOverlayController({ trigger, panel, mediaQuery = "(max-width: 600px)" }) {
  const mobile = window.matchMedia(mediaQuery);
  const home = panel.parentNode;
  const placeholder = document.createComment("floating-overlay-placeholder");
  home.insertBefore(placeholder, panel);
  let backdrop = null;

  const positionPanel = () => {
    if (!mobile.matches || panel.parentNode !== document.body) return;
    const triggerRect = trigger.getBoundingClientRect();
    const panelHeight = panel.getBoundingClientRect().height;
    const below = triggerRect.bottom + 8;
    const top = below + panelHeight <= window.innerHeight - 12
      ? below
      : Math.max(12, triggerRect.top - panelHeight - 8);
    panel.style.top = `${top}px`;
  };

  const open = () => {
    if (mobile.matches) {
      backdrop = document.createElement("div");
      backdrop.className = "floating-overlay-backdrop";
      backdrop.addEventListener("click", close);
      document.body.appendChild(backdrop);
      document.body.appendChild(panel);
      panel.classList.add("floating-overlay-panel");
    }
    panel.classList.remove("hidden");
    trigger.setAttribute("aria-expanded", "true");
    positionPanel();
    window.addEventListener("resize", positionPanel);
    window.addEventListener("scroll", positionPanel, true);
  };

  const close = () => {
    panel.classList.add("hidden");
    panel.classList.remove("floating-overlay-panel");
    panel.style.removeProperty("top");
    if (placeholder.parentNode && panel.parentNode !== home) {
      placeholder.parentNode.insertBefore(panel, placeholder.nextSibling);
    }
    if (backdrop) {
      backdrop.remove();
      backdrop = null;
    }
    trigger.setAttribute("aria-expanded", "false");
    window.removeEventListener("resize", positionPanel);
    window.removeEventListener("scroll", positionPanel, true);
  };

  const toggle = () => panel.classList.contains("hidden") ? open() : close();
  document.addEventListener("keydown", event => {
    if (event.key === "Escape" && !panel.classList.contains("hidden")) close();
  });
  mobile.addEventListener("change", close);
  document.addEventListener("click", event => {
    if (!panel.classList.contains("hidden") &&
        !panel.contains(event.target) && !trigger.contains(event.target)) close();
  });

  return { open, close, toggle };
}

function bindEvents() {
  setupFilterModal();
  const uiLanguageSelect = document.getElementById("uiLanguageSelect");
  if (uiLanguageSelect) {
    uiLanguageSelect.value = CURRENT_UI_LANGUAGE;
    uiLanguageSelect.addEventListener("change", (event) => {
      CURRENT_UI_LANGUAGE = UI_TRANSLATIONS[event.target.value] ? event.target.value : "mr";
      localStorage.setItem("rigvedaUiLanguage", CURRENT_UI_LANGUAGE);
      applyUiLanguage();
      if (COLLECTION_LIST_OPEN) renderSuktaCollectionList(false);
      else if (CURRENT_COLLECTION_ID) renderSuktaCollectionReader(false);
    });
  }
  applyUiLanguage();
  const suktasToggle = document.getElementById("suktasToggle");
  suktasToggle?.addEventListener("click", () => {
    const searchInput = document.getElementById("search");
    if (searchInput) searchInput.value = "";
    if (searchDebounceTimer) clearTimeout(searchDebounceTimer);
    renderSuktaCollectionList();
    window.scrollTo({ top: 0, behavior: "smooth" });
  });

  loadReaderPreferences();
  const autoScrollInterval = document.getElementById("autoScrollInterval");
  if (autoScrollInterval) {
    const savedInterval = localStorage.getItem("rigvedaScrollInterval");
    if (savedInterval) {
      const seconds = Number(savedInterval) > 10 ? Number(savedInterval) / 1000 : Number(savedInterval);
      if (seconds >= 2 && seconds <= 20) autoScrollInterval.value = String(seconds);
    }
    updateReaderControlLabels();
    autoScrollInterval.addEventListener("input", updateReaderControlLabels);
    autoScrollInterval.addEventListener("change", () => {
      localStorage.setItem("rigvedaScrollInterval", String(Number(autoScrollInterval.value) * 1000));
      if (autoScrollTimer !== null) startAutoScroll();
    });
  }
  const audioPlaybackSpeed = document.getElementById("audioPlaybackSpeed");
  if (audioPlaybackSpeed) {
    const savedSpeed = Number(localStorage.getItem("rigvedaAudioPlaybackSpeed") || "1");
    audioPlaybackSpeed.value = String(Math.min(3, Math.max(0.75, savedSpeed)));
    updateReaderControlLabels();
    audioPlaybackSpeed.addEventListener("input", () => {
      const speed = Number(audioPlaybackSpeed.value);
      updateReaderControlLabels();
      localStorage.setItem("rigvedaAudioPlaybackSpeed", String(speed));
      [mantraAudioPlayer, standbyMantraAudioPlayer].forEach(player => { if (player) { player.defaultPlaybackRate = speed; player.playbackRate = speed; } });
    });
  }
  const readerFontSize = document.getElementById("readerFontSize");
  readerFontSize?.addEventListener("input", () => applyReaderFontSize(readerFontSize.value, true));
  const readerTheme = document.getElementById("readerTheme");
  readerTheme?.addEventListener("change", () => applyReaderTheme(readerTheme.value, true));
  const seriousReadingModeToggle = document.getElementById("seriousReadingModeToggle");
  seriousReadingModeToggle?.addEventListener("change", () => applySeriousReadingMode(seriousReadingModeToggle.checked, true));
  document.getElementById("continueReadingButton")?.addEventListener("click", continueReading);

  const showLinkedSuktaniToggle = document.getElementById("showLinkedSuktaniToggle");
  if (showLinkedSuktaniToggle) {
    // One-time migration: enable linked Suktani for existing installations,
    // then preserve each user's choice on subsequent visits.
    const linkedSuktaniDefaultVersion = "rigveda-ग्मा 9";
    if (localStorage.getItem("rigvedaLinkedSuktaniDefaultVersion") !== linkedSuktaniDefaultVersion) {
      localStorage.setItem("rigvedaShowLinkedSuktani", "true");
      localStorage.setItem("rigvedaLinkedSuktaniDefaultVersion", linkedSuktaniDefaultVersion);
    }
    const showLinkedSuktani = localStorage.getItem("rigvedaShowLinkedSuktani") === "true";
    showLinkedSuktaniToggle.checked = showLinkedSuktani;
    document.body.classList.toggle("show-linked-suktani", showLinkedSuktani);
    showLinkedSuktaniToggle.addEventListener("change", () => {
      const enabled = showLinkedSuktaniToggle.checked;
      localStorage.setItem("rigvedaShowLinkedSuktani", String(enabled));
      document.body.classList.toggle("show-linked-suktani", enabled);
    });
  }

  const showSuktaMetadataToggle = document.getElementById("showSuktaMetadataToggle");
  if (showSuktaMetadataToggle) {
    const storedPreference = localStorage.getItem("rigvedaShowSuktaMetadata");
    const showSuktaMetadata = storedPreference === null ? true : storedPreference === "true";
    showSuktaMetadataToggle.checked = showSuktaMetadata;
    document.body.classList.toggle("show-reader-sukta-metadata", showSuktaMetadata);
    showSuktaMetadataToggle.addEventListener("change", () => {
      const enabled = showSuktaMetadataToggle.checked;
      localStorage.setItem("rigvedaShowSuktaMetadata", String(enabled));
      document.body.classList.toggle("show-reader-sukta-metadata", enabled);
    });
  }

  document.getElementById("clearCachedDataBtn")?.addEventListener("click", clearCachedData);
  document.getElementById("clearAudioCacheBtn")?.addEventListener("click", clearAudioCache);
  refreshStorageUsage();

  const settingsToggle = document.getElementById("settingsToggle");
  const settingsPanel = document.getElementById("readerSettingsPanel");
  const settingsClose = document.getElementById("settingsClose");
  const closeReaderSettings = () => {
    settingsPanel?.classList.add("hidden");
    settingsToggle?.setAttribute("aria-expanded", "false");
  };
  settingsToggle?.addEventListener("click", () => {
    const opening = settingsPanel?.classList.contains("hidden");
    settingsPanel?.classList.toggle("hidden", !opening);
    if (opening) refreshStorageUsage();
    settingsToggle.setAttribute("aria-expanded", String(Boolean(opening)));
  });
  settingsClose?.addEventListener("click", closeReaderSettings);
  document.addEventListener("keydown", event => {
    if (event.key === "Escape") closeReaderSettings();
  });

  const scriptSelect = document.getElementById("scriptSelect");

if (scriptSelect) {
  // Restore the previously selected script when the reader is reopened.
  scriptSelect.value = CURRENT_SCRIPT;
  scriptSelect.addEventListener("change", async (e) => {
    const newScript = e.target.value;

    if (!DATA_FILES[newScript]) return;

    CURRENT_SCRIPT = newScript;

    localStorage.setItem("rigvedaScript", newScript);

    await loadData(newScript);
  });
}
const shareBtn = document.getElementById("shareBtn");

if (shareBtn) {
  shareBtn.addEventListener("click", shareCurrentSukta);
}
  const search = document.getElementById("search");

  // Keep the navigation control in the search row on narrow screens.
  const searchCloseBtn = document.getElementById("searchCloseBtn");
  if (search) {
    search.addEventListener("focus", () => document.body.classList.add("search-active"));
    search.addEventListener("keydown", (event) => {
      if (event.key === "Escape") closeSearchMode();
    });
  }
  function closeSearchMode() {
    document.body.classList.remove("search-active");
    if (search) {
      search.value = "";
      search.blur();
    }
    if (searchDebounceTimer) clearTimeout(searchDebounceTimer);
    renderBrowseMode();
  }
  if (searchCloseBtn) searchCloseBtn.addEventListener("click", closeSearchMode);

  if (search) {
    search.addEventListener("input", (e) => {
      const rawQuery = e.target.value.trim();

      if (searchDebounceTimer) {
        clearTimeout(searchDebounceTimer);
      }

      if (!rawQuery) {
        renderBrowseMode();
        return;
      }

      setStatus("Waiting for typing to stop...");

      searchDebounceTimer = setTimeout(() => {
        onSearchInput(e);
      }, 300);
    });
  }

  const prevTop = document.getElementById("prevTop");
  const nextTop = document.getElementById("nextTop");
  const prevBottom = document.getElementById("prevBottom");
  const nextBottom = document.getElementById("nextBottom");

  if (prevTop) prevTop.addEventListener("click", () => goToPage(CURRENT_PAGE_INDEX - 1));
  if (nextTop) nextTop.addEventListener("click", () => goToPage(CURRENT_PAGE_INDEX + 1));
  if (prevBottom) prevBottom.addEventListener("click", () => goToPage(CURRENT_PAGE_INDEX - 1));
  if (nextBottom) nextBottom.addEventListener("click", () => goToPage(CURRENT_PAGE_INDEX + 1));

  const togglePadaBtn = document.getElementById("togglePadaBtn");
  if (togglePadaBtn) {
    togglePadaBtn.checked = SHOW_PADA_PATHA;
    togglePadaBtn.addEventListener("change", () => {
      SHOW_PADA_PATHA = togglePadaBtn.checked;
      localStorage.setItem("rigvedaShowPadaPatha", String(SHOW_PADA_PATHA));
      updatePadaToggleButton();

      // Keep the current Suktani route when toggling Padapatha. These
      // collection views are independent of the main Samhita browse/search
      // renderer, which clears the active collection route.
      const scrollY = window.scrollY;
      if (document.body.classList.contains("suktani-reader-view") && CURRENT_COLLECTION_ID) {
        renderSuktaCollectionReader(false);
      } else if (document.body.classList.contains("suktani-list-view") || COLLECTION_LIST_OPEN) {
        renderSuktaCollectionList(false);
      } else {
        const search = document.getElementById("search");
        const rawQuery = search ? search.value.trim() : "";

        if (rawQuery && LAST_SEARCH_RESULTS.length > 0) {
          const filteredResults = filterSearchResults(LAST_SEARCH_RESULTS);
          renderSearchMode(rawQuery, LAST_SEARCH_MODE, filteredResults);
        } else {
          renderBrowseMode();
        }
      }
      // Re-rendering replaces the reader DOM; retain the reader's position.
      requestAnimationFrame(() => window.scrollTo({ top: scrollY, behavior: "instant" }));
    });
  }

  const navigationToggle = document.getElementById("navigationToggle");
  const jumpNavigationPanel = document.getElementById("jumpNavigationPanel");
  const floatingJumpToggle = document.getElementById("floatingJumpToggle");
  if (floatingJumpToggle && topbar && navigationToggle && jumpNavigationPanel) {
    floatingJumpToggle.addEventListener("click", () => {
      // Lock auto-collapse BEFORE changing the header. Expanding the collapsed
      // topbar changes its layout and can emit a scroll event on mobile.
      headerToggleLockUntil = Date.now() + 1400;
      lastHeaderScrollY = window.scrollY;

      topbar.classList.remove("collapsed");
      headerToggle?.setAttribute("aria-expanded", "true");
      headerToggle?.setAttribute("aria-label", "Hide header");

      // Open the panel idempotently instead of clicking the toggle. The
      // toggle's aria state and the panel's hidden class can become out of
      // sync after a collapse/re-render; a synthetic toggle click could then
      // close the panel instead of opening it.
      navigationToggle.setAttribute("aria-expanded", "true");
      const language = UI_TRANSLATIONS[CURRENT_UI_LANGUAGE] ? CURRENT_UI_LANGUAGE : "mr";
      const toggleLabel = UI_TRANSLATIONS[language].go;
      const label = navigationToggle.querySelector("#navigationToggleLabel");
      if (label) label.textContent = toggleLabel;
      navigationToggle.setAttribute("aria-label", toggleLabel);
      jumpNavigationPanel.classList.remove("hidden");

      const isMobileNavigation = window.matchMedia("(max-width: 600px)").matches;
      requestAnimationFrame(() => {
        if (isMobileNavigation) {
          // Recalculate after the collapsed header starts expanding so the
          // floating panel is anchored below the now-visible search toolbar.
          const searchToolbar = topbar.querySelector(".search-toolbar");
          const searchBottom = searchToolbar?.getBoundingClientRect().bottom;
          const headerHeight = parseFloat(
            getComputedStyle(document.documentElement)
              .getPropertyValue("--reader-header-height")
          ) || 0;
          const panelTop = Math.max(
            headerHeight + 8,
            (Number.isFinite(searchBottom) ? searchBottom : headerHeight + 50) + 8
          );
          document.documentElement.style.setProperty(
            "--mobile-navigation-panel-top",
            `${panelTop}px`
          );
        } else {
          syncExpandedHeaderSpace();
        }
        lastHeaderScrollY = window.scrollY;
      });

      floatingJumpToggle.setAttribute("aria-expanded", "true");
      setTimeout(() => floatingJumpToggle.setAttribute("aria-expanded", "false"), 700);
    });
  }
  const navigationPanelClose = document.getElementById("navigationPanelClose");
  if (navigationPanelClose && navigationToggle) {
    navigationPanelClose.addEventListener("click", () => navigationToggle.click());
  }

  if (navigationToggle && jumpNavigationPanel) {
    navigationToggle.addEventListener("click", () => {
      const isExpanded = navigationToggle.getAttribute("aria-expanded") === "true";
      navigationToggle.setAttribute("aria-expanded", String(!isExpanded));
      const language = UI_TRANSLATIONS[CURRENT_UI_LANGUAGE] ? CURRENT_UI_LANGUAGE : "mr";
      const toggleLabel = UI_TRANSLATIONS[language].go;
      const label = navigationToggle.querySelector("#navigationToggleLabel");
      if (label) label.textContent = toggleLabel;
      navigationToggle.setAttribute("aria-label", toggleLabel);
      jumpNavigationPanel.classList.toggle("hidden", isExpanded);
      const isMobileNavigation = window.matchMedia("(max-width: 600px)").matches;
      if (!isExpanded && isMobileNavigation) {
        // Anchor the overlay below the live search toolbar, leaving the
        // search field and filter controls accessible while navigating.
        const searchToolbar = topbar?.querySelector(".search-toolbar");
        const searchBottom = searchToolbar?.getBoundingClientRect().bottom;
        const headerHeight = parseFloat(
          getComputedStyle(document.documentElement)
            .getPropertyValue("--reader-header-height")
        ) || 0;
        const panelTop = Math.max(
          headerHeight + 8,
          (Number.isFinite(searchBottom) ? searchBottom : headerHeight + 50) + 8
        );
        document.documentElement.style.setProperty(
          "--mobile-navigation-panel-top",
          `${panelTop}px`
        );
      }
      // On mobile the panel floats below search and does not reserve header
      // space. Desktop keeps the original inline expansion behaviour.
      if (!isMobileNavigation) {
        requestAnimationFrame(syncExpandedHeaderSpace);
      }
    });
  }

  const jumpModeRik = document.getElementById("jumpModeRik");
  const jumpModeAshtaka = document.getElementById("jumpModeAshtaka");

  [[jumpModeRik, "rik"], [jumpModeAshtaka, "ashtaka"]].forEach(([button, mode]) => {
    if (!button) return;
    button.addEventListener("click", () => {
      const select = document.getElementById("jumpMode");
      if (!select || select.value === mode) return;
      select.value = mode;
      select.dispatchEvent(new Event("change", { bubbles: true }));
    });
  });

  const jumpMode = document.getElementById("jumpMode");
  if (jumpMode) {
    jumpMode.addEventListener("change", () => {
      updateJumpModeUI();
      syncHeaderFieldsFromCurrentPage();
      syncJumpModeTabs();
    });
  }

  const jumpGo = document.getElementById("jumpGo");
  if (jumpGo) {
    jumpGo.addEventListener("click", onJumpGo);
  }

  // Monitor alterations inside jump1 input to rebuild dynamic options of listJump2 immediately
  const jump1El = document.getElementById("jump1");
  if (jump1El) {
    jump1El.addEventListener("input", () => {
      const mode = document.getElementById("jumpMode")?.value || "rik";
      if (mode === "rik") {
        const v1 = parseInt(jump1El.value) || 1;
        populateDatalist("listJump2", rikSuktaMapping[v1] || 191);
      }
    });
  }

  const jumpInputs = ["jump1", "jump2", "jump3"];
  for (const id of jumpInputs) {
    const el = document.getElementById(id);
    if (!el) continue;
    
    el.addEventListener("keydown", (e) => {
      if (e.key === "Enter") {
        onJumpGo();
      }
    });

    // Automatically wipes value on element selection focus so the picker scrolls cleanly from start
    el.addEventListener("focus", function() {
      this.value = '';
    });
  }

}

function updatePadaToggleButton() {
  const toggle = document.getElementById("togglePadaBtn");
  if (toggle) toggle.checked = SHOW_PADA_PATHA;
}

function updateJumpModeUI() {
  const mode = document.getElementById("jumpMode")?.value || "rik";
  const jump1 = document.getElementById("jump1"), jump2 = document.getElementById("jump2"), jump3 = document.getElementById("jump3");
  const wrapperJump3 = document.getElementById("wrapperJump3");
  const lblJump1 = document.getElementById("lblJump1"), lblJump2 = document.getElementById("lblJump2"), lblJump3 = document.getElementById("lblJump3");
  if (!jump1 || !jump2 || !jump3) return;
  const t = UI_TRANSLATIONS[CURRENT_UI_LANGUAGE] || UI_TRANSLATIONS.en;
  const v1 = parseInt(jump1.value) || 1;
  if (mode === "rik") {
    if (lblJump1) lblJump1.textContent = t.mandalaLabel + ":";
    if (lblJump2) lblJump2.textContent = t.suktaLabel + ":";
    if (lblJump3) lblJump3.textContent = t.mantra + ":";
    jump1.placeholder = t.mandalaLabel; jump2.placeholder = t.suktaLabel; jump3.placeholder = t.mantra;
    populateDatalist("listJump1", 10); populateDatalist("listJump2", rikSuktaMapping[v1] || 191); populateDatalist("listJump3", MAX_MANTRA_FALLBACK);
    if (wrapperJump3) wrapperJump3.classList.add("hidden"); else jump3.classList.add("hidden");
  } else {
    if (lblJump1) lblJump1.textContent = t.ashtaka + ":";
    if (lblJump2) lblJump2.textContent = t.adhyaya + ":";
    if (lblJump3) lblJump3.textContent = t.varga + ":";
    jump1.placeholder = t.ashtaka; jump2.placeholder = t.adhyaya; jump3.placeholder = t.varga;
    populateDatalist("listJump1", 8); populateDatalist("listJump2", 8); populateDatalist("listJump3", 64);
    if (wrapperJump3) wrapperJump3.classList.remove("hidden"); else jump3.classList.remove("hidden");
  }
}

function onJumpGo() {
  const mode = document.getElementById("jumpMode")?.value || "rik";

  const v1 = document.getElementById("jump1")?.value.trim();
  const v2 = document.getElementById("jump2")?.value.trim();
  let v3 = document.getElementById("jump3")?.value.trim();

  if (mode === "rik") {
    if (!v1 || !v2) {
      setStatus("Please enter Mandala and Sukta.");
      return;
    }
    
    // Default to first mantra if omitted by interface configurations
    if (!v3) v3 = "1";

    const key = buildRikKey(v1, v2, v3);
    const entry = RIK_INDEX.get(key);

    if (!entry) {
      setStatus(`Not found: ${key}`);
      return;
    }

    closeJumpNavigationPanel();
    openEntryInContext(entry.ref);
    return;
  }

  // Varga defaults to the first section when the field is left blank.
  // The input focus handler clears fields to make datalist selection easier.
  if (!v3 || !Number.isInteger(Number(v3)) || Number(v3) < 1) {
    v3 = "1";
    const vargaInput = document.getElementById("jump3");
    if (vargaInput) vargaInput.value = v3;
  }

  if (!v1 || !v2) {
    setStatus("Please enter Ashtaka and Adhyaya.");
    return;
  }

  const key = buildAshtakaKey(v1, v2, v3, 1);
  const entry = ASHTAKA_INDEX.get(key);

  if (!entry) {
    setStatus(`Not found: ${key}`);
    return;
  }

  closeJumpNavigationPanel();
  openEntryInContext(entry.ref);
}

function closeJumpNavigationPanel() {
  const navigationToggle = document.getElementById("navigationToggle");
  if (navigationToggle?.getAttribute("aria-expanded") === "true") {
    navigationToggle.click();
  }
}

function buildRikKey(mandala, sukta, richa) {
  return [
    padInt(mandala, 2),
    padInt(sukta, 3),
    padInt(richa, 2)
  ].join(".");
}

function buildAshtakaKey(ashtaka, adhyaya, varga, richa) {
  return [
    String(Number(ashtaka)),
    String(Number(adhyaya)),
    padInt(varga, 2),
    padInt(richa, 2)
  ].join(".");
}

function normalizeDotRef(ref) {
  return String(ref ?? "").trim();
}

function padInt(value, width) {
  return String(Number(value)).padStart(width, "0");
}

async function onSearchInput(e) {
  const rawQuery = e.target.value.trim();

  if (!rawQuery) {
    LAST_SEARCH_RESULTS = [];
    LAST_SEARCH_MODE = null;
    LAST_SEARCH_QUERY = "";
    renderBrowseMode();
    return;
  }

  setStatus("Searching...");

  const searchStartedAt = performance.now();
  const { mode, results, perf } = await searchEntries(rawQuery);
  const currentQuery = document.getElementById("search")?.value.trim() || "";
  if (currentQuery !== rawQuery) return;
  logSearchPerf("query", {
    queryLength: rawQuery.length,
    mode,
    results: results.length,
    exactMs: Number((perf.exactMs || 0).toFixed(2)),
    compactMs: Number((perf.compactMs || 0).toFixed(2)),
    fuzzyMs: Number((perf.fuzzyMs || 0).toFixed(2)),
    worker: Boolean(perf.worker),
    totalMs: Number((performance.now() - searchStartedAt).toFixed(2))
  });
  LAST_SEARCH_RESULTS = results;
  LAST_SEARCH_MODE = mode;
  LAST_SEARCH_QUERY = rawQuery;

  const filteredResults = filterSearchResults(results);
  renderSearchMode(rawQuery, mode, filteredResults);
}

function goToPage(index) {
  if (index < 0 || index >= SUKTA_PAGES.length) return;

  CURRENT_PAGE_INDEX = index;
  updateUrlFromCurrentPage();

  syncHeaderFieldsFromCurrentPage();   // important
  renderBrowseMode();

  window.scrollTo({ top: 0, behavior: "smooth" });
}

function getParishishtaRef(value) {
  const label = String(value ?? "").trim();
  if (!label) return "";
  return /^parishisht-/i.test(label) ? label : `parishisht-${label}`;
}

function getSuktaCollectionsForEntry(item) {
  return SUKTA_COLLECTIONS.filter(collection =>
    (collection.sections || []).some(section => {
      if (section.parishisht != null) {
        return item.is_parishisht &&
          item.ref === getParishishtaRef(section.parishisht);
      }
      if (item.is_parishisht ||
          Number(section.mandala) !== Number(item.mandala) ||
          Number(section.sukta) !== Number(item.sukta)) return false;
      return !Array.isArray(section.mantras) ||
        section.mantras.length === 0 ||
        section.mantras.map(Number).includes(Number(item.mantra));
    })
  );
}

function openSuktaCollection(collection, targetRef = null) {
  if (!collection?.slug) return;
  CURRENT_COLLECTION_ID = collection.id;
  COLLECTION_LIST_OPEN = false;
  updateSuktaniUrl(collection.slug, false, targetRef);
  renderSuktaCollectionReader(false, targetRef);
}

function appendSuktaCollectionLinks(card, item) {
  const collections = getSuktaCollectionsForEntry(item)
    .filter(collection => collection.id !== CURRENT_COLLECTION_ID);
  if (!collections.length) return;

  const row = document.createElement("div");
  row.className = "mantra-collections";
  const label = document.createElement("span");
  label.className = "mantra-collections-label";
  label.textContent = (UI_TRANSLATIONS[CURRENT_UI_LANGUAGE] || UI_TRANSLATIONS.mr).collectionMembership;
  row.appendChild(label);

  for (const collection of collections) {
    if (!collection.slug) continue;
    const link = document.createElement("a");
    link.href = `${getSuktaniBasePath()}/suktani/${encodeURIComponent(collection.slug)}${item.ref ? `#ref=${encodeURIComponent(item.ref)}` : ""}`;
    link.textContent = getCollectionDisplayName(collection);
    link.addEventListener("click", event => {
      event.preventDefault();
      event.stopPropagation();
      openSuktaCollection(collection, item.ref);
    });
    row.appendChild(link);
  }
  if (row.querySelector("a")) card.appendChild(row);
}

let mantraAudioPlayer = null;
let standbyMantraAudioPlayer = null;
let standbyMantraAudioRef = null;
let mantraAudioQueue = [];
let mantraAudioQueueIndex = -1;
let activeAudioRef = null;

function attachMantraAudioPlayerEvents(player) {
  if (player.dataset.rigvedaAudioEventsAttached === "true") return;
  player.dataset.rigvedaAudioEventsAttached = "true";
  player.addEventListener("ended", () => {
    // Ignore the old player after the two-player handoff.
    if (player === mantraAudioPlayer) playNextMantraAudio();
  });
  player.addEventListener("play", updateMantraAudioButtons);
  player.addEventListener("pause", updateMantraAudioButtons);
}

function getMantraAudioPlayer() {
  if (!mantraAudioPlayer) {
    mantraAudioPlayer = new Audio();
    mantraAudioPlayer.preload = "auto";
    mantraAudioPlayer.playbackRate = 1;
    attachMantraAudioPlayerEvents(mantraAudioPlayer);
  }
  if (!standbyMantraAudioPlayer) {
    standbyMantraAudioPlayer = new Audio();
    standbyMantraAudioPlayer.preload = "auto";
    standbyMantraAudioPlayer.playbackRate = 1;
    attachMantraAudioPlayerEvents(standbyMantraAudioPlayer);
  }
  return mantraAudioPlayer;
}

function getSelectedMantraAudioSpeed() {
  const speedControl = document.getElementById("audioPlaybackSpeed");
  return Math.min(3, Math.max(0.75, Number(
    speedControl?.value || localStorage.getItem("rigvedaAudioPlaybackSpeed") || "1"
  )));
}

function applyMantraAudioSpeed(player) {
  const speed = getSelectedMantraAudioSpeed();
  player.defaultPlaybackRate = speed;
  player.playbackRate = speed;
}

function updateMantraAudioButtons() {
  document.querySelectorAll(".mantra-audio-button").forEach(button => {
    const isActive = button.dataset.audioRef === activeAudioRef;
    const isPlaying = isActive && mantraAudioPlayer && !mantraAudioPlayer.paused;
    button.textContent = isPlaying ? "Ⅱ" : "▶";
    button.setAttribute("aria-label", isPlaying ? "Pause mantra audio" : "Play mantra audio");
    button.title = isPlaying ? "Pause audio" : "Play mantra audio";
    button.classList.toggle("playing", isPlaying);
  });
}

function scrollToAudioMantra(item) {
  if (!item) return;
  const root = document.getElementById("results");
  if (!root) return;

  let card = Array.from(root.querySelectorAll(".mantra[data-ref]"))
    .find(candidate => candidate.dataset.ref === item.ref);

  // The Samhita reader loads Suktas progressively. Append only as far as
  // the playing mantra so audio can carry the reader forward without
  // rendering the entire remaining Samhita at once.
  if (!card && INFINITE_SCROLL_ACTIVE) {
    const targetPageIndex = SUKTA_PAGES.findIndex(page =>
      page.items?.some(entry => entry.ref === item.ref)
    );
    while (
      targetPageIndex >= 0 &&
      LOADED_LAST_PAGE_INDEX < targetPageIndex &&
      LOADED_LAST_PAGE_INDEX < SUKTA_PAGES.length - 1
    ) {
      appendSuktaSection(LOADED_LAST_PAGE_INDEX + 1, true);
    }
    card = Array.from(root.querySelectorAll(".mantra[data-ref]"))
      .find(candidate => candidate.dataset.ref === item.ref);
  }

  if (card) scrollToMantra(card);
}

function getMantraAudioQueue(item) {
  let entries;
  if (isSuktaCollectionReader()) {
    const collection = SUKTA_COLLECTIONS.find(candidate => candidate.id === CURRENT_COLLECTION_ID);
    entries = collection ? resolveSuktaCollectionEntries(collection) : [];
  } else {
    // The main reader follows the canonical Samhita order, not the current
    // search-result order or the curated Suktani ordering.
    entries = ENTRIES.filter(entry => !entry.is_parishisht);
  }
  const startIndex = entries.findIndex(entry => entry.ref === item.ref);
  if (startIndex < 0) return [];
  return entries.slice(startIndex).filter(entry => typeof entry.audio === "string" && entry.audio.trim());
}

async function prefetchMantraAudio(item) {
  if (!item || typeof item.audio !== "string" || !item.audio.trim()) return;
  const url = new URL(item.audio.trim(), AUDIO_BASE_URL).href;
  try {
    // Keep the dedicated offline cache warm in addition to the decoded
    // standby Audio element used for seamless queue transitions.
    const response = await fetch(url, { mode: "no-cors", cache: "no-store" });
    if (response.ok || response.type === "opaque") {
      const audioCache = await caches.open("rigveda-audio-v1");
      await audioCache.put(url, response.clone());
      refreshStorageUsage();
    }
  } catch (error) {
    console.warn("[Audio] Could not prefetch next mantra:", error);
  }
}

function clearStandbyMantraAudio() {
  if (!standbyMantraAudioPlayer) return;
  standbyMantraAudioPlayer.pause();
  standbyMantraAudioPlayer.removeAttribute("src");
  standbyMantraAudioPlayer.load();
  standbyMantraAudioRef = null;
}

function prepareStandbyMantraAudio(item) {
  if (!item || typeof item.audio !== "string" || !item.audio.trim()) {
    clearStandbyMantraAudio();
    return;
  }
  getMantraAudioPlayer();
  const url = new URL(item.audio.trim(), AUDIO_BASE_URL).href;
  if (standbyMantraAudioRef === item.ref && standbyMantraAudioPlayer.src === url) return;

  standbyMantraAudioPlayer.pause();
  standbyMantraAudioPlayer.src = url;
  applyMantraAudioSpeed(standbyMantraAudioPlayer);
  standbyMantraAudioRef = item.ref;
  standbyMantraAudioPlayer.load();
  // Browser media preload is best-effort; the next track is already assigned
  // to a separate element while the current mantra is still playing.
  prefetchMantraAudio(item);
}

function playNextMantraAudio() {
  mantraAudioQueueIndex += 1;
  const next = mantraAudioQueue[mantraAudioQueueIndex];
  if (!next) {
    activeAudioRef = null;
    mantraAudioQueue = [];
    mantraAudioQueueIndex = -1;
    if (mantraAudioPlayer) {
      mantraAudioPlayer.pause();
      mantraAudioPlayer.removeAttribute("src");
      mantraAudioPlayer.load();
    }
    clearStandbyMantraAudio();
    updateMantraAudioButtons();
    return;
  }

  getMantraAudioPlayer();
  activeAudioRef = next.ref;
  const expectedUrl = new URL(next.audio.trim(), AUDIO_BASE_URL).href;
  let player;

  if (standbyMantraAudioRef === next.ref && standbyMantraAudioPlayer.src === expectedUrl) {
    // Swap the already-loading/decoded standby element into the active slot.
    player = standbyMantraAudioPlayer;
    standbyMantraAudioPlayer = mantraAudioPlayer;
    mantraAudioPlayer = player;
    standbyMantraAudioRef = null;
  } else {
    player = mantraAudioPlayer;
    player.src = expectedUrl;
    player.load();
  }

  applyMantraAudioSpeed(player);
  updateMantraAudioButtons();

  // Immediately begin preparing the following mantra on the now-idle player.
  const upcomingAudio = mantraAudioQueue[mantraAudioQueueIndex + 1];
  prepareStandbyMantraAudio(upcomingAudio);

  player.play().then(() => {
    scrollToAudioMantra(next);
    updateMantraAudioButtons();
  }).catch(error => {
    console.warn("[Audio] Playback could not start:", error);
    activeAudioRef = null;
    mantraAudioQueue = [];
    mantraAudioQueueIndex = -1;
    clearStandbyMantraAudio();
    updateMantraAudioButtons();
  });
}

function handleMantraAudioClick(item, button) {
  const player = getMantraAudioPlayer();
  if (activeAudioRef === item.ref) {
    if (player.paused) {
      player.play().then(() => {
        const current = mantraAudioQueue[mantraAudioQueueIndex];
        scrollToAudioMantra(current);
        updateMantraAudioButtons();
      }).catch(console.warn);
    } else player.pause();
    updateMantraAudioButtons();
    return;
  }

  // Show the traditional-learning notice once, before the first playback.
  // The acknowledgement is local to this browser/device.
  const audioNoticeKey = "rigvedaAudioUsageNoticeAccepted";
  if (localStorage.getItem(audioNoticeKey) !== "true") {
    const notice = (UI_TRANSLATIONS[CURRENT_UI_LANGUAGE] || UI_TRANSLATIONS.mr).audioUsageNotice;
    if (!window.confirm(notice)) return;
    localStorage.setItem(audioNoticeKey, "true");
  }

  // A newly selected mantra starts a fresh queue and invalidates any old
  // standby source before loading the clicked track.
  clearStandbyMantraAudio();
  mantraAudioQueue = getMantraAudioQueue(item);
  mantraAudioQueueIndex = -1;
  if (!mantraAudioQueue.length) return;
  // Start with the clicked mantra even if earlier entries in the queue have
  // no audio; subsequent entries continue in the reader's appropriate order.
  playNextMantraAudio();
}

function buildMantraCard(item) {
  const card = document.createElement("div");
  const vdKey = `${item.mandala}.${item.sukta}.${item.mantra}`;
  const isVD = VASISHTHA_DVESHINI.has(vdKey);
  card.className =
  "mantra" +
  (item.is_khanda ? " khanda" : "") +
  (item.is_parishisht ? " parishishta" : "") +
  (isVD ? " vasishtha-dveshini" : "");
  
  card.setAttribute("data-ref", item.ref);
  const vargaKey = [item.ashtaka, item.adhyaya, item.varga].map(Number);
  card.dataset.vargaKey = !item.is_parishisht && vargaKey.every(value => Number.isInteger(value) && value > 0)
    ? vargaKey.join("-")
    : "";

  card.innerHTML = `
    <div class="ref mantra-reference">${formatMantraReference(item)}${isVD ? ' <span class="vd-badge">वसिष्ठ-द्वेषिणी</span>' : ""}
      ${item.is_khanda ? ' <span class="khanda-badge">| भगवत्कात्यायनविरचिता सर्वानुक्रमणी खण्ड</span>' : ""}
    </div>
    <div class="samhita-text">${escapeHtml(item.text)}</div>
    ${
      SHOW_PADA_PATHA && item.padaPatha
        ? `<div class="pada-patha">${escapeHtml(item.padaPatha)}</div>`
        : ""
    }
  `;

  if (typeof item.audio === "string" && item.audio.trim()) {
    const audioButton = document.createElement("button");
    audioButton.type = "button"; audioButton.className = "mantra-audio-button";
    audioButton.dataset.audioRef = item.ref; audioButton.textContent = "▶";
    audioButton.setAttribute("aria-label", "Play mantra audio"); audioButton.title = "Play mantra audio";
    audioButton.addEventListener("click", event => { event.preventDefault(); event.stopPropagation(); handleMantraAudioClick(item, audioButton); });
    card.insertBefore(audioButton, card.firstChild);
  }

  const refEl = card.querySelector(".ref");
  if (refEl) {
    refEl.style.cursor = "pointer";
    refEl.addEventListener("click", (e) => {
      e.stopPropagation();
      copyToClipboard(item.ref, refEl);
    });
  }

  const textEl = card.querySelector(".samhita-text");
  if (textEl) {
    textEl.style.cursor = "pointer";
    textEl.addEventListener("click", (e) => {
      e.stopPropagation();
      copyToClipboard(item.text, textEl);
    });
  }

  appendSuktaCollectionLinks(card, item);

  const padaEl = card.querySelector(".pada-patha");
  if (padaEl) {
    padaEl.style.cursor = "pointer";
    padaEl.addEventListener("click", (e) => {
      e.stopPropagation();
      copyToClipboard(item.padaPatha, padaEl);
    });
  }

  return card;
}

function appendReadingMantra(container, item, previousScope = container) {
  const inContainer = container.querySelectorAll(".mantra");
  const inPreviousScope = previousScope === container
    ? inContainer
    : previousScope.querySelectorAll(".mantra");
  const previous = inContainer.length
    ? inContainer[inContainer.length - 1]
    : inPreviousScope[inPreviousScope.length - 1];
  const card = buildMantraCard(item);
  const currentKey = card.dataset.vargaKey;
  if (
    previous &&
    !item.is_parishisht &&
    !previous.classList.contains("parishishta") &&
    currentKey &&
    previous.dataset.vargaKey &&
    currentKey !== previous.dataset.vargaKey
  ) {
    card.classList.add("varga-start");
  }
  container.appendChild(card);
  return card;
}

function appendSuktaSection(pageIndex, withDivider) {
  const page = SUKTA_PAGES[pageIndex];
  const root = document.getElementById("results");
  if (!page || !root) return;

  const section = document.createElement("section");
  section.className = "sukta-section";
  section.setAttribute("data-page-index", pageIndex);

  if (withDivider) {
    const divider = document.createElement("div");
    divider.className = "sukta-divider";
    section.appendChild(divider);
  }

  const metadataKey = `${page.mandala}.${page.sukta}`;
  const suktaMetadata = SUKTA_CHHANDA_METADATA[metadataKey];
  const appendSuktaMetadata = () => {
    if (!suktaMetadata?.text) return;
    const metadataElement = document.createElement("div");
    metadataElement.className = "reader-sukta-metadata";
    metadataElement.textContent = suktaMetadata.text;
    section.appendChild(metadataElement);
  };
  // In the Ashtaka/Adhyaya arrangement, a Khanda heading may precede
  // the first mantra. Keep the Sukta metadata below that heading.
  const firstMantraIndex = page.items.findIndex(item => !item.is_khanda);
  const metadataAfterKhanda = firstMantraIndex > 0;
  if (!metadataAfterKhanda) appendSuktaMetadata();

  const parishishtaByAnchor = new Map();
  for (const supplementary of ENTRIES) {
    if (!supplementary.is_parishisht || !supplementary.parishisht_after) continue;
    const label = String(supplementary.ref || "").replace(/\.\d+$/, "");
    const key = supplementary.parishisht_after;
    if (!parishishtaByAnchor.has(key)) parishishtaByAnchor.set(key, new Map());
    const groups = parishishtaByAnchor.get(key);
    if (!groups.has(label)) groups.set(label, []);
    groups.get(label).push(supplementary);
  }

  for (let itemIndex = 0; itemIndex < page.items.length; itemIndex++) {
    const item = page.items[itemIndex];
    appendReadingMantra(section, item, root);
    if (metadataAfterKhanda && itemIndex === firstMantraIndex - 1) {
      appendSuktaMetadata();
    }

    const parishishtaGroups = parishishtaByAnchor.get(item.ref) || new Map();
    for (const [label, supplementaryItems] of parishishtaGroups) {
      const parishishtaSection = document.createElement("section");
      parishishtaSection.className = "parishishta-section";
      const heading = document.createElement("div");
      heading.className = "parishishta-heading";
      const parishishtaNumber = getParishishtaNumber(label);
      const configuredTitle = supplementaryItems
        .map(item => String(item.parishisht_title || "").trim())
        .find(Boolean);
      heading.textContent = configuredTitle || `परिशिष्ट ${toScriptDigits(parishishtaNumber)}`;
      parishishtaSection.appendChild(heading);
      supplementaryItems.sort((a, b) => {
        const aNumber = Number(String(a.ref).split(".").pop());
        const bNumber = Number(String(b.ref).split(".").pop());
        return aNumber - bNumber;
      });
      for (const supplementary of supplementaryItems) {
        appendReadingMantra(parishishtaSection, supplementary, parishishtaSection);
      }
      section.appendChild(parishishtaSection);
    }
  }

  root.appendChild(section);
  LOADED_LAST_PAGE_INDEX = pageIndex;
}

// Infinite scroll: append the next sukta as the reader nears the end of
// what is loaded, and keep the page counter / URL in step with whichever
// sukta is under the top of the viewport.
const SCROLL_PRELOAD_PX = 800;

function fillIfNeeded() {
  if (!INFINITE_SCROLL_ACTIVE) return;
  const sentinel = document.getElementById("scrollSentinel");
  if (!sentinel) return;

  while (
    LOADED_LAST_PAGE_INDEX < SUKTA_PAGES.length - 1 &&
    sentinel.getBoundingClientRect().top < window.innerHeight + SCROLL_PRELOAD_PX
  ) {
    appendSuktaSection(LOADED_LAST_PAGE_INDEX + 1, true);
  }
}

function syncCurrentPageFromScroll() {
  if (!INFINITE_SCROLL_ACTIVE) return;

  const sections = document.querySelectorAll("#results > .sukta-section");
  if (sections.length < 2) return;

  const stickyHeader = document.querySelector(".sticky-topbar-head");
  const probe = (stickyHeader ? stickyHeader.getBoundingClientRect().bottom : 0) + 40;
  let active = sections[0];
  for (const sec of sections) {
    if (sec.getBoundingClientRect().top <= probe) active = sec;
    else break;
  }

  const index = Number(active.getAttribute("data-page-index"));
  if (index === CURRENT_PAGE_INDEX) return;

  CURRENT_PAGE_INDEX = index;
  const page = SUKTA_PAGES[index];
  updateUrlFromCurrentPage();
  syncHeaderFieldsFromCurrentPage();
  updatePageInfo();
  updatePagerButtons();
  // Keep the header status line reserved for contextual search feedback.
  setStatus("");
}

let scrollTicking = false;
window.addEventListener("scroll", () => {
  if (scrollTicking || !INFINITE_SCROLL_ACTIVE) return;
  scrollTicking = true;
  requestAnimationFrame(() => {
    scrollTicking = false;
    fillIfNeeded();
    syncCurrentPageFromScroll();
    saveReadingPosition();
  });
}, { passive: true });


function getSuktaniBasePath() {
  const path = window.location.pathname;
  const routeMatch = path.match(/^(.*)\/suktani(?:\/[^/]+)?\/?$/);
  const base = routeMatch ? routeMatch[1] : path.replace(/\/$/, "");
  return base || "";
}

function updateSuktaniUrl(slug = null, replace = false, targetRef = null) {
  const base = getSuktaniBasePath();
  const target = slug ? `${base}/suktani/${slug}` : `${base}/suktani/`;
  const hash = targetRef ? `#ref=${encodeURIComponent(targetRef)}` : "";
  const method = replace ? "replaceState" : "pushState";
  window.history[method]({}, "", `${target}${hash}`);
}

function readSuktaniTargetRef() {
  const params = new URLSearchParams(window.location.hash.replace(/^#/, ""));
  return params.get("ref");
}

function scrollToCollectionMantra(targetRef) {
  if (!targetRef) return;
  // Wait until the collection cards have been painted before measuring them.
  requestAnimationFrame(() => requestAnimationFrame(() => {
    const card = Array.from(document.querySelectorAll("#results .mantra[data-ref]"))
      .find(element => element.dataset.ref === targetRef);
    if (!card) return;
    const stickyHeader = document.querySelector(".sticky-topbar-head");
    const probe = (stickyHeader ? stickyHeader.getBoundingClientRect().bottom : 0) + 24;
    window.scrollTo({ top: window.scrollY + card.getBoundingClientRect().top - probe, behavior: "smooth" });
    card.classList.add("highlight");
    window.setTimeout(() => card.classList.remove("highlight"), 2400);
  }));
}

function readSuktaniRoute() {
  const pathMatch = window.location.pathname.match(/\/suktani(?:\/([^/]+))?\/?$/);
  if (pathMatch) return { isSuktani: true, slug: pathMatch[1] || null };
  const params = new URLSearchParams(window.location.search);
  if (params.has("suktani")) {
    const slug = params.get("suktani");
    return { isSuktani: true, slug: slug && slug !== "list" ? slug : null, fromFallback: true };
  }
  return { isSuktani: false, slug: null };
}

function restoreSuktaniRouteFromLocation() {
  const route = readSuktaniRoute();
  if (!route.isSuktani || !ENTRIES.length || !SUKTA_COLLECTIONS.length) return false;
  const targetRef = readSuktaniTargetRef();
  if (route.fromFallback) updateSuktaniUrl(route.slug, true, targetRef);
  if (!route.slug) {
    renderSuktaCollectionList(false);
    return true;
  }
  const collection = SUKTA_COLLECTIONS.find(item => item.slug === route.slug);
  if (!collection) {
    updateSuktaniUrl(null, true);
    renderSuktaCollectionList(false);
    return true;
  }
  CURRENT_COLLECTION_ID = collection.id;
  COLLECTION_LIST_OPEN = false;
  renderSuktaCollectionReader(false, targetRef);
  return true;
}

function returnToRigvedaSamhita() {
  const base = getSuktaniBasePath();
  window.history.pushState({}, "", `${base}/` || "/");
  document.body.classList.remove("collections-view", "suktani-list-view", "suktani-reader-view");
  COLLECTION_LIST_OPEN = false;
  CURRENT_COLLECTION_ID = null;
  renderBrowseMode();
  window.scrollTo({ top: 0, behavior: "smooth" });
}

function createSuktaBackToSamhitaButton() {
  const button = document.createElement("button");
  button.type = "button";
  button.className = "collection-back-button collection-return-button";
  button.textContent = UI_TRANSLATIONS[CURRENT_UI_LANGUAGE]?.backToSamhita || "← Rigveda Samhita";
  button.addEventListener("click", returnToRigvedaSamhita);
  return button;
}

function renderSuktaCollectionList(updateHistory = true) {
  const root = document.getElementById("results");
  if (!root) return;
  INFINITE_SCROLL_ACTIVE = false;
  COLLECTION_LIST_OPEN = true;
  CURRENT_COLLECTION_ID = null;
  if (updateHistory) updateSuktaniUrl();
  document.body.classList.add("collections-view", "suktani-list-view");
  document.body.classList.remove("suktani-reader-view");
  // The list is a navigation page, so keep the header expanded and its
  // existing share control visible without requiring a separate copy button.
  if (topbar) {
    topbar.classList.remove("collapsed");
    requestAnimationFrame(syncExpandedHeaderSpace);
  }
  disablePagerButtons();
  updatePageInfo(UI_TRANSLATIONS[CURRENT_UI_LANGUAGE]?.collections || "Suktas");
  root.innerHTML = "";
  const list = document.createElement("div");
  list.className = "sukta-collection-list";
  const heading = document.createElement("h2");
  heading.textContent = UI_TRANSLATIONS[CURRENT_UI_LANGUAGE]?.collections || "Suktas";
  list.appendChild(createSuktaBackToSamhitaButton());
  list.appendChild(heading);
  if (!SUKTA_COLLECTIONS.length) {
    const empty = document.createElement("p");
    empty.textContent = "No collections available.";
    list.appendChild(empty);
  }
  for (const collection of SUKTA_COLLECTIONS) {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "sukta-collection-item";
    button.textContent = getCollectionDisplayName(collection);
    button.addEventListener("click", () => {
      CURRENT_COLLECTION_ID = collection.id;
      COLLECTION_LIST_OPEN = false;
      if (collection.slug) updateSuktaniUrl(collection.slug);
      renderSuktaCollectionReader(false);
      window.scrollTo({ top: 0, behavior: "smooth" });
    });
    list.appendChild(button);
  }
  root.appendChild(list);
}

function resolveSuktaCollectionEntries(collection) {
  const selected = [];
  const seen = new Set();
  for (const section of collection.sections || []) {
    // Resolve Parishishta entries by their stable ID. Their position in this
    // ordered list affects this collection only, not canonical reading order.
    if (section.parishisht != null) {
      const ref = getParishishtaRef(section.parishisht);
      const item = ENTRIES.find(entry => entry.is_parishisht && entry.ref === ref);
      if (item && !seen.has(item.ref)) {
        seen.add(item.ref);
        selected.push(item);
      }
      continue;
    }

    const requestedMantras = Array.isArray(section.mantras) && section.mantras.length
      ? section.mantras.map(value => {
          const match = String(value).match(/^(\d+)(?:\.(\d+))?$/);
          return match
            ? { mantra: Number(match[1]), portion: match[2] ? Number(match[2]) : null }
            : null;
        }).filter(Boolean)
      : null;

    let matches = ENTRIES.filter(item =>
      !item.is_parishisht &&
      item.mandala === Number(section.mandala) &&
      item.sukta === Number(section.sukta)
    );
    if (requestedMantras) {
      matches = matches.filter(item =>
        requestedMantras.some(request => request.mantra === item.mantra)
      );
    }
    matches.sort((a, b) => (a.mantra ?? Infinity) - (b.mantra ?? Infinity));

    for (const item of matches) {
      const requests = requestedMantras
        ? requestedMantras.filter(request => request.mantra === item.mantra)
        : [{ mantra: item.mantra, portion: null }];

      for (const request of requests) {
        const portionKey = request.portion == null ? "full" : String(request.portion);
        const selectionKey = `${item.ref}:${portionKey}`;
        if (seen.has(selectionKey)) continue;
        seen.add(selectionKey);

        if (request.portion == null) {
          selected.push(item);
          continue;
        }

        // A suffix such as "5.1" selects one numbered portion of mantra 5.
        // Single danda marks separate portions; the double danda closes the mantra.
        const portions = String(item.text || "").split(/(?<!।)।(?!।)/);
        const portion = portions[request.portion - 1];
        if (request.portion < 1 || !portion) continue;
        const text = request.portion < portions.length
          ? portion.trimEnd() + " ।"
          : portion.trim();
        selected.push({
          ...item,
          text,
          padaPatha: "",
          collectionArdhaRucha: request.portion
        });
      }
    }
  }
  return selected;
}

function renderSuktaCollectionReader(updateHistory = true, targetRef = null) {
  const root = document.getElementById("results");
  const collection = SUKTA_COLLECTIONS.find(item => item.id === CURRENT_COLLECTION_ID);
  if (!root || !collection) {
    renderSuktaCollectionList();
    return;
  }
  INFINITE_SCROLL_ACTIVE = false;
  COLLECTION_LIST_OPEN = false;
  if (updateHistory && collection.slug) updateSuktaniUrl(collection.slug);
  document.body.classList.add("collections-view", "suktani-reader-view");
  document.body.classList.remove("suktani-list-view");
  disablePagerButtons();
  updatePageInfo(getCollectionDisplayName(collection));
  root.innerHTML = "";
  const navigation = document.createElement("div");
  navigation.className = "collection-navigation";
  navigation.appendChild(createSuktaBackToSamhitaButton());
  const back = document.createElement("button");
  back.type = "button";
  back.className = "collection-back-button";
  back.textContent = UI_TRANSLATIONS[CURRENT_UI_LANGUAGE]?.backToCollections || "← All Suktas";
  back.addEventListener("click", () => renderSuktaCollectionList());
  navigation.appendChild(back);
  root.appendChild(navigation);
  const heading = document.createElement("h2");
  heading.className = "collection-reader-title";
  heading.textContent = getCollectionDisplayName(collection);
  root.appendChild(heading);
  const entries = resolveSuktaCollectionEntries(collection);
  if (!entries.length) {
    const empty = document.createElement("p");
    empty.className = "collection-empty";
    empty.textContent = UI_TRANSLATIONS[CURRENT_UI_LANGUAGE]?.collectionUnavailable || "No mantras found for this sukta";
    root.appendChild(empty);
    return;
  }
  const suktaKey = item => item.is_parishisht
    ? null
    : `${padInt(item.mandala, 2)}.${padInt(item.sukta, 3)}`;
  const addShriHeading = () => {
    const shri = document.createElement("div");
    shri.className = "sukta-shri";
    shri.textContent = "॥ श्री ॥";
    root.appendChild(shri);
  };
  // A Suktani collection can contain mantras from several distinct
  // Rigveda Suktas. The invocation belongs to the collection, so render it
  // once here rather than repeating it at each underlying Sukta boundary.
  addShriHeading();
  if (collection.showSuktaMetadata === true) {
    // Manyu Sukta's metadata entries are presented together below the
    // collection invocation.
    const metadataKeys = [...new Set(entries
      .filter(item => !item.is_parishisht)
      .map(suktaKey)
      .filter(Boolean))];
    for (const metadataKey of metadataKeys) {
      const metadata = SUKTA_CHHANDA_METADATA[metadataKey];
      if (!metadata?.text) continue;
      const metadataElement = document.createElement("div");
      metadataElement.className = "sukta-metadata";
      metadataElement.textContent = metadata.text;
      root.appendChild(metadataElement);
    }
  }
  for (const item of entries) {
    appendReadingMantra(root, item, root);
  }
  scrollToCollectionMantra(targetRef);
}

async function loadSuktaCollections() {
  try {
    const response = await fetch("./suktas.json", { cache: "no-store" });
    if (!response.ok) throw new Error("HTTP " + response.status);
    const data = await response.json();
    SUKTA_COLLECTIONS = Array.isArray(data) ? [...data] : [];
    try {
      const metadataResponse = await fetch("./chhanda-rishi-devata.json", { cache: "no-store" });
      if (metadataResponse.ok) {
        const metadata = await metadataResponse.json();
        SUKTA_CHHANDA_METADATA = metadata && typeof metadata === "object" ? metadata : {};
      }
    } catch (metadataError) {
      console.warn("[Suktas] Could not load Chhanda-Rishi-Devata metadata:", metadataError);
      SUKTA_CHHANDA_METADATA = {};
    }
    const builtInIds = new Set(SUKTA_COLLECTIONS.map((item) => item.id));
    SUKTA_COLLECTIONS.push(...COMMUNITY_PUBLISHED_SUKTAS.filter((item) => !builtInIds.has(item.id)));
    const toggle = document.getElementById("suktasToggle");
    if (toggle) toggle.disabled = SUKTA_COLLECTIONS.length === 0 || ENTRIES.length === 0;
    restoreSuktaniRouteFromLocation();
  } catch (error) {
    console.warn("[Suktas] Could not load collection definitions:", error);
    const toggle = document.getElementById("suktasToggle");
    if (toggle) toggle.disabled = true;
  }
}

function renderBrowseMode(targetRef = null) {
  document.body.classList.remove("collections-view", "suktani-list-view", "suktani-reader-view");
  COLLECTION_LIST_OPEN = false;
  CURRENT_COLLECTION_ID = null;
  const page = SUKTA_PAGES[CURRENT_PAGE_INDEX];
  const root = document.getElementById("results");

  if (!page || !root) {
    if (root) root.innerHTML = `<div class="mantra">No page found.</div>`;
    return;
  }

  syncHeaderFieldsFromCurrentPage();   // important
  updatePageInfo();
  enablePagerButtons();
  updatePagerButtons();

  // Keep the header status line reserved for contextual search feedback.
  setStatus("");

  root.innerHTML = "";
  INFINITE_SCROLL_ACTIVE = true;
  LOADED_LAST_PAGE_INDEX = CURRENT_PAGE_INDEX;
  appendSuktaSection(CURRENT_PAGE_INDEX, false);
  fillIfNeeded();

  if (targetRef) {
    centerAndHighlight(targetRef);
  }
}


function renderSearchMode(rawQuery, mode, results) {
  document.body.classList.remove("collections-view", "suktani-list-view", "suktani-reader-view");
  COLLECTION_LIST_OPEN = false;
  CURRENT_COLLECTION_ID = null;
  const root = document.getElementById("results");
  if (!root) return;

  INFINITE_SCROLL_ACTIVE = false;

  // Display search method in page info
  let modeLabel = "Search results";
  if (mode === "exact") {
    modeLabel = "Search results (Exact match)";
  } else if (mode === "compact") {
    modeLabel = "Search results (Space-insensitive / Transliteration)";
  } else if (mode === "fuzzy") {
    modeLabel = "Search results (Fuzzy match)";
  }
  updatePageInfo(modeLabel);

  disablePagerButtons();

  let statusText = "";
  if (mode === "exact") {
    statusText = `${results.length} result${results.length === 1 ? "" : "s"} for "${rawQuery}"`;
  } else if (mode === "compact") {
    statusText = `${results.length} result${results.length === 1 ? "" : "s"} for "${rawQuery}" (space-insensitive / transliteration match)`;
  } else {
    statusText = `${results.length} result${results.length === 1 ? "" : "s"} for "${rawQuery}" (fuzzy fallback)`;
  }

  const activeFilters = Object.values(CURRENT_FILTERS).filter(v => v !== "").length;
  if (activeFilters > 0) {
    statusText += ` [${activeFilters} filter${activeFilters === 1 ? "" : "s"} applied]`;
  }
  setStatus(statusText);

  root.innerHTML = "";

  if (results.length === 0) {
    root.innerHTML = `<div class="mantra">No results</div>`;
    return;
  }

  for (const item of results) {
    const card = document.createElement("div");
    const vdKey = `${item.mandala}.${item.sukta}.${item.mantra}`;
    const isVD = VASISHTHA_DVESHINI.has(vdKey);
    card.className =
  "mantra" +
  (item.is_khanda ? " khanda" : "") +
  (isVD ? " vasishtha-dveshini" : "");
   
  card.innerHTML = `
      <div class="ref mantra-reference">${formatMantraReference(item)}${isVD ? ' <span class="vd-badge">वसिष्ठ-द्वेषिणी</span>' : ""}
        ${item.is_khanda ? ' <span class="khanda-badge">| भगवत्कात्यायनविरचिता सर्वानुक्रमणी खण्ड</span>' : ""}
      </div>
      <div class="samhita-text">${escapeHtml(item.text)}</div>
      ${
        SHOW_PADA_PATHA && item.padaPatha
          ? `<div class="pada-patha">${escapeHtml(item.padaPatha)}</div>`
          : ""
      }
    `;

    appendSuktaCollectionLinks(card, item);

    // --- LONG PRESS & CLICK HANDLING FOR MOBILE/DESKTOP ---
    let touchTimer = null;
    let isLongPress = false;

    // Helper function to attach handlers to copyable text elements
    const setupLongPressCopy = (element, textToCopy) => {
      if (!element) return;
      
      element.style.cursor = "pointer";

      // 1. Mobile Touch Events
      element.addEventListener("touchstart", (e) => {
        isLongPress = false;
        // Start a timer for 600ms to detect a long press
        touchTimer = setTimeout(() => {
          isLongPress = true;
          copyToClipboard(textToCopy, element);
          
          // Provide a light haptic feedback vibration if supported
          if (navigator.vibrate) navigator.vibrate(50); 
        }, 600);
      }, { passive: true });

      element.addEventListener("touchend", (e) => {
        // If they lift their finger before 600ms, clear the timer
        if (touchTimer) {
          clearTimeout(touchTimer);
        }
        // If it was a long press, stop the event so it doesn't trigger card navigation
        if (isLongPress) {
          e.preventDefault();
          e.stopPropagation();
        }
      });

      element.addEventListener("touchmove", () => {
        // If they scroll or drag away, cancel the copy timer
        if (touchTimer) clearTimeout(touchTimer);
      });

      // 2. Desktop Click Event Fallback
      element.addEventListener("click", (e) => {
        // On mobile touchend handles it; on desktop, standard clicks copy text without navigation
        if (e.pointerType === "mouse" || !("ontouchstart" in window)) {
          e.stopPropagation(); 
          copyToClipboard(textToCopy, element);
        }
      });
    };

    // Apply the setup to all three pieces of text
    setupLongPressCopy(card.querySelector(".ref"), item.ref);
    setupLongPressCopy(card.querySelector(".samhita-text"), item.text);
    setupLongPressCopy(card.querySelector(".pada-patha"), item.padaPatha);

    // Clicking anywhere else (or a standard quick tap on mobile) opens the context
    card.addEventListener("click", (e) => {
      if (!isLongPress) {
        openEntryInContext(item.ref);
      }
    });

    root.appendChild(card);
  }
}

function openEntryInContext(ref) {
  const entry = RIK_INDEX.get(normalizeDotRef(ref));
  if (!entry) return;

  const pageKey = `${entry.mandala}-${entry.sukta}`;
  const pageIndex = PAGE_INDEX.get(pageKey);

  if (pageIndex == null) return;

  CURRENT_PAGE_INDEX = pageIndex;

  const search = document.getElementById("search");
  if (search) search.value = "";
  document.body.classList.remove("search-active");

  renderBrowseMode(ref);
}

let NAVIGATION_TARGET_REF = null;
let navigationAlignmentFrame = 0;

function getNavigationTarget() {
  if (!NAVIGATION_TARGET_REF) return null;
  return document.querySelector(`#results .mantra[data-ref="${cssEscape(NAVIGATION_TARGET_REF)}"]`);
}

function alignNavigationTarget(behavior = "auto") {
  const card = getNavigationTarget();
  if (!card || !card.isConnected) return false;

  // Measure the live sticky header on every pass. Its height changes when
  // the header expands/collapses and can differ between mobile and desktop.
  const stickyHeader = document.querySelector(".sticky-topbar-head");
  const headerBottom = stickyHeader ? Math.max(0, stickyHeader.getBoundingClientRect().bottom) : 0;
  const comfortableGap = 20;
  const targetTop = window.scrollY + card.getBoundingClientRect().top - headerBottom - comfortableGap;
  if (Math.abs(card.getBoundingClientRect().top - headerBottom - comfortableGap) > 3) {
    window.scrollTo({ top: Math.max(0, targetTop), behavior });
  }
  return true;
}

function realignNavigationTarget() {
  if (!NAVIGATION_TARGET_REF) return;
  cancelAnimationFrame(navigationAlignmentFrame);
  navigationAlignmentFrame = requestAnimationFrame(() => {
    const card = getNavigationTarget();
    if (!card) return;
    const stickyHeader = document.querySelector(".sticky-topbar-head");
    const headerBottom = stickyHeader ? stickyHeader.getBoundingClientRect().bottom : 0;
    const rect = card.getBoundingClientRect();
    // A preference change should preserve the current reading position,
    // not pull the reader back to an old search result after they have moved on.
    if (rect.bottom <= headerBottom || rect.top >= window.innerHeight) return;
    alignNavigationTarget("auto");
  });
}

function centerAndHighlight(ref) {
  NAVIGATION_TARGET_REF = normalizeDotRef(ref);
  const applyAlignment = async () => {
    // Font loading and reader preference changes can alter card geometry
    // after the first paint. Wait for fonts, then verify the position over
    // several frames instead of trusting a single scroll calculation.
    if (document.fonts?.ready) {
      try { await document.fonts.ready; } catch (_) {}
    }

    const alignAcrossLayoutFrames = (remaining) => {
      requestAnimationFrame(() => {
        const found = alignNavigationTarget(remaining === 4 ? "smooth" : "auto");
        if (found && remaining > 1) alignAcrossLayoutFrames(remaining - 1);
      });
    };
    alignAcrossLayoutFrames(4);

    const el = getNavigationTarget();
    if (!el) return;
    el.classList.add("highlight");
    setTimeout(() => el.classList.remove("highlight"), 2500);
  };
  applyAlignment();
}

function toScriptDigits(value) {
  const digitSets = {
    devanagari: "०१२३४५६७८९",
    telugu: "౦౧౨౩౪౫౬౭౮౯",
    kannada: "೦೧೨೩೪೫೬೭೮೯"
  };
  const digits = digitSets[CURRENT_SCRIPT];
  return digits
    ? String(value).replace(/\d/g, digit => digits[Number(digit)])
    : String(value);
}

function getParishishtaNumber(label) {
  const labels = [];
  for (const entry of ENTRIES) {
    if (!entry.is_parishisht) continue;
    const entryLabel = String(entry.ref || "").replace(/\.\d+$/, "");
    if (entryLabel && !labels.includes(entryLabel)) labels.push(entryLabel);
  }
  const index = labels.indexOf(label);
  return index >= 0 ? index + 1 : 1;
}

function formatMantraReference(item) {
  const t = UI_TRANSLATIONS[CURRENT_UI_LANGUAGE] || UI_TRANSLATIONS.mr;
  const number = value => toScriptDigits(value ?? 0);

  if (item.is_parishisht) {
    const label = String(item.ref || "").replace(/\.\d+$/, "");
    const title = String(item.parishisht_title || "").trim() ||
      `परिशिष्ट ${number(getParishishtaNumber(label))}`;
    return `${title} · ${t.mantra} ${number(String(item.ref).split(".").pop())}`;
  }

  const samhitaReference = `${t.mandalaLabel} ${number(item.mandala)}, ${t.suktaLabel} ${number(item.sukta)}`;
  const arrangementReference = `${t.ashtaka} ${number(item.ashtaka)}, ${t.adhyaya} ${number(item.adhyaya)}`;

  // Khanda entries are identified only by their Ashtaka and Adhyaya.
  if (item.is_khanda) {
    return arrangementReference;
  }

  const mantraArrangementReference = `${arrangementReference}, ${t.varga} ${number(item.varga)}`;
  const reference = `${samhitaReference} | ${mantraArrangementReference}, ${t.mantra} ${number(item.ashtakaRicha)}`;
  return item.collectionArdhaRucha != null ? `${reference} · अंश ${number(item.collectionArdhaRucha)}` : reference;
}

function updatePageInfo(overrideText = null) {
  const top = document.getElementById("pageInfo");
  const bottom = document.getElementById("pageInfoBottom");

  let text = overrideText;

  if (!text) {
    const page = SUKTA_PAGES[CURRENT_PAGE_INDEX];
    const t = UI_TRANSLATIONS[CURRENT_UI_LANGUAGE] || UI_TRANSLATIONS.mr;
    const mandala = toScriptDigits(page.mandala);
    const sukta = toScriptDigits(String(page.sukta).padStart(3, "0"));
    const position = toScriptDigits(`${CURRENT_PAGE_INDEX + 1}/${SUKTA_PAGES.length}`);
    text = `${t.mandala} ${mandala} · ${t.sukta} ${sukta} · ${position}`;
  }

  if (top) top.textContent = text;
  if (bottom) bottom.textContent = text;
}

function updatePagerButtons() {
  const atStart = CURRENT_PAGE_INDEX <= 0;
  const atEnd = CURRENT_PAGE_INDEX >= SUKTA_PAGES.length - 1;

  const prevTop = document.getElementById("prevTop");
  const prevBottom = document.getElementById("prevBottom");
  const nextTop = document.getElementById("nextTop");
  const nextBottom = document.getElementById("nextBottom");

  if (prevTop) prevTop.disabled = atStart;
  if (prevBottom) prevBottom.disabled = atStart;
  if (nextTop) nextTop.disabled = atEnd;
  if (nextBottom) nextBottom.disabled = atEnd;
}

function disablePagerButtons() {
  const ids = ["prevTop", "prevBottom", "nextTop", "nextBottom"];
  for (const id of ids) {
    const el = document.getElementById(id);
    if (el) el.disabled = true;
  }
}

function enablePagerButtons() {
  const ids = ["prevTop", "prevBottom", "nextTop", "nextBottom"];
  for (const id of ids) {
    const el = document.getElementById(id);
    if (el) el.disabled = false;
  }
}

function escapeHtml(text) {
  const map = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" };
  return String(text ?? "").replace(/[&<>"']/g, c => map[c]);
}

function cssEscape(value) {
  if (window.CSS && typeof window.CSS.escape === "function") {
    return window.CSS.escape(value);
  }
  return String(value).replace(/["\\]/g, "\\$&");
}

async function copyToClipboard(text, el) {
  try {
    await navigator.clipboard.writeText(text);
    const originalText = el.textContent;
    el.textContent = "नक्कल झाली!";
    el.style.opacity = "0.7";
    setTimeout(() => {
      el.textContent = originalText;
      el.style.opacity = "1";
    }, 1500);
  } catch (err) {
    console.error("Failed to copy:", err);
  }
}

function getAllVisibleText() {
  const resultsDiv = document.getElementById("results");
  if (!resultsDiv) return "";

  const scope =
    resultsDiv.querySelector(`.sukta-section[data-page-index="${CURRENT_PAGE_INDEX}"]`) ||
    resultsDiv;
  const mantras = scope.querySelectorAll(".mantra");
  const lines = [];

  for (const mantra of mantras) {
    const samhita = mantra.querySelector(".samhita-text")?.textContent || "";
    const pada = mantra.querySelector(".pada-patha")?.textContent || "";

    lines.push(samhita);
    if (pada) lines.push(pada);
    lines.push("");
  }

  return lines.join("\n");
}

// Telugu (U+0C00) and Kannada (U+0C80) blocks are laid out in parallel with
// Devanagari (U+0900), so conversion is a fixed codepoint shift. To support
// another Indic script, add its block start here.
const INDIC_BLOCKS = [
  { start: 0x0c00, end: 0x0c7f, shift: 0x0c00 - 0x0900 }, // Telugu
  { start: 0x0c80, end: 0x0cff, shift: 0x0c80 - 0x0900 }, // Kannada
];

function toDevanagari(input) {
  return String(input ?? "").replace(/[\u0c00-\u0cff]/g, (ch) => {
    const cp = ch.codePointAt(0);
    const block = INDIC_BLOCKS.find((b) => cp >= b.start && cp <= b.end);
    return block ? String.fromCodePoint(cp - block.shift) : ch;
  }).replace(/\u0900/g, "\u0901"); // Telugu candrabindu maps one slot low
}

function hasIndicScript(input) {
  return /[\u0900-\u097f\u0c00-\u0cff]/.test(String(input ?? ""));
}

function normalizeForSearch(input) {
  const text = String(input ?? "");

  return text
    .normalize("NFC")
    .replace(/[०-९]/g, (d) => "०१२३४५६७८९".indexOf(d))
    .replace(/[\u0951\u0952\u1CD0-\u1CFA\uA8E0-\uA8F1]/g, "")
    .replace(/[।॥.,;:!?'"“”‘’()[\]{}\-—_/\\]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .toLowerCase();
}

function normalizeLatinQuery(input) {
  return String(input ?? "")
    .toLowerCase()
    .normalize("NFC")
    .replace(/sh/g, "s")
    .replace(/w/g, "v")
    .replace(/[āáàâä]/g, "aa")
    .replace(/[īíìîï]/g, "ii")
    .replace(/[ūúùûü]/g, "uu")
    .replace(/[ṛŕ]/g, "r")
    .replace(/[ṝ]/g, "rr")
    .replace(/[ळ]/g, "l")
    .replace(/[ḹ]/g, "ll")
    .replace(/[ṅñṇ]/g, "n")
    .replace(/[ṭ]/g, "t")
    .replace(/[ḍ]/g, "d")
    .replace(/[śṣ]/g, "s")
    .replace(/[ṃṁ]/g, "m")
    .replace(/[ḥ]/g, "h")
    .replace(/[^a-z0-9\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function transliterateForSearch(input) {
  let s = String(input ?? "").normalize("NFC");

  s = s.replace(/[\u0951\u0952\u1CD0-\u1CFA\uA8E0-\uA8F1]/g, "");

  s = s
    .replace(/ं/g, "m")
    .replace(/ः/g, "h")
    .replace(/ँ/g, "m")
    .replace(/ऽ/g, "");

  const independentVowels = {
    "अ": "a", "आ": "aa", "इ": "i", "ई": "ii", "उ": "u", "ऊ": "uu",
    "ऋ": "r", "ॠ": "rr", "ऌ": "l", "ॡ": "ll", "ए": "e", "ऐ": "ai",
    "ओ": "o", "औ": "au"
  };

  const vowelSigns = {
    "ा": "aa", "ि": "i", "ी": "ii", "ु": "u", "ू": "uu",
    "ृ": "r", "ॄ": "rr", "ॢ": "l", "ॣ": "ll",
    "े": "e", "ै": "ai", "ो": "o", "ौ": "au"
  };

  const consonants = {
    "क": "k", "ख": "kh", "ग": "g", "घ": "gh", "ङ": "n",
    "च": "c", "छ": "ch", "ज": "j", "झ": "jh", "ञ": "n",
    "ट": "t", "ठ": "th", "ड": "d", "ढ": "dh", "ण": "n",
    "त": "t", "थ": "th", "द": "d", "ध": "dh", "न": "n",
    "प": "p", "फ": "ph", "ब": "b", "भ": "bh", "म": "m",
    "य": "y", "र": "r", "ल": "l", "व": "v",
    "श": "s", "ष": "s", "स": "s", "ह": "h",
    "ळ": "l"
  };

  const digits = {
    "०": "0", "१": "1", "२": "2", "३": "3", "४": "4",
    "५": "5", "६": "6", "७": "7", "८": "8", "९": "9"
  };

  let out = "";

  for (let i = 0; i < s.length; i++) {
    const ch = s[i];
    const next = s[i + 1] || "";

    if (digits[ch]) {
      out += digits[ch];
      continue;
    }

    // Latin letters inserted above for anusvara / visarga / candrabindu
    if (/[a-z]/.test(ch)) {
      out += ch;
      continue;
    }

    if (independentVowels[ch]) {
      out += independentVowels[ch];
      continue;
    }

    if (consonants[ch]) {
      let base = consonants[ch];

      if (next === "्") {
        out += base;
        i += 1;
        continue;
      }

      if (vowelSigns[next]) {
        out += base + vowelSigns[next];
        i += 1;
        continue;
      }

      out += base + "a";
      continue;
    }

    if (/[।॥.,;:!?'"“”‘’()[\]{}\-—_/\\\s]/.test(ch)) {
      out += " ";
      continue;
    }

    if (vowelSigns[ch]) {
      out += vowelSigns[ch];
      continue;
    }
  }

  return normalizeLatinQuery(out);
}

function compactForSearch(text) {
  return text.replace(/\s+/g, "");
}

function levenshteinWithinLimit(a, b, maxDistance) {
  if (Math.abs(a.length - b.length) > maxDistance) return Infinity;

  let prev = new Array(b.length + 1).fill(Infinity);
  let curr = new Array(b.length + 1).fill(Infinity);

  for (let j = 0; j <= Math.min(b.length, maxDistance); j++) {
    prev[j] = j;
  }

  for (let i = 1; i <= a.length; i++) {
    curr.fill(Infinity);
    if (i <= maxDistance) curr[0] = i;

    const start = Math.max(1, i - maxDistance);
    const end = Math.min(b.length, i + maxDistance);
    let rowMin = Infinity;

    for (let j = start; j <= end; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      curr[j] = Math.min(
        prev[j] + 1,
        curr[j - 1] + 1,
        prev[j - 1] + cost
      );
      rowMin = Math.min(rowMin, curr[j]);
    }

    if (rowMin > maxDistance) return Infinity;
    [prev, curr] = [curr, prev];
  }

  return prev[b.length] <= maxDistance ? prev[b.length] : Infinity;
}

function fuzzyScore(queryCompact, targetCompact, maxDistance) {
  if (!queryCompact || !targetCompact) return Infinity;
  if (targetCompact.includes(queryCompact)) return 0;

  const qLen = queryCompact.length;
  let best = Infinity;
  const minWindow = Math.max(1, qLen - 2, qLen - maxDistance);
  const maxWindow = Math.min(targetCompact.length, qLen + 2, qLen + maxDistance);

  for (let win = minWindow; win <= maxWindow; win++) {
    for (let i = 0; i + win <= targetCompact.length; i++) {
      const slice = targetCompact.slice(i, i + win);
      const dist = levenshteinWithinLimit(queryCompact, slice, maxDistance);
      if (dist < best) best = dist;
      if (best === 0) return 0;
    }
  }

  return best;
}

function fuzzySubstringScore(queryCompact, targetCompact, maxDistance) {
  if (!queryCompact || !targetCompact) return Infinity;
  // A substring cannot be longer than its target; this lower bound is safe.
  if (targetCompact.length < queryCompact.length - maxDistance) return Infinity;

  // Match against any substring in one pass instead of recomputing each window.
  const limit = maxDistance + 1;
  let previous = new Uint8Array(targetCompact.length + 1);
  let current = new Uint8Array(targetCompact.length + 1);
  let best = limit;

  for (let i = 1; i <= queryCompact.length; i++) {
    current[0] = Math.min(i, limit);
    let rowBest = limit;

    for (let j = 1; j <= targetCompact.length; j++) {
      const cost = queryCompact[i - 1] === targetCompact[j - 1] ? 0 : 1;
      const score = Math.min(
        previous[j] + 1,
        current[j - 1] + 1,
        previous[j - 1] + cost,
        limit
      );
      current[j] = score;
      rowBest = Math.min(rowBest, score);

      if (i === queryCompact.length && score < best) {
        best = score;
        if (best === 0) return 0;
      }
    }

    if (rowBest > maxDistance) return Infinity;
    [previous, current] = [current, previous];
  }

  if (best > maxDistance) return Infinity;

  // The legacy matcher only considers windows within two characters of the query.
  return maxDistance === 3 && best === 3
    ? fuzzyScore(queryCompact, targetCompact, maxDistance)
    : best;
}

// Earlier in the mantra ranks higher; a ref match (e.g. "1.1.1") ranks first.
// Returns Infinity when the item does not match.
function matchPosition(item, devQ, latinQ, compact) {
  const refs = compact
    ? [[item.compactRef, devQ], [item.compactLatinRef, latinQ]]
    : [[item.searchRef, devQ], [item.latinRef, latinQ]];
  const texts = compact
    ? [[item.compactText, devQ], [item.compactLatinText, latinQ]]
    : [[item.searchText, devQ], [item.latinText, latinQ]];

  for (const [hay, needle] of refs) {
    if (needle && hay.includes(needle)) return -1;
  }

  let best = Infinity;
  for (const [hay, needle] of texts) {
    if (!needle) continue;
    const i = hay.indexOf(needle);
    if (i !== -1 && i < best) best = i;
  }
  return best;
}

function sortByPosition(list) {
  list.sort((a, b) => a.pos - b.pos);
}

async function searchEntries(rawQuery) {
  const devQuery = toDevanagari(rawQuery);
  const q = normalizeForSearch(devQuery);
  const qCompact = compactForSearch(q);

  // Indic-script queries are also transliterated to Latin so they get
  // the same space-insensitive and fuzzy matching as Latin queries.
  const latinQ = hasIndicScript(rawQuery)
    ? transliterateForSearch(devQuery)
    : normalizeLatinQuery(rawQuery);
  const latinCompactQ = compactForSearch(latinQ);

  if (!rawQuery.trim()) {
    return { mode: "default", results: [], perf: {} };
  }

  const exactStartedAt = performance.now();
  const exact = [];
  for (const item of ENTRIES) {
    const pos = matchPosition(item, q, latinQ, false);
    if (pos !== Infinity) exact.push({ item, pos });
  }
  sortByPosition(exact);
  const exactMs = performance.now() - exactStartedAt;

  if (exact.length > 0) {
    return {
      mode: "exact",
      results: exact.slice(0, MAX_RESULTS).map((x) => x.item),
      perf: { exactMs, compactMs: 0, fuzzyMs: 0, worker: false }
    };
  }

  const compactStartedAt = performance.now();
  const compact = [];
  for (const item of ENTRIES) {
    const pos = matchPosition(item, qCompact, latinCompactQ, true);
    if (pos !== Infinity) compact.push({ item, pos });
  }
  sortByPosition(compact);
  const compactMs = performance.now() - compactStartedAt;

  if (compact.length > 0) {
    return {
      mode: "compact",
      results: compact.slice(0, MAX_RESULTS).map((x) => x.item),
      perf: { exactMs, compactMs, fuzzyMs: 0, worker: false }
    };
  }

  const baseLen = latinCompactQ.length;
  if (baseLen < 3) {
    return {
      mode: "fuzzy",
      results: [],
      perf: { exactMs, compactMs, fuzzyMs: 0, worker: false }
    };
  }

  const allowed =
    baseLen <= 4 ? 1 :
    baseLen <= 8 ? 2 : 3;

  const fuzzyStartedAt = performance.now();
  let results;
  let usedWorker = false;
  try {
    const indexes = await runWorkerFuzzySearch(latinCompactQ, allowed);
    if (indexes !== null) {
      results = indexes.map((index) => ENTRIES[index]).filter(Boolean);
      usedWorker = true;
    }
  } catch (error) {
    console.warn("[Search] Worker search failed; using main thread:", error);
  }
  if (!results) results = searchFuzzyEntriesOnMainThread(latinCompactQ, allowed);

  return {
    mode: "fuzzy",
    results,
    perf: {
      exactMs,
      compactMs,
      fuzzyMs: performance.now() - fuzzyStartedAt,
      worker: usedWorker
    }
  };
}
function updateUrlFromCurrentPage() {
  const page = SUKTA_PAGES[CURRENT_PAGE_INDEX];
  if (!page) return;

  const url = new URL(window.location);

  url.searchParams.set("mandala", page.mandala);
  url.searchParams.set("sukta", page.sukta);

  history.replaceState(
    {
      mandala: page.mandala,
      sukta: page.sukta
    },
    "",
    url
  );
}
function getCurrentShareUrl() {
  // A curated Suktani reader has its own stable route. Do not fall back to
  // CURRENT_PAGE_INDEX (which is unrelated and defaults to the first Sukta).
  if (CURRENT_COLLECTION_ID) return window.location.href;

  // In the continuous reader, CURRENT_PAGE_INDEX is the starting page, while
  // the reader may have scrolled through several appended Suktas. Share the
  // Sukta containing the mantra currently at the top of the viewport.
  const visibleMantra = Array.from(
    document.querySelectorAll("#results .mantra[data-ref]")
  ).find(card => card.getBoundingClientRect().bottom > 0);

  let page = null;
  const visibleRef = visibleMantra?.dataset.ref;
  if (visibleRef) {
    page = SUKTA_PAGES.find(candidate =>
      candidate.items?.some(item => item.ref === visibleRef)
    ) || null;
  }

  // Fall back to the selected Sukta when no mantra is currently visible.
  page ||= SUKTA_PAGES[CURRENT_PAGE_INDEX];
  if (!page) return window.location.href;

  // Preserve the current deployment path (production or PR preview) and
  // use the same query parameters understood by loadPageFromUrl().
  const url = new URL(window.location.href);
  url.searchParams.set("mandala", page.mandala);
  url.searchParams.set("sukta", page.sukta);
  return url.toString();
}

function transliterateShareName(text) {
  if (CURRENT_SCRIPT === "devanagari") return text;

  const scripts = {
    kannada: {
      vowels: {
        "अ":"ಅ","आ":"ಆ","इ":"ಇ","ई":"ಈ","उ":"ಉ","ऊ":"ಊ","ऋ":"ಋ","ॠ":"ೠ",
        "ऌ":"ಌ","ॡ":"ೡ","ए":"ಏ","ऐ":"ಐ","ओ":"ಓ","औ":"ಔ"
      },
      consonants: {
        "क":"ಕ","ख":"ಖ","ग":"ಗ","घ":"ಘ","ङ":"ಙ","च":"ಚ","छ":"ಛ","ज":"ಜ","झ":"ಝ","ञ":"ಞ",
        "ट":"ಟ","ठ":"ಠ","ड":"ಡ","ढ":"ಢ","ण":"ಣ","त":"ತ","थ":"ಥ","द":"ದ","ध":"ಧ","न":"ನ",
        "प":"ಪ","फ":"ಫ","ब":"ಬ","भ":"ಭ","म":"ಮ","य":"ಯ","र":"ರ","ल":"ಲ","व":"ವ",
        "श":"ಶ","ष":"ಷ","स":"ಸ","ह":"ಹ","ळ":"ಳ"
      },
      signs: {
        "ा":"ಾ","ि":"ಿ","ी":"ೀ","ु":"ು","ू":"ೂ","ृ":"ೃ","ॄ":"ೄ","ॢ":"ೢ","ॣ":"ೣ",
        "े":"ೇ","ै":"ೈ","ो":"ೋ","ौ":"ೌ"
      },
      virama: "್", anusvara: "ಂ", visarga: "ಃ", chandrabindu: "ಁ"
    },
    telugu: {
      vowels: {
        "अ":"అ","आ":"ఆ","इ":"ఇ","ई":"ఈ","उ":"ఉ","ऊ":"ఊ","ऋ":"ఋ","ॠ":"ౠ",
        "ऌ":"ఌ","ॡ":"ౡ","ए":"ఏ","ऐ":"ఐ","ओ":"ఓ","औ":"ఔ"
      },
      consonants: {
        "क":"క","ख":"ఖ","ग":"గ","घ":"ఘ","ङ":"ఙ","च":"చ","छ":"ఛ","ज":"జ","झ":"ఝ","ञ":"ఞ",
        "ट":"ట","ठ":"ఠ","ड":"డ","ढ":"ఢ","ण":"ణ","त":"త","थ":"థ","द":"ద","ध":"ధ","न":"న",
        "प":"ప","फ":"ఫ","ब":"బ","भ":"భ","म":"మ","य":"య","र":"ర","ल":"ల","व":"వ",
        "श":"శ","ष":"ష","स":"స","ह":"హ","ळ":"ళ"
      },
      signs: {
        "ा":"ా","ि":"ి","ी":"ీ","ु":"ు","ू":"ూ","ृ":"ృ","ॄ":"ౄ","ॢ":"ౢ","ॣ":"ౣ",
        "े":"ే","ै":"ై","ो":"ో","ौ":"ౌ"
      },
      virama: "్", anusvara: "ం", visarga: "ః", chandrabindu: "ఁ"
    }
  };

  const target = scripts[CURRENT_SCRIPT];
  if (!target) return text;
  let output = "";

  for (let i = 0; i < text.length; i++) {
    const char = text[i];
    const next = text[i + 1] || "";

    if (target.vowels[char]) {
      output += target.vowels[char];
    } else if (target.consonants[char]) {
      output += target.consonants[char];
      if (next === "्") {
        output += target.virama;
        i++;
      } else if (target.signs[next]) {
        output += target.signs[next];
        i++;
      }
    } else if (target.signs[char]) {
      output += target.signs[char];
    } else if (char === "ं") {
      output += target.anusvara;
    } else if (char === "ः") {
      output += target.visarga;
    } else if (char === "ँ") {
      output += target.chandrabindu;
    } else if (char === "ऽ") {
      output += CURRENT_SCRIPT === "kannada" ? "ಽ" : "ఽ";
    } else {
      output += char;
    }
  }

  return output;
}

function getCollectionDisplayName(collection) {
  return collection?.name ? transliterateShareName(collection.name) : "";
}

function getCurrentShareText() {
  if (CURRENT_COLLECTION_ID) {
    const collection = SUKTA_COLLECTIONS.find(item => item.id === CURRENT_COLLECTION_ID);
    if (collection?.name) return transliterateShareName(collection.name);
  }

  const mantraCards = Array.from(
    document.querySelectorAll("#results .mantra[data-ref]")
  );
  const visibleIndex = mantraCards.findIndex(
    card => card.getBoundingClientRect().bottom > 0
  );
  let visibleMantra = visibleIndex >= 0 ? mantraCards[visibleIndex] : null;

  // Khanda entries are structural headings, not Samhita mantras. If the
  // current entry is a Khanda, take the text from the next actual mantra.
  if (visibleMantra?.classList.contains("khanda")) {
    visibleMantra = mantraCards
      .slice(visibleIndex + 1)
      .find(card =>
        !card.classList.contains("khanda") &&
        card.querySelector(".samhita-text")?.textContent?.trim()
      ) || null;
  }

  const mantraText = visibleMantra?.querySelector(".samhita-text")?.textContent?.trim();
  if (mantraText) {
    // Remove Vedic svara marks, then use the first 15 Unicode characters.
    const withoutSvara = mantraText.replace(/[\u0951\u0952\u1CD0-\u1CFF\uA8E0-\uA8FF]/gu, "");
    return Array.from(withoutSvara).slice(0, 15).join("");
  }

  return "ऋग्वेद";
}

async function shareCurrentSukta() {
  const url = getCurrentShareUrl();
  const shareText = getCurrentShareText();
  const t = UI_TRANSLATIONS[CURRENT_UI_LANGUAGE] || UI_TRANSLATIONS.mr;

  // On Android and other supported browsers this opens the native system
  // share sheet. Keep this call directly in the click handler's call path.
  if (typeof navigator.share === "function") {
    try {
      await navigator.share({
        title: shareText,
        text: shareText,
        url
      });
      return;
    } catch (error) {
      // Closing the native share sheet is not a failure; do not copy instead.
      if (error && error.name === "AbortError") return;
      console.warn("Native sharing unavailable; using clipboard fallback.", error);
    }
  }

  try {
    await navigator.clipboard.writeText(`${shareText}\n${url}`);
    const btn = document.getElementById("shareBtn");
    if (btn) {
      btn.textContent = t.linkCopied;
      setTimeout(() => {
        btn.textContent = (UI_TRANSLATIONS[CURRENT_UI_LANGUAGE] || UI_TRANSLATIONS.mr).share;
      }, 1500);
    }
  } catch (error) {
    console.error("Unable to share or copy the link:", error);
  }
}

function loadPageFromUrl() {
  const params = new URLSearchParams(window.location.search);

  const mandala = Number(params.get("mandala"));
  const sukta = Number(params.get("sukta"));

  if (!mandala || !sukta) {
    return false;
  }

  const pageIndex = PAGE_INDEX.get(`${mandala}-${sukta}`);

  if (pageIndex == null) {
    return false;
  }

  CURRENT_PAGE_INDEX = pageIndex;
  return true;
}
window.addEventListener("popstate", () => {
  if (restoreSuktaniRouteFromLocation()) return;
  loadPageFromUrl();
  renderBrowseMode();
});

let autoScrollTimer = null;
let autoScrollCurrentCard = null;
let autoScrollWakeLock = null;

async function acquireAutoScrollWakeLock() {
  if (!("wakeLock" in navigator) || document.visibilityState !== "visible") return;
  try {
    if (autoScrollWakeLock && !autoScrollWakeLock.released) return;
    const lock = await navigator.wakeLock.request("screen");
    // The request may resolve after the reader has already been paused.
    if (autoScrollTimer === null || document.visibilityState !== "visible") {
      await lock.release();
      return;
    }
    autoScrollWakeLock = lock;
    autoScrollWakeLock.addEventListener("release", () => {
      if (autoScrollWakeLock === lock) autoScrollWakeLock = null;
    }, { once: true });
  } catch (error) {
    // Wake Lock is optional; auto-scroll continues normally when unavailable.
    console.info("[Reader] Screen Wake Lock unavailable:", error?.message || error);
  }
}

function syncAutoScrollButtons(isRunning) {
  const buttons = [
    document.getElementById("autoScrollToggle"),
    document.getElementById("floatingAutoScrollToggle")
  ];
  buttons.forEach(button => {
    if (!button) return;
    const t = UI_TRANSLATIONS[CURRENT_UI_LANGUAGE] || UI_TRANSLATIONS.mr;
    button.textContent = isRunning ? t.autoScrollPause : t.autoScrollStart;
    button.setAttribute("aria-pressed", String(isRunning));
    button.setAttribute("aria-label", isRunning ? t.autoScrollPauseLabel : t.autoScrollStartLabel);
  });
}

function stopAutoScroll() {
  if (autoScrollTimer !== null) {
    window.clearInterval(autoScrollTimer);
    autoScrollTimer = null;
  }
  autoScrollCurrentCard = null;
  syncAutoScrollButtons(false);
  if (autoScrollWakeLock) {
    const lock = autoScrollWakeLock;
    autoScrollWakeLock = null;
    lock.release().catch(() => {});
  }
}

function scrollToMantra(card) {
  const stickyHeader = document.querySelector(".sticky-topbar-head");
  const headerHeight = stickyHeader ? stickyHeader.getBoundingClientRect().height : 0;
  const targetTop = window.scrollY + card.getBoundingClientRect().top - headerHeight - 12;
  window.scrollTo({ top: Math.max(0, targetTop), behavior: "smooth" });
}

function isSuktaCollectionReader() {
  return document.body.classList.contains("collections-view")
    && !COLLECTION_LIST_OPEN
    && CURRENT_COLLECTION_ID !== null;
}

function getAutoScrollCards() {
  return Array.from(document.querySelectorAll("#results .mantra"));
}

function advanceAutoScroll() {
  if (!INFINITE_SCROLL_ACTIVE && !isSuktaCollectionReader()) {
    stopAutoScroll();
    return;
  }

  let cards = getAutoScrollCards();
  if (!cards.length) return;

  let nextCard = null;

  // Keep a stable reference to the last target. Recalculating from viewport
  // geometry on every tick is unreliable when the sticky header is collapsed.
  if (autoScrollCurrentCard) {
    const currentIndex = cards.indexOf(autoScrollCurrentCard);
    if (currentIndex >= 0) nextCard = cards[currentIndex + 1] || null;
  } else {
    // On the first tick, bring the first mantra not yet passed by the sticky
    // header into position.
    const stickyHeader = document.querySelector(".sticky-topbar-head");
    const headerBottom = stickyHeader ? Math.max(0, stickyHeader.getBoundingClientRect().bottom) : 0;
    const firstVisibleIndex = cards.findIndex(
      card => card.getBoundingClientRect().bottom > headerBottom + 8
    );
    nextCard = cards[firstVisibleIndex >= 0 ? firstVisibleIndex : 0] || null;
  }

  if (!nextCard) {
    // The current target may be the final loaded mantra. Load the next Sukta
    // when the infinite-scroll sentinel is close, then continue by DOM order.
    if (INFINITE_SCROLL_ACTIVE) fillIfNeeded();
    cards = getAutoScrollCards();
    const currentIndex = autoScrollCurrentCard ? cards.indexOf(autoScrollCurrentCard) : -1;
    nextCard = cards[currentIndex + 1] || null;
  }

  if (!nextCard) {
    stopAutoScroll();
    return;
  }

  autoScrollCurrentCard = nextCard;
  scrollToMantra(nextCard);
}

function startAutoScroll() {
  if (!INFINITE_SCROLL_ACTIVE && !isSuktaCollectionReader()) return;
  stopAutoScroll();
  const interval = Number(document.getElementById("autoScrollInterval")?.value || 3) * 1000;
  syncAutoScrollButtons(true);
  acquireAutoScrollWakeLock();
  autoScrollTimer = window.setInterval(advanceAutoScroll, interval);
}

function setupAutoScroll() {
  const buttons = [
    document.getElementById("autoScrollToggle"),
    document.getElementById("floatingAutoScrollToggle")
  ].filter(Boolean);
  const intervalSelect = document.getElementById("autoScrollInterval");
  if (!buttons.length || !intervalSelect) return;

  buttons.forEach(button => {
    button.addEventListener("click", () => {
      if (autoScrollTimer !== null) stopAutoScroll();
      else startAutoScroll();
    });
  });
  intervalSelect.addEventListener("change", () => {
    if (autoScrollTimer !== null) startAutoScroll();
  });
  window.addEventListener("wheel", stopAutoScroll, { passive: true });
  window.addEventListener("touchstart", event => {
    // Tapping either auto-scroll control should toggle playback, not be
    // interpreted as a manual gesture that immediately pauses it.
    if (event.target.closest("#autoScrollToggle, #floatingAutoScrollToggle, #autoScrollInterval")) return;
    stopAutoScroll();
  }, { passive: true });
  window.addEventListener("keydown", (event) => {
    if (["ArrowUp", "ArrowDown", "PageUp", "PageDown", "Home", "End", " "].includes(event.key)) {
      stopAutoScroll();
    }
  });
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "visible" && autoScrollTimer !== null) acquireAutoScrollWakeLock();
    else if (document.visibilityState !== "visible" && autoScrollWakeLock) {
      autoScrollWakeLock.release().catch(() => {});
      autoScrollWakeLock = null;
    }
  });
}

bindEvents();
setupAutoScroll();
const suktaCollectionsReady = loadSuktaCollections();
loadData();


// Community-approved Suktas are loaded from the public Firestore collection
// and merged into the existing Suktani navigation. Their mantra references
// resolve against the same local Rigveda dataset as the built-in collections.
window.addEventListener("rigveda:published-suktas", (event) => {
  COMMUNITY_PUBLISHED_SUKTAS = Array.isArray(event.detail) ? event.detail : [];
  const existing = new Set(SUKTA_COLLECTIONS.map((item) => item.id));
  const additions = COMMUNITY_PUBLISHED_SUKTAS.filter((item) =>
    item && item.id && item.slug && Array.isArray(item.sections) && !existing.has(item.id)
  );
  if (!additions.length) return;
  SUKTA_COLLECTIONS.push(...additions);
  if (COLLECTION_LIST_OPEN) renderSuktaCollectionList(false);
  if (CURRENT_COLLECTION_ID && additions.some((item) => item.id === CURRENT_COLLECTION_ID)) {
    renderSuktaCollectionReader(false);
  }
});
