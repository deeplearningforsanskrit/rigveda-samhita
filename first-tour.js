(() => {
  "use strict";

  const COMPLETED_KEY = "rigveda-first-tour-completed-v1";
  const EVALUATED_KEY = "rigveda-first-tour-evaluated-v1";
  const LANG_KEY = "rigvedaUiLanguage";
  const SCRIPT_KEY = "rigvedaScript";

  const COPY = {
    mr: {
      welcomeTitle: "ऋग्वेद संहितेमध्ये आपले स्वागत आहे!",
      welcomeBody: "या छोट्या मार्गदर्शकातून संहितेतील महत्त्वाची वैशिष्ट्ये जाणून घ्या. हा दौरा कधीही वगळता येईल.",
      steps: [
        ["भाषा आणि लिपी", "येथून अनुप्रयोगाची भाषा आणि मंत्रांची लिपी स्वतंत्रपणे निवडा."],
        ["शोधपट्टी उघडा", "वरची शीर्षक पट्टी टॅप करा. ती संकुचित असल्यास शोधपट्टी आणि नेव्हिगेशन पर्याय उघडतील."],
        ["मंत्र शोधा", "तुमच्या निवडलेल्या लिपीत ‘सहस्र शीर्षा’ हा शोध आपोआप केला आहे."],
        ["रोमन लिपीत शोधा", "आता ‘ganaanaam tvaa’ हा शोध रोमन लिपीत आपोआप केला आहे. अशा प्रकारे रोमन अक्षरांतूनही मंत्र शोधता येतात."],
        ["संहितेत नेव्हिगेट करा", "मंडल-सूक्त किंवा अष्टक-अध्याय-वर्ग निवडून थेट इच्छित भागात जा."],
        ["मागील आणि पुढील सूक्त", "मागील आणि पुढील बटणांनी लगतच्या सूक्तांत जाता येते. ही बटणे वाचकाच्या वर आणि खाली दोन्हीकडे आहेत."],
        ["सूक्तानि पाहा", "सूक्तानि उघडण्यासाठी ते बटण दाबा. बटण अद्याप सक्रिय नसेल, तर सूक्तांची माहिती लोड होईपर्यंत थांबा."],
        ["सूक्त निवडा", "सूक्तानि यादीतून कोणतेही सूक्त निवडा; त्यातील मंत्र उघडतील."],
        ["संकलित सूक्त वाचा", "या संग्रहात निवडलेले मंत्र एकत्र दाखवले जातात. ते संहितेतील वेगवेगळ्या ठिकाणचे असू शकतात. यादीत किंवा संहितेत परत जाण्याचे बटण वापरा."],
        ["पदपाठ पहा", "उपलब्ध असल्यास पदपाठ सुरू किंवा बंद करून मंत्राचे पदानुसार रूप पाहा."],
        ["स्वयंस्क्रोल", "वाचन करताना मंत्र आपोआप पुढे नेण्यासाठी स्वयंस्क्रोल वापरा. गती सेटिंग्जमधून बदलता येते."],
        ["दुवा पाठवा आणि नक्कल करा", "अधिक या मेनूमधून सध्याचा दुवा पाठवा किंवा मंत्रांचा मजकूर क्लिपबोर्डवर नक्कल करा."]
      ],
      skip: "दौरा वगळा", start: "दौरा सुरू करा", next: "पुढे", back: "मागे", finish: "वाचन सुरू करा",
      step: "पायरी", replay: "ॲपचा परिचय पुन्हा पहा", close: "बंद करा"
    },
    en: {
      welcomeTitle: "Welcome to Rigveda Samhita!",
      welcomeBody: "Take this short guided tour to discover the reader's main features. You can skip it at any time.",
      steps: [
        ["Language and script", "Choose the interface language and the mantra script independently here."],
        ["Expand the search bar", "Tap the top title bar. If it is collapsed, this opens the search bar and navigation controls."],
        ["Search mantras", "We have automatically searched for ‘सहस्र शीर्षा’ in your selected script."],
        ["Search in Roman script", "We have now automatically searched for ‘ganaanaam tvaa’ in Roman script. You can search mantras this way too."],
        ["Navigate the Samhita", "Choose Mandala–Sukta or Ashtaka–Adhyaya–Varga to jump directly to a section."],
        ["Previous and next Sukta", "Use the previous and next buttons to move between adjacent Suktas. The controls are available at the top and bottom of the reader."],
        ["Explore Suktani", "Tap Suktani to open the curated collections. If the button is not enabled yet, wait for the collection data to finish loading."],
        ["Choose a collection", "Select any collection from the Suktani list to open its mantras."],
        ["Read a curated collection", "The collection brings together its selected mantras. They may come from different places in the Samhita; use the button to return to the Suktani list or the Samhita."],
        ["View Padapatha", "Where available, switch Padapatha on or off to read the word-by-word form of a mantra."],
        ["Auto-scroll", "Use auto-scroll to move through the mantras while reading. Adjust its speed in Settings."],
        ["Share and copy", "Open More to share a link to the current location or copy mantra text to your clipboard."]
      ],
      skip: "Skip tour", start: "Start tour", next: "Next", back: "Back", finish: "Start reading",
      step: "Step", replay: "Replay app introduction", close: "Close"
    },
    te: {
      welcomeTitle: "ఋగ్వేద సంహితకు స్వాగతం!",
      welcomeBody: "రీడర్‌లోని ముఖ్యమైన సౌకర్యాలను తెలుసుకోవడానికి ఈ చిన్న మార్గదర్శకాన్ని చూడండి. ఎప్పుడైనా దీనిని దాటవేయవచ్చు.",
      steps: [
        ["భాష మరియు లిపి", "ఇక్కడ అనువర్తన భాషను, మంత్రాల లిపిని విడివిడిగా ఎంచుకోండి."],
        ["శోధన పట్టీని తెరవండి", "పై శీర్షిక పట్టీని నొక్కండి. అది మూసి ఉంటే శోధన పట్టీ మరియు నావిగేషన్ ఎంపికలు తెరుచుకుంటాయి."],
        ["మంత్రాలను వెతకండి", "మీరు ఎంచుకున్న లిపిలో ‘సహస్ర శీర్షా’ కోసం స్వయంచాలకంగా వెతికాము."],
        ["రోమన్ లిపిలో వెతకండి", "ఇప్పుడు ‘ganaanaam tvaa’ కోసం రోమన్ లిపిలో స్వయంచాలకంగా వెతికాము. ఈ విధంగా కూడా మంత్రాలను వెతకవచ్చు."],
        ["సంహితలో నావిగేట్ చేయండి", "మండల–సూక్తం లేదా అష్టక–అధ్యాయం–వర్గం ఎంచుకుని కావలసిన భాగానికి వెళ్లండి."],
        ["మునుపటి మరియు తదుపరి సూక్తం", "మునుపటి, తదుపరి బటన్‌లతో పక్కపక్కనున్న సూక్తాలకు వెళ్లవచ్చు. ఈ బటన్‌లు రీడర్ పైభాగంలోనూ దిగువనూ ఉంటాయి."],
        ["సూక్తాలను అన్వేషించండి", "సూక్తాల జాబితాను తెరవడానికి సూక్తాలు బటన్‌ను నొక్కండి. బటన్ ఇంకా అందుబాటులో లేకపోతే, డేటా లోడ్ అయ్యే వరకు వేచి ఉండండి."],
        ["ఒక సూక్తాన్ని ఎంచుకోండి", "జాబితా నుంచి ఏదైనా సూక్తాన్ని ఎంచుకుంటే దాని మంత్రాలు తెరుచుకుంటాయి."],
        ["సంకలిత సూక్తాన్ని చదవండి", "ఈ సంకలనం ఎంపిక చేసిన మంత్రాలను ఒకచోట చూపిస్తుంది. అవి సంహితలోని వేర్వేరు స్థానాల నుంచి వచ్చి ఉండవచ్చు. జాబితాకు లేదా సంహితకు తిరిగి వెళ్లే బటన్‌ను ఉపయోగించండి."],
        ["పదపాఠం చూడండి", "అందుబాటులో ఉన్నప్పుడు పదపాఠాన్ని ఆన్ లేదా ఆఫ్ చేసి మంత్రాన్ని పదాల వారీగా చదవండి."],
        ["ఆటో-స్క్రోల్", "చదువుతున్నప్పుడు మంత్రాలను స్వయంచాలకంగా ముందుకు తీసుకెళ్లడానికి ఆటో-స్క్రోల్ ఉపయోగించండి. వేగాన్ని సెట్టింగ్స్‌లో మార్చవచ్చు."],
        ["పంచుకోండి మరియు కాపీ చేయండి", "More మెనూను తెరిచి ప్రస్తుత స్థానం లింక్‌ను పంచుకోండి లేదా మంత్ర పాఠ్యాన్ని కాపీ చేయండి."]
      ],
      skip: "దాటవేయి", start: "ప్రారంభించు", next: "తదుపరి", back: "వెనుకకు", finish: "చదవడం ప్రారంభించండి",
      step: "దశ", replay: "అనువర్తన పరిచయాన్ని మళ్లీ చూడండి", close: "మూసివేయి"
    },
    kn: {
      welcomeTitle: "ಋಗ್ವೇದ ಸಂಹಿತೆಗೆ ಸ್ವಾಗತ!",
      welcomeBody: "ರೀಡರ್‌ನ ಮುಖ್ಯ ವೈಶಿಷ್ಟ್ಯಗಳನ್ನು ತಿಳಿಯಲು ಈ ಚಿಕ್ಕ ಮಾರ್ಗದರ್ಶಿಯನ್ನು ನೋಡಿ. ಯಾವಾಗ ಬೇಕಾದರೂ ಇದನ್ನು ಬಿಟ್ಟುಬಿಡಬಹುದು.",
      steps: [
        ["ಭಾಷೆ ಮತ್ತು ಲಿಪಿ", "ಇಲ್ಲಿ ಅಪ್ಲಿಕೇಶನ್ ಭಾಷೆ ಮತ್ತು ಮಂತ್ರಗಳ ಲಿಪಿಯನ್ನು ಪ್ರತ್ಯೇಕವಾಗಿ ಆಯ್ಕೆಮಾಡಿ."],
        ["ಹುಡುಕಾಟ ಪಟ್ಟಿಯನ್ನು ತೆರೆಯಿರಿ", "ಮೇಲಿನ ಶೀರ್ಷಿಕೆ ಪಟ್ಟಿಯನ್ನು ಒತ್ತಿ. ಅದು ಮುಚ್ಚಿದ್ದರೆ ಹುಡುಕಾಟ ಪಟ್ಟಿ ಮತ್ತು ಸಂಚರಣೆ ಆಯ್ಕೆಗಳು ತೆರೆಯುತ್ತವೆ."],
        ["ಮಂತ್ರಗಳನ್ನು ಹುಡುಕಿ", "ನೀವು ಆಯ್ಕೆ ಮಾಡಿದ ಲಿಪಿಯಲ್ಲಿ ‘ಸಹಸ್ರ ಶೀರ್ಷಾ’ ಗಾಗಿ ಸ್ವಯಂಚಾಲಿತವಾಗಿ ಹುಡುಕಲಾಗಿದೆ."],
        ["ರೋಮನ್ ಲಿಪಿಯಲ್ಲಿ ಹುಡುಕಿ", "ಈಗ ‘ganaanaam tvaa’ ಗಾಗಿ ರೋಮನ್ ಲಿಪಿಯಲ್ಲಿ ಸ್ವಯಂಚಾಲಿತವಾಗಿ ಹುಡುಕಲಾಗಿದೆ. ಈ ರೀತಿಯಲ್ಲಿಯೂ ಮಂತ್ರಗಳನ್ನು ಹುಡುಕಬಹುದು."],
        ["ಸಂಹಿತೆಯಲ್ಲಿ ಸಂಚರಿಸಿ", "ಮಂಡಲ–ಸೂಕ್ತ ಅಥವಾ ಅಷ್ಟಕ–ಅಧ್ಯಾಯ–ವರ್ಗ ಆಯ್ಕೆಮಾಡಿ ಬೇಕಾದ ಭಾಗಕ್ಕೆ ನೇರವಾಗಿ ಹೋಗಿ."],
        ["ಹಿಂದಿನ ಮತ್ತು ಮುಂದಿನ ಸೂಕ್ತ", "ಹಿಂದಿನ ಮತ್ತು ಮುಂದಿನ ಬಟನ್‌ಗಳಿಂದ ಪಕ್ಕದ ಸೂಕ್ತಗಳಿಗೆ ಹೋಗಬಹುದು. ಈ ಬಟನ್‌ಗಳು ರೀಡರ್‌ನ ಮೇಲ್ಭಾಗದಲ್ಲೂ ಕೆಳಭಾಗದಲ್ಲೂ ಇವೆ."],
        ["ಸೂಕ್ತಾನಿಗಳನ್ನು ಅನ್ವೇಷಿಸಿ", "ಸೂಕ್ತಾನಿಗಳ ಪಟ್ಟಿಯನ್ನು ತೆರೆಯಲು ಸೂಕ್ತಾನಿ ಬಟನ್ ಒತ್ತಿ. ಬಟನ್ ಇನ್ನೂ ಸಕ್ರಿಯವಾಗದಿದ್ದರೆ, ಮಾಹಿತಿ ಲೋಡ್ ಆಗುವವರೆಗೆ ಕಾಯಿರಿ."],
        ["ಒಂದು ಸೂಕ್ತಾನಿಯನ್ನು ಆಯ್ಕೆಮಾಡಿ", "ಪಟ್ಟಿಯಿಂದ ಯಾವುದೇ ಸೂಕ್ತಾನಿಯನ್ನು ಆಯ್ಕೆಮಾಡಿದರೆ ಅದರ ಮಂತ್ರಗಳು ತೆರೆಯುತ್ತವೆ."],
        ["ಸಂಕಲಿತ ಸೂಕ್ತಾನಿಯನ್ನು ಓದಿ", "ಈ ಸಂಗ್ರಹವು ಆಯ್ದ ಮಂತ್ರಗಳನ್ನು ಒಟ್ಟಿಗೆ ತೋರಿಸುತ್ತದೆ. ಅವು ಸಂಹಿತೆಯ ಬೇರೆ ಬೇರೆ ಸ್ಥಳಗಳಿಂದ ಬಂದಿರಬಹುದು. ಪಟ್ಟಿಗೆ ಅಥವಾ ಸಂಹಿತೆಗೆ ಮರಳುವ ಬಟನ್ ಬಳಸಿ."],
        ["ಪದಪಾಠ ನೋಡಿ", "ಲಭ್ಯವಿರುವಲ್ಲಿ ಪದಪಾಠವನ್ನು ಆನ್ ಅಥವಾ ಆಫ್ ಮಾಡಿ ಮಂತ್ರದ ಪದವಿಭಾಗದ ರೂಪವನ್ನು ಓದಿ."],
        ["ಸ್ವಯಂ ಸ್ಕ್ರೋಲ್", "ಓದುವಾಗ ಮಂತ್ರಗಳನ್ನು ಸ್ವಯಂಚಾಲಿತವಾಗಿ ಮುಂದಕ್ಕೆ ಸಾಗಿಸಲು ಸ್ವಯಂ ಸ್ಕ್ರೋಲ್ ಬಳಸಿ. ವೇಗವನ್ನು ಸೆಟ್ಟಿಂಗ್‌ಗಳಲ್ಲಿ ಬದಲಾಯಿಸಬಹುದು."],
        ["ಹಂಚಿಕೊಳ್ಳಿ ಮತ್ತು ನಕಲಿಸಿ", "More ಮೆನು ತೆರೆಯಿರಿ; ಪ್ರಸ್ತುತ ಸ್ಥಳದ ಲಿಂಕ್ ಹಂಚಿಕೊಳ್ಳಿ ಅಥವಾ ಮಂತ್ರದ ಪಠ್ಯವನ್ನು ಕ್ಲಿಪ್‌ಬೋರ್ಡ್‌ಗೆ ನಕಲಿಸಿ."]
      ],
      skip: "ಬಿಟ್ಟುಬಿಡಿ", start: "ಪ್ರಾರಂಭಿಸಿ", next: "ಮುಂದೆ", back: "ಹಿಂದೆ", finish: "ಓದಲು ಪ್ರಾರಂಭಿಸಿ",
      step: "ಹಂತ", replay: "ಅಪ್ಲಿಕೇಶನ್ ಪರಿಚಯವನ್ನು ಮತ್ತೆ ನೋಡಿ", close: "ಮುಚ್ಚಿ"
    }
  };

  const $ = (selector) => document.querySelector(selector);
  let dialog, title, body, progress, backButton, nextButton, skipButton;
  let currentStep = -1;
  let openedSettingsForTour = false;
  let activeTargets = [];

  function language() {
    const selected = $("#uiLanguageSelect")?.value || localStorage.getItem(LANG_KEY) || "mr";
    return COPY[selected] ? selected : "mr";
  }

  function buildUI() {
    if ($("#firstTourDialog")) return;
    const replayRow = document.createElement("div");
    replayRow.className = "settings-scroll-row first-tour-replay-row";
    replayRow.innerHTML = '<button id="replayFirstTour" class="secondary-btn" type="button"></button>';
    const installRow = $(".settings-install-row");
    if (installRow) installRow.parentNode.insertBefore(replayRow, installRow);
    else $("#readerSettingsPanel")?.appendChild(replayRow);

    const wrapper = document.createElement("div");
    wrapper.id = "firstTourOverlay";
    wrapper.className = "first-tour-overlay";
    wrapper.hidden = true;
    wrapper.innerHTML = `
      <section id="firstTourDialog" class="first-tour-dialog" role="dialog" aria-modal="true" aria-labelledby="firstTourTitle" aria-describedby="firstTourBody">
        <div class="first-tour-brand">ऋग्वेद संहिता</div>
        <div class="first-tour-progress" id="firstTourProgress"></div>
        <h2 id="firstTourTitle"></h2>
        <p id="firstTourBody"></p>
        <div class="first-tour-actions">
          <button id="firstTourSkip" class="first-tour-text-button" type="button"></button>
          <span class="first-tour-spacer"></span>
          <button id="firstTourBack" class="secondary-btn" type="button"></button>
          <button id="firstTourNext" class="primary-btn" type="button"></button>
        </div>
      </section>`;
    document.body.appendChild(wrapper);
    dialog = $("#firstTourDialog");
    title = $("#firstTourTitle");
    body = $("#firstTourBody");
    progress = $("#firstTourProgress");
    backButton = $("#firstTourBack");
    nextButton = $("#firstTourNext");
    skipButton = $("#firstTourSkip");

    $("#replayFirstTour")?.addEventListener("click", () => {
      $("#readerSettingsPanel")?.classList.add("hidden");
      $("#settingsToggle")?.setAttribute("aria-expanded", "false");
      startTour(true);
    });
    skipButton.addEventListener("click", finishTour);
    document.addEventListener("click", event => {
      if ($("#firstTourOverlay")?.hidden) return;
      if (currentStep === 6 && event.target.closest("#suktasToggle")) {
        window.setTimeout(() => showStep(7), 0);
      } else if (currentStep === 7 && event.target.closest(".sukta-collection-item")) {
        window.setTimeout(() => showStep(8), 0);
      }
    });
    const stickyHeader = $(".sticky-topbar-head");
    stickyHeader?.addEventListener("click", () => {
      if ($("#firstTourOverlay")?.hidden || currentStep !== 1) return;
      if (!$("#topbar")?.classList.contains("collapsed")) showStep(2);
    });
    backButton.addEventListener("click", () => showStep(currentStep - 1));
    nextButton.addEventListener("click", () => {
      // On the Suktani introduction step, Next should perform the same
      // action as clicking the highlighted Suktani control. The delegated
      // click handler then advances the tour once the list is opened.
      if (currentStep === 6) {
        const suktaniButton = $("#suktasToggle");
        if (suktaniButton && !suktaniButton.disabled) {
          suktaniButton.click();
        }
        return;
      }
      if (currentStep >= 0 && currentStep < COPY[language()].steps.length) {
        showStep(currentStep + 1);
      } else {
        showStep(0);
      }
    });
    document.addEventListener("keydown", (event) => {
      if (!wrapper.hidden && event.key === "Escape") finishTour();
    });
    $("#uiLanguageSelect")?.addEventListener("change", () => {
      const replay = $("#replayFirstTour");
      if (replay) replay.textContent = COPY[language()].replay;
      refreshVisibleStep();
    });
  }

  function clearTarget() {
    activeTargets.forEach(element => element.classList.remove("first-tour-highlight"));
    activeTargets = [];
  }

  function setTarget(selector) {
    clearTarget();
    if (!selector) return;
    const selectors = Array.isArray(selector) ? selector : [selector];
    activeTargets = selectors.flatMap(item => Array.from(document.querySelectorAll(item)))
      .filter(element => element.getClientRects().length > 0);
    activeTargets.forEach(element => element.classList.add("first-tour-highlight"));
    // Scroll once to the first visible target. Scrolling every highlighted
    // element in sequence can leave the first control off-screen.
    activeTargets[0]?.scrollIntoView?.({ behavior: "smooth", block: "center", inline: "nearest" });
  }

  function showStep(step) {
    const copy = COPY[language()];
    const steps = copy.steps;
    if (step === 7 && document.body.classList.contains("suktani-reader-view")) {
      document.querySelector(".collection-navigation .collection-back-button")?.click();
    } else if (step === 6 && (
      document.body.classList.contains("suktani-list-view") ||
      document.body.classList.contains("suktani-reader-view")
    )) {
      document.querySelector(".collection-return-button")?.click();
    }
    currentStep = step;
    clearTarget();

    if (step === -1) {
      title.textContent = copy.welcomeTitle;
      body.textContent = copy.welcomeBody;
      progress.textContent = "";
      backButton.hidden = true;
      nextButton.textContent = copy.start;
      nextButton.hidden = false;
      return;
    }

    if (step >= steps.length) {
      finishTour();
      return;
    }

    const targets = [".script-selector", ".sticky-topbar-head", "#search", "#search", "#navigationToggle",
      ["#prevTop", "#nextTop"], "#suktasToggle",
      ".sukta-collection-item", ".collection-reader-title", "#togglePadaBtn",
      "#floatingAutoScrollToggle", "#moreActionsToggle"];
    if (step === 1) {
      $("#topbar")?.classList.add("collapsed");
      nextButton.hidden = true;
    } else {
      nextButton.hidden = false;
    }

    if (step === 0) {
      const panel = $("#readerSettingsPanel");
      if (panel?.classList.contains("hidden")) {
        openedSettingsForTour = true;
        panel.classList.remove("hidden");
        $("#settingsToggle")?.setAttribute("aria-expanded", "true");
      }
    } else if (step > 0 && openedSettingsForTour) {
      $("#readerSettingsPanel")?.classList.add("hidden");
      $("#settingsToggle")?.setAttribute("aria-expanded", "false");
      openedSettingsForTour = false;
    }
    if (step === 11) {
      $("#moreActionsMenu")?.classList.remove("hidden");
    } else {
      $("#moreActionsMenu")?.classList.add("hidden");
    }

    // Reader controls must be visible before the tour highlights them.
    // Search mode hides the navigation toolbar on small screens; a collapsed
    // header hides it entirely.
    const needsReaderToolbar = step >= 4 && step <= 6;
    if (needsReaderToolbar) {
      if (document.body.classList.contains("search-active")) {
        $("#searchCloseBtn")?.click();
      }
      const navigationToggle = $("#navigationToggle");
      if (navigationToggle?.getAttribute("aria-expanded") === "true") {
        navigationToggle.click();
      }
      $("#topbar")?.classList.remove("collapsed");
    }

    if (step === 2 || step === 3) {
      const searchInput = $("#search");
      if (searchInput) {
        const selectedScript = $("#scriptSelect")?.value || localStorage.getItem(SCRIPT_KEY) || "devanagari";
        const sampleQueries = {
          devanagari: "सहस्र शीर्षा",
          kannada: "ಸಹಸ್ರ ಶೀರ್ಷಾ",
          telugu: "సహస್ರ శೀರ್ಷా"
        };
        searchInput.value = step === 3 ? "ganaanaam tvaa" : (sampleQueries[selectedScript] || sampleQueries.devanagari);
        searchInput.dispatchEvent(new Event("input", { bubbles: true }));
      }
    }

    title.textContent = steps[step][0];
    body.textContent = steps[step][1];
    progress.textContent = copy.step + " " + (step + 1) + " / " + steps.length;
    backButton.hidden = step === 0;
    backButton.textContent = copy.back;
    nextButton.textContent = step === steps.length - 1 ? copy.finish : copy.next;
    skipButton.textContent = copy.skip;
    setTarget(targets[step]);
  }

  function refreshVisibleStep() {
    if (!$("#firstTourOverlay") || $("#firstTourOverlay").hidden) return;
    showStep(currentStep);
  }

  function startTour(replay = false) {
    buildUI();
    openedSettingsForTour = false;
    $("#firstTourOverlay").hidden = false;
    document.body.classList.add("first-tour-active");
    showStep(-1);
    if (replay) {
      // Replay never changes the first-visit decision; completion is recorded only on exit.
    }
    nextButton.textContent = COPY[language()].start;
    backButton.hidden = true;
    skipButton.textContent = COPY[language()].skip;
  }

  function finishTour() {
    clearTarget();
    $("#firstTourOverlay").hidden = true;
    document.body.classList.remove("first-tour-active");
    $("#moreActionsMenu")?.classList.add("hidden");
    if (openedSettingsForTour) {
      $("#readerSettingsPanel")?.classList.add("hidden");
      $("#settingsToggle")?.setAttribute("aria-expanded", "false");
      openedSettingsForTour = false;
    }
    try {
      localStorage.setItem(COMPLETED_KEY, "1");
      localStorage.setItem(EVALUATED_KEY, "1");
    } catch (_) {}
    document.dispatchEvent(new Event("first-tour-finished"));
  }

  async function hasCachedRigvedaData() {
    if (!("caches" in window)) return false;
    try {
      const keys = await caches.keys();
      for (const key of keys) {
        const cache = await caches.open(key);
        const requests = await cache.keys();
        if (requests.some((request) => /\/(?:rigveda(?:_kannada|_telugu)?\.json)$/.test(new URL(request.url).pathname))) {
          return true;
        }
      }
    } catch (error) {
      console.warn("[Tour] Could not inspect application cache:", error);
    }
    return false;
  }

  async function init() {
    buildUI();
    const replayButton = $("#replayFirstTour");
    if (replayButton) replayButton.textContent = COPY[language()].replay;

    let evaluated = false;
    let completed = false;
    try {
      evaluated = localStorage.getItem(EVALUATED_KEY) === "1";
      completed = localStorage.getItem(COMPLETED_KEY) === "1";
    } catch (_) {}
    if (evaluated || completed) return;

    const cached = await hasCachedRigvedaData();
    if (cached) {
      try { localStorage.setItem(EVALUATED_KEY, "1"); } catch (_) {}
      return;
    }

    // The app's data fetch and initial rendering are independent of this tour.
    window.setTimeout(() => {
      let stillUnseen = false;
      try { stillUnseen = localStorage.getItem(COMPLETED_KEY) !== "1" && localStorage.getItem(EVALUATED_KEY) !== "1"; }
      catch (_) { stillUnseen = true; }
      if (stillUnseen) startTour(false);
    }, 700);
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init, { once: true });
  } else {
    init();
  }
})();
