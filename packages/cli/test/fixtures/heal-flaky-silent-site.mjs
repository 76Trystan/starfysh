// The first page this module hands out fails to load with a network
// error; every later one loads, with the heading moved so the h1 read
// matches nothing.
// Triage retries a network error once, so the run recovers on the retry.
// The count is per module instance: use this fixture in one test only.
import { extractAnswer, scriptedProvider, silentSite, sitePage } from './heal-site.mjs';

let pages = 0;
export const pageFactory = () => {
  const page = sitePage(silentSite);
  if (pages++ === 0) {
    page.goto = async () => {
      throw new Error('page.goto: net::ERR_CONNECTION_RESET');
    };
  }
  return page;
};
export const provider = scriptedProvider(extractAnswer);
