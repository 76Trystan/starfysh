// The workflow passes, but its heading read now matches nothing.
import { scriptedProvider, selectorAnswer, silentSite, sitePage } from './heal-site.mjs';

export const pageFactory = () => sitePage(silentSite);
export const provider = scriptedProvider(selectorAnswer);
