// The first page this module hands out has the heading in an h2, so the
// h1 read matches nothing; every later page has it back in the h1. The
// strict re-run therefore passes: the read came back. The count is per
// module instance: use this fixture in one test only.
import { extractAnswer, oldSite, scriptedProvider, silentSite, sitePage } from './heal-site.mjs';

let pages = 0;
export const pageFactory = () => sitePage(pages++ === 0 ? silentSite : oldSite);
export const provider = scriptedProvider(extractAnswer);
