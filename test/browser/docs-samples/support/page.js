// Puts the body of examples/integration/index.html into the test page. The
// test imports this file before the script of the page, which looks for the
// elements when it loads.
import html from '../../../../examples/integration/index.html?raw';

const page = new DOMParser().parseFromString(html, 'text/html');

/** The scripts that the page loads. The test imports them itself. */
export const scripts = [ ...page.querySelectorAll('script') ].map((script) => ({
  type: script.getAttribute('type'),
  src: script.getAttribute('src')
}));

for (const script of page.querySelectorAll('script')) {
  script.remove();
}

document.body.append(...page.body.children);
