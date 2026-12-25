/**
 * Runs before the rest of the page. The browser offers installing only once, often before React has started,
 * so the offer is kept for the button. The service worker shows a helpful page when there is no internet.
 */
export const installScript = `addEventListener("beforeinstallprompt",function(e){e.preventDefault();window.installPrompt=e;dispatchEvent(new Event("installoffer"))});if("serviceWorker"in navigator)addEventListener("load",function(){navigator.serviceWorker.register("/sw.js").catch(function(){})});`;
