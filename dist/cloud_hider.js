(function () {
  "use strict";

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

  function hideCloudElement() {
    // Simple shadow DOM traversal
    function findInDOM(root) {
      if (!root) return null;

      // Look for the cloud element
      if (root.querySelectorAll) {
        const items = queryAllShadow('ha-list-item-button', root);
        for (let item of items) {
          if (isCloudItem(item)) {
            return item;
          }
        }
      }

      // Recurse through shadow DOM
      if (root.children) {
        for (let child of root.children) {
          const found = findInDOM(child);
          if (found) return found;
        }
      }
      if (root.shadowRoot) {
        for (let child of root.shadowRoot.children) {
          const found = findInDOM(child);
          if (found) return found;
        }
      }

      return null;
    }

    const element = findInDOM(document.body);
    if (element && element.style.display !== "none") {
      // Just ONE reliable hiding method
      element.style.display = "none";
      const took = Date.now() - now;
      console.log(`HAC Cloud hidden! (took ${took} ms)`);

      return true;
    }
    return false;
  }

  function tryHideRepeatedly() {
    now = Date.now();
    hideCloudElement();
    setTimeout(hideCloudElement, 10);
    setTimeout(hideCloudElement, 30);
    setTimeout(hideCloudElement, 50);
    setTimeout(hideCloudElement, 100);
    setTimeout(hideCloudElement, 200);
    setTimeout(hideCloudElement, 500);
    setTimeout(hideCloudElement, 1500);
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
  ["popstate", "click", "location-changed"].forEach((event) => {
    document.addEventListener(
      event,
      () => {
        tryHideRepeatedly();
      },
      true
    );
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
