(function () {
  "use strict";

  // The script may be loaded both as a dashboard resource and through
  // frontend.extra_module_url; only run it once
  if (window.__haCloudHiderLoaded) return;
  window.__haCloudHiderLoaded = true;

  let now = Date.now();

  function queryAllShadow(selector, root = document) {
    let elements = Array.from(root.querySelectorAll(selector));

    // Find all elements that have a shadow root
    const hosts = root.querySelectorAll('*');
    for (const host of hosts) {
      if (host.shadowRoot) {
        elements = elements.concat(queryAllShadow(selector, host.shadowRoot));
      }
    }
    return elements;
  }

  // Older frontends label the item "Home Assistant Cloud", newer ones
  // "Home Assistant Link". The /config/cloud link is used by both and does
  // not depend on the UI language.
  const CLOUD_PATH = "/config/cloud";
  const CLOUD_LABELS = ["Home Assistant Cloud", "Home Assistant Link"];

  function isCloudItem(item) {
    const href = item.href || item.getAttribute("href") || "";
    if (href === CLOUD_PATH || href.endsWith(CLOUD_PATH)) return true;

    // Newer frontends pass the label as the `headline` property and render it
    // inside the shadow root, so textContent no longer contains it
    const label = [item.headline, item.textContent].filter(Boolean).join(" ");
    return CLOUD_LABELS.some((text) => label.includes(text));
  }

  // The element we hid, so it can be shown again if the frontend reuses it
  // for a different page
  let hiddenElement = null;

  function hideCloudElement() {
    if (
      hiddenElement &&
      (!hiddenElement.isConnected || !isCloudItem(hiddenElement))
    ) {
      hiddenElement.style.display = "";
      hiddenElement = null;
    }

    // One pass over the document, including shadow roots
    const element = queryAllShadow("ha-list-item-button").find(isCloudItem);
    if (!element) return false;

    if (element.style.display !== "none") {
      // Just ONE reliable hiding method
      element.style.display = "none";
      hiddenElement = element;
      const took = Date.now() - now;
      console.log(`HAC Cloud hidden! (took ${took} ms)`);
    }
    return true;
  }

  // After each trigger, keep checking for a while: on a full page load the
  // settings page can take several seconds to render, and it can re-render
  // after it first appears
  const CHECK_INTERVAL = 250;
  const CHECK_DURATION = 10000;
  let checkUntil = 0;
  let checkTimer = null;

  function runChecks() {
    checkTimer = null;
    hideCloudElement();
    if (Date.now() < checkUntil) {
      checkTimer = setTimeout(runChecks, CHECK_INTERVAL);
    }
  }

  function tryHideRepeatedly() {
    now = Date.now();
    checkUntil = now + CHECK_DURATION;
    if (checkTimer) clearTimeout(checkTimer);
    runChecks();
  }

  // Initial hide attempts
  tryHideRepeatedly();

  // Route change detection
  let currentPath = window.location.pathname;

  function checkForNavigation() {
    const newPath = window.location.pathname;
    if (newPath !== currentPath) {
      currentPath = newPath;

      tryHideRepeatedly();
    }
  }

  // Check for navigation every 300ms
  setInterval(checkForNavigation, 300);

  // Also listen for HA-specific events
  ["popstate", "click"].forEach((event) => {
    document.addEventListener(
      event,
      () => {
        tryHideRepeatedly();
      },
      true
    );
  });

  // Home Assistant fires location-changed on window, not document
  window.addEventListener("location-changed", () => {
    tryHideRepeatedly();
  });

  // Monitor for sidebar opening (HA often reloads sidebar content)
  const sidebarObserver = new MutationObserver((mutations) => {
    mutations.forEach((mutation) => {
      if (
        mutation.type === "attributes" &&
        mutation.attributeName === "opened" &&
        mutation.target.tagName === "HA-DRAWER"
      ) {
        if (mutation.target.getAttribute("opened") === "true") {
          tryHideRepeatedly();
        }
      }
    });
  });

  sidebarObserver.observe(document.body, {
    attributes: true,
    attributeFilter: ["opened"],
    subtree: true,
  });

  //window.rehideCloud = hideCloudElement; // For manual testing
})();
